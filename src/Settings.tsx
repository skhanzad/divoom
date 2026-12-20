import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Cable,
  Check,
  Cpu,
  FolderOpen,
  Monitor,
  Radio,
  RefreshCw,
  Send,
  Wifi,
} from "lucide-react";
import { Dialog, NumberBox, ScreenPicker } from "./controls";
import { rpc, type Status, type Target } from "./bridge";

type Common = {
  status: Status;
  close: () => void;
  refresh: () => Promise<void>;
};
export function Device({
  status: s,
  close,
  refresh,
  mask,
  setMask,
  hz,
  setHz,
  send,
  stop,
}: Common & {
  mask: number[];
  setMask: (x: number[]) => void;
  hz: number;
  setHz: (n: number) => void;
  send: () => Promise<number[]>;
  stop: () => void;
}) {
  const gate = s.gate;
  const [target, set] = useState<Target>(
    gate.host ? gate : (s.discovered[0] ?? { host: "", revision: 0 }),
  );
  const [token, secret] = useState("");
  const [busy, wait] = useState(false),
    [notice, say] = useState("");
  const [confirm, ask] = useState(false);
  async function run(f: () => Promise<string>) {
    wait(true);
    say("");
    ask(false);
    try {
      say(await f());
    } catch (e) {
      say(String(e));
    } finally {
      await refresh();
      wait(false);
    }
  }
  return (
    <Dialog title="Times Gate" close={close}>
      <div className="content">
        <div className="deviceTitle">
          <div className="badge">
            <Radio />
          </div>
          <div>
            <b>
              {gate.online ? "Connected to " + gate.host : "Offline simulation"}
            </b>
            <small>
              {gate.online
                ? "Revision " +
                  gate.revision +
                  " · " +
                  gate.brightness +
                  "% brightness · " +
                  gate.sent +
                  " images sent"
                : gate.error || s.warning || "Preview works without a device."}
              {!gate.online && gate.retry > 0
                ? " Retrying in " + gate.retry + "s"
                : ""}
            </small>
          </div>
        </div>
        <fieldset disabled={busy}>
          <div className="row">
            <b>Available devices</b>
            <button
              className="soft"
              onClick={() =>
                run(async () => {
                  const found = await rpc<Target[]>("discover");
                  if (found.length === 1) {
                    set(found[0]);
                    secret("");
                  }
                  return found.length + " found";
                })
              }
            >
              <RefreshCw /> Discover
            </button>
          </div>
          <small>
            Discovery uses Divoom’s same-network service. Manual pairing works
            offline. Manage startup discovery in Data sources.
          </small>
          {s.discoveryError && <small>{s.discoveryError}</small>}
          {s.discovered.map((d) => (
            <button
              className={"wide " + (d.host === target.host ? "active" : "soft")}
              key={d.host}
              onClick={() => {
                set(d);
                secret("");
              }}
            >
              <Wifi /> {d.host} · Revision {d.revision}
            </button>
          ))}
          <div className="form2">
            <label>
              Local IP
              <input
                placeholder="LAN IPv4"
                value={target.host}
                onChange={(e) => {
                  set({ host: e.target.value, revision: 0 });
                  secret("");
                }}
              />
            </label>
            <label>
              Hardware
              <select
                value={target.revision}
                onChange={(e) => set({ ...target, revision: +e.target.value })}
              >
                <option value={0}>Auto-detect</option>
                <option value={400}>400 · /post</option>
                <option value={402}>402 · /divoom_api</option>
              </select>
            </label>
          </div>
          <label>
            LocalToken
            <input
              type="password"
              autoComplete="off"
              placeholder="Leave blank to use stored token"
              value={token}
              onChange={(e) => secret(e.target.value)}
            />
          </label>
          <small>
            Use the number in Divoom device settings. Windows Credential Manager
            stores it for this IP. Divoom sends it over plain HTTP, so use a
            trusted LAN.
          </small>
          <div className="row">
            <button
              className="primary"
              disabled={!target.host}
              onClick={() =>
                run(async () => {
                  stop();
                  await rpc("connect", {
                    host: target.host,
                    revision: target.revision,
                    token,
                  });
                  secret("");
                  return "Connection verified and saved.";
                })
              }
            >
              <Cable /> Test & connect
            </button>
            {gate.host && (
              <>
                <button
                  onClick={() =>
                    run(async () => {
                      stop();
                      await rpc("disconnect");
                      return "Disconnected.";
                    })
                  }
                >
                  Disconnect
                </button>
                <button
                  onClick={() =>
                    run(async () => {
                      stop();
                      await rpc("disconnect", { forget: true });
                      return "Device credential removed.";
                    })
                  }
                >
                  Forget
                </button>
              </>
            )}
          </div>
          <hr />
          <div className="row">
            <b>Send to displays</b>
            <NumberBox name="Hz" value={hz} min={1} max={20} change={setHz} />
          </div>
          <ScreenPicker mask={mask} change={setMask} />
          <small>
            Disabled screens keep their last image. Live output sends only
            changes.
          </small>
          <div className="row">
            <button
              className="soft"
              disabled={!gate.online || !mask.length}
              onClick={() =>
                run(async () => {
                  stop();
                  return (
                    "Acknowledged screens " +
                    (await send()).map((i) => i + 1).join(", ")
                  );
                })
              }
            >
              <Send /> Send once
            </button>
            <button
              className="soft"
              disabled={!gate.online}
              onClick={() => ask(true)}
            >
              <Monitor /> Test all five
            </button>
          </div>
          {confirm && (
            <div className="callout">
              Replace all five screens with numbered test cards? Live output
              will pause. Use Send once to restore the canvas.
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    stop();
                    const r = await rpc<number[]>("diagnostic");
                    return (
                      r.length +
                      " screens acknowledged. Check for numbers 1–5 from left to right."
                    );
                  })
                }
              >
                Run diagnostic
              </button>
            </div>
          )}
        </fieldset>
        {(notice || busy) && (
          <div role="status" className="callout">
            {busy ? "Working…" : notice}
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function Sources({ status: s, close, refresh }: Common) {
  const [cfg, set] = useState(s.config);
  const [github, secret] = useState(""),
    [forgetGit, forget] = useState(false),
    [notice, say] = useState("");
  const [key, reveal] = useState("");
  async function save() {
    try {
      await rpc("settings", { config: cfg, github, forgetGit });
      await refresh();
      secret("");
      forget(false);
      reveal("");
      say("Settings saved.");
    } catch (e) {
      say(String(e));
    }
  }
  return (
    <Dialog title="Data sources" close={close}>
      <div className="content">
        <div className="deviceTitle">
          <div className="badge">
            <Cpu />
          </div>
          <div>
            <b>Local signals</b>
            <small>Choose a layer and add a rule to use these values.</small>
          </div>
        </div>
        <div className="signals">
          {Object.entries(s.values).map(([k, v]) => (
            <div className="row" key={k}>
              <code>{k}</code>
              <span title={String(v)}>{String(v) || "—"}</span>
            </div>
          ))}
          {Object.entries(s.sources)
            .filter(([, v]) => v !== "Live")
            .map(([k, v]) => (
              <small key={k}>
                {k} · {v}
              </small>
            ))}
        </div>
        {(
          [
            ["gpu", "GPU monitoring"],
            ["spotify", "Spotify · Windows media session"],
            ["discovery", "Discover Times Gate on startup"],
            ["events", "Script events · Blender, AI agents, REST & WebSocket"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="toggle">
            <input
              type="checkbox"
              checked={cfg[k]}
              onChange={(e) => set({ ...cfg, [k]: e.target.checked })}
            />
            {label}
          </label>
        ))}
        {s.events && (
          <div className="callout">
            127.0.0.1:47831 · POST /events or WS /ws
            <button
              className="soft"
              onClick={async () => {
                try {
                  reveal(key ? "" : await rpc<string>("eventKey"));
                } catch (e) {
                  say(String(e));
                }
              }}
            >
              {key ? "Hide" : "Show"} script key
            </button>
            {key && (
              <input readOnly value={key} onFocus={(e) => e.target.select()} />
            )}
          </div>
        )}
        <hr />
        <b>Weather · Open-Meteo</b>
        <small>
          Coordinates enable online weather in °C. Clear both fields to disable.
        </small>
        <div className="form2">
          {(["latitude", "longitude"] as const).map((k) => (
            <label key={k}>
              {k === "latitude" ? "Latitude" : "Longitude"}
              <input
                value={cfg[k]}
                onChange={(e) => set({ ...cfg, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <label>
          GitHub repository
          <input
            placeholder="owner/repository"
            value={cfg.repo}
            onChange={(e) => set({ ...cfg, repo: e.target.value })}
          />
        </label>
        <label>
          GitHub token · optional
          <input
            type="password"
            autoComplete="off"
            placeholder={
              s.hasGit
                ? "Stored in Credential Manager"
                : "For private repositories"
            }
            value={github}
            onChange={(e) => secret(e.target.value)}
          />
        </label>
        {s.hasGit && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={forgetGit}
              onChange={(e) => forget(e.target.checked)}
            />{" "}
            Remove stored token
          </label>
        )}
        <label>Calendar · local iCalendar file</label>
        <div className="row">
          <input
            placeholder="Path to .ics"
            value={cfg.calendar}
            onChange={(e) => set({ ...cfg, calendar: e.target.value })}
          />
          <button
            title="Choose calendar"
            onClick={async () => {
              try {
                const f = await invoke<string | null>("calendar_file");
                if (f) set({ ...cfg, calendar: f });
              } catch (e) {
                say(String(e));
              }
            }}
          >
            <FolderOpen />
          </button>
        </div>
        <div className="row">
          <button className="primary" onClick={save}>
            <Check /> Apply settings
          </button>
          <small role="status">{notice}</small>
        </div>
      </div>
    </Dialog>
  );
}
