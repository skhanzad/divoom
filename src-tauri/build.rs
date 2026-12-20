fn main() {
    // Debug builds run from the venv and have no frozen engine yet.
    std::fs::create_dir_all("engine").expect("Unable to prepare resource directory");
    tauri_build::build()
}
