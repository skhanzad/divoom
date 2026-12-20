#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{ChildStdin, Command, Stdio},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::Manager;
use tokio::sync::oneshot;

type Reply = Result<Value, String>;
type Pending = Arc<Mutex<HashMap<u64, oneshot::Sender<Reply>>>>;

struct Engine {
    writer: Mutex<ChildStdin>,
    waiting: Pending,
    next: AtomicU64,
}
impl Engine {
    fn launch(app: &tauri::App) -> std::io::Result<Self> {
        let mut cmd = if cfg!(debug_assertions) {
            let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .unwrap();
            let mut python = Command::new(dir.join(".venv/Scripts/python.exe"));
            python.arg(dir.join("backend/main.py"));
            python
        } else {
            Command::new(
                app.path()
                    .resource_dir()
                    .map_err(std::io::Error::other)?
                    .join("engine/pixel-engine.exe"),
            )
        };
        let mut child = cmd
            .creation_flags(0x08000000)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let out = child.stdout.take().unwrap();
        let writer = Mutex::new(child.stdin.take().unwrap());
        let waiting = Pending::default();
        let table = waiting.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(out).lines().map_while(Result::ok) {
                let Ok(mut msg) = serde_json::from_str::<Value>(&line) else {
                    continue;
                };
                let Some(id) = msg["id"].as_u64() else {
                    continue;
                };
                if let Some(tx) = table.lock().unwrap().remove(&id) {
                    let _ = tx.send(match msg["error"].as_str() {
                        Some(e) => Err(e.to_owned()),
                        None => Ok(msg["value"].take()),
                    });
                }
            }
            table.lock().unwrap().clear();
            let _ = child.wait();
        });
        Ok(Self {
            writer,
            waiting,
            next: AtomicU64::new(1),
        })
    }
}
#[tauri::command]
async fn rpc(state: tauri::State<'_, Engine>, op: String, args: Value) -> Reply {
    let id = state.next.fetch_add(1, Ordering::Relaxed);
    let (tx, rx) = oneshot::channel();
    state.waiting.lock().unwrap().insert(id, tx);
    let payload = json!({"id":id,"op":op,"args":args});
    if writeln!(state.writer.lock().unwrap(), "{}", payload).is_err() {
        state.waiting.lock().unwrap().remove(&id);
        return Err("Engine unavailable. Restart Pixel Studio.".into());
    }
    let response = tokio::time::timeout(Duration::from_secs(45), rx).await;
    state.waiting.lock().unwrap().remove(&id);
    response
        .map_err(|_| "Engine timed out")?
        .map_err(|_| "Engine stopped")?
}

#[tauri::command]
async fn save_as(png: bool, content: String) -> Result<bool, String> {
    use base64::Engine;
    let (ext, label) = if png {
        ("png", "Canvas")
    } else {
        ("pixel", "Project")
    };
    let file = rfd::AsyncFileDialog::new()
        .set_file_name(format!("Pixel Studio.{ext}"))
        .add_filter(label, &[ext])
        .save_file()
        .await;
    let Some(file) = file else { return Ok(false) };
    if file.path().extension().and_then(|s| s.to_str()) != Some(ext) {
        return Err(format!("Choose a .{ext} file"));
    }
    let data = if png {
        base64::engine::general_purpose::STANDARD
            .decode(content)
            .map_err(|_| "Invalid image")?
    } else {
        content.into_bytes()
    };
    file.write(&data)
        .await
        .map_err(|_| "Unable to write file")?;
    Ok(true)
}

#[tauri::command]
async fn calendar_file() -> Option<String> {
    rfd::AsyncFileDialog::new()
        .add_filter("Calendar", &["ics"])
        .pick_file()
        .await
        .map(|f| f.path().to_string_lossy().into_owned())
}

#[tauri::command]
fn research_launch() -> bool {
    std::env::args().skip(1).any(|arg| arg == "--research-live")
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .setup(|app| {
            app.manage(Engine::launch(app)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            rpc,
            save_as,
            calendar_file,
            research_launch
        ])
        .run(tauri::generate_context!())
        .expect("Pixel Studio could not start");
}
