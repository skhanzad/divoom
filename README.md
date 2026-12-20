# Pixel Studio

Pixel Studio is a Windows x64 editor for a Divoom Times Gate. A Tauri 2 window runs React and TypeScript. A bundled Python process handles discovery, data sources, event ingestion and screen transfers.

## Install and pair

1. Run **Pixel-Studio-Setup.exe** (version 1.1.1) and launch Pixel Studio. This local build is unsigned. The installer is per user and bundles Python. WebView2 is required. The installer may download the runtime if Windows lacks it.
2. Connect the Times Gate to Wi-Fi in the Divoom app. Use a trusted network where this PC can reach the device. Find **LocalToken** in the device settings and enable local API access if offered.
3. In **Times Gate**, select the discovered device or enter its LAN IPv4 address. Select **Auto-detect** for manual setup, or choose hardware 400 or 402. Enter the numeric token locally and choose **Test & connect**. A successful connection saves the IP and revision and associates the token with that IP in Windows Credential Manager.
4. Choose **Test all five → Run diagnostic**. This replaces all five displays with numbered cards. Verify 1 through 5 from left to right. The app reports HTTP acknowledgments. Only visual inspection confirms the physical result.
5. Choose which displays to drive and set the output rate. **Send once** forces an update of those screens, including after diagnostics. **Go live** follows the editor. Press Space for animation. Stopping output leaves the last images on the device. To restore a manufacturer face, choose it in the Divoom app.

The first launch can use Divoom's [same-network service](https://app.divoom-gz.com/Device/ReturnSameLANDevice). Disable startup discovery in **Data sources** for local-only operation. Manual pairing and transfers use direct LAN HTTP. The device protocol transmits LocalToken without TLS. Never use an untrusted network. The saved device reconnects with increasing delays of up to 60 seconds. Live sending starts only on request each launch. If the IP changes, confirm the new address and pair again. **Disconnect** clears the startup target. **Forget** also deletes the current IP's credential.

## Research desk

Click **Research** and then **Go live**. Switching back to **Studio** stops output and keeps your art project intact. The Times Gate displays images over Wi-Fi. Its supported LAN commands don't install a feed reader on the device. Keep Pixel Studio running on an awake Windows PC with access to the Times Gate and the internet. You can minimize the window. The device cannot fetch new research through Pixel Studio while the host is offline.

**Automatic updates at sign-in**. In the portable release, **Start Research Desk.lnk** opens Pixel Studio with `--research-live`, reconnects to the saved device and starts live output on all five screens. To run it at each Windows sign-in, press Windows+R, enter `shell:startup`, and copy that shortcut into the folder. Leave the portable folder in place. For an installed copy, create a shortcut to the installed `pixel-studio.exe` and append ` --research-live` after the quoted path in Target. Use only one copy. Remove the startup shortcut to disable automatic launch. Normal launches require **Go live**.

Use **Feed settings** to enable network updates, choose a category and enter a public Scholar URL or author ID. On this PC your profile can be configured separately from the build. No Google login, cookies or API key are required. Comma-separated topics and authors prioritize matching entries in the lists and on the device. Matching is local and case-insensitive.

| LCD | Data and selection | Normal refresh |
| --- | --- | --- |
| 01 | [Google Scholar](https://scholar.google.com/intl/us/scholar/citations.html) public profile. Total citations, annual bars, latest year, h-index and i10-index. Click the screen for the graph and change since the previous check. | 6 hours |
| 02 | [Hugging Face Daily Papers](https://huggingface.co/blog/daily-papers). Up to 80 recent arXiv submissions ranked by community upvotes, with publication date as the tiebreaker. | 30 minutes |
| 03 | First 50 papers in the selected [arXiv recent listing](https://arxiv.org/list/cs.AI/recent). Dates reflect announcements. | 1 hour |
| 04 | Latest stories by publication date from [OpenAI](https://openai.com/news/rss.xml), [Google DeepMind](https://deepmind.google/blog/rss.xml), [MIT News AI](https://news.mit.edu/rss/topic/artificial-intelligence2) and the [Hugging Face blog](https://huggingface.co/blog/feed.xml). | 30 minutes |
| 05 | [Trending models](https://huggingface.co/models?sort=trending) ordered by Hugging Face trending score. DL shows the Hub's download count. | 30 minutes |

**On feed change** is the live default. Tiny animations play only in the desktop preview. The hardware holds each card until the displayed information changes, you change the selection, or the app needs to restore the screens after reconnecting. Only changed screens receive new images during normal operation. Firmware may show a loading icon briefly for each actual transfer. Use **Next page** for longer titles and **Next items** to advance the feeds. Optional live rotation every 1, 5 or 15 minutes per page can bring back a brief loading icon at those intervals. The faster per-item rotation is for offline preview only. Feed checks run independently in every mode.

Click any screen to read its current item. Pin an entry to hold it while other displays advance. Pause freezes animation and rotation. Use the bookmark icon for a local reading list of up to 500 items. **BibTeX** copies a draft citation from feed metadata. Check author lists and paper versions against the original before publication.

Feed settings and last successful results are kept in `%LOCALAPPDATA%\Pixel Studio\research.json` and `research-cache.json`. Pausing fetches leaves cached entries available. Unavailable or outdated sources are marked cached. The refresh button respects per-source cooldowns. Source page layout changes, private profiles, rate limiting or network outages may prevent updates. Pins, bookmarks, rotation preferences and topic priorities stay in local WebView storage. No profile data is embedded in installers.

Research values are also available as editor rules. Try `scholar.citations`, `scholar.h`, `scholar.i10`, `scholar.change`, `papers.votes`, `arxiv.title`, `news.title` or `models.downloads`. These fields use the first item in each feed's original ranking. Screen rotation and personal priority terms are local to the research view.

## iPhone research updater

The iPhone companion runs in [Scriptable](https://apps.apple.com/app/id1405459188) and sends still images directly to a Times Gate over trusted home Wi-Fi. It uses the same pixel renderer as the desktop app. It can fetch the five research feeds while your PC is off. The full editor and its pins, filters, saved list and timeline stay on Windows. The phone uses the first page of the leading item for each feed.

1. Install Scriptable and open it. With both devices on trusted home Wi-Fi, open **iPhone setup** from the portable release on the original development PC. Scan the QR code using the iPhone Camera. Tap **Copy Pixel Studio script**, open Scriptable, tap **+**, paste, name the script **Pixel Studio** and tap the play triangle. Alternatively, copy the contents of **Pixel Studio.js** directly. The transfer window serves the script and setup page over local HTTP for 30 minutes or until closed. Close it after copying. A personalized build includes the public Scholar ID and category.
2. Select the Times Gate address, enter your LocalToken in Scriptable and check the public Scholar ID. Tap **Pair & update** and allow Local Network access. The paired settings and token are stored in Scriptable Keychain. Keep only trusted scripts in that app. Never paste the token into the transfer page. Like the desktop app, the device API uses local HTTP. The first run updates all available displays. Check for **5/5 cards** and inspect the actual panels.
3. Add a Scriptable widget to the Home Screen, edit it and set Script to **Pixel Studio**. The widget requests a refresh after 30 minutes. iOS determines when it runs. For scheduled attempts, use **Shortcuts → Automation → + → Time of Day → Daily → Run Immediately**, then add Scriptable's **Run Script**, select **Pixel Studio**, and pass the text `sync` as the parameter. Run once while unlocked to approve permissions. Repeat for other times, or add an automation when joining your home Wi-Fi. Check the first automatic run with the PC off.
4. Keep one active sender to avoid conflicting updates. **Stop live** in Windows if using the phone as primary. To disable automatic live startup, move the Pixel Studio shortcut out of `shell:startup`. The phone needs internet access for Divoom discovery and feeds. It skips sending if the saved device ID, MAC address, revision and private IP do not match. If the IP changes, use **Pair again**. **Restore all five** forces a redraw. **Forget pairing** clears the phone cache and saved credentials. To retire the phone updater, also remove its widget and Shortcuts automations.

The PC is only needed for initial transfer. iOS may defer or skip background work. The phone cannot reach the display while away from home Wi-Fi. Use an always-on host if uninterrupted operation is essential. See [Apple background scheduling](https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app) and [Shortcuts triggers](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios).

For development, run `npm run iphone` for a generic build or `npm run iphone -- --profile` to prefill the local public profile and category. Run `npm run test:iphone` to exercise the built script under simulated Scriptable APIs. The optional QR window uses the project Python environment with Tk and `qrcode==8.3.1` installed. Run `.venv\Scripts\python.exe scripts\iphone_transfer.py` on the original paired PC. It listens on the Wi-Fi interface and restricts requests to the local /24.

## Create a scene

- Use the arrow beside the project name for a blank scene, the editable starter, opening a project, saving a copy or exporting the current 640 × 128 PNG. Click the name to rename. The most recent working project autosaves to this user's WebView IndexedDB. Save a separate `.pixel` file before replacing a project or uninstalling. Files include sprite images and rules. They exclude credentials, acquired data and connector settings.
- Click or drag assets onto the canvas. Each 128-pixel band corresponds to one display. Zoom, scroll and toggle guides or the grid. Zoom is relative to the fitted view. The grid is eight pixels at low zoom and one pixel at 400% and above.
- **V** selects, **B** draws, **E** erases, **I** samples color and **T** inserts text. The pencil paints the selected unlocked paint or imported image layer. Otherwise it creates a transparent layer. Choose **Layers → New paint layer** for a separate overlay. Select a layer to edit its text, dimensions, tint or motion. White tint restores original colors.
- Drag layer rows or use the arrows to reorder them. The first layer is in front. Use the eye and lock to control visibility and prevent movement. Arrow keys nudge a selection, Shift nudges ten pixels. Ctrl+D duplicates, Delete removes. Ctrl+Z and Ctrl+Y undo and redo. Ctrl+S saves a copy. Ctrl+O opens a file.
- Import PNG, JPEG, WebP, multiple stills as an ordered sequence, or animated GIF. Frames are normalized to the first frame size with nearest-neighbor sampling, up to 640 × 128. The GIF's initial delay sets a uniform playback speed. A sprite supports up to 200 frames. In **Properties → Animation** select a frame, duplicate it and draw the next pose. A zero speed freezes the first frame.
- Scrub the ruler, drag a clip or trim either edge. The diamond adds a position key. After the first key, moving an object writes a key at the playhead. Drag diamonds to retime them and double-click to delete. Positions interpolate linearly. Project duration scales clips and keys. Timeline fps controls local playback. Sprite speed controls frame cycling and behavior. Output Hz independently limits hardware updates. Keep the window active for smooth playback because Windows can throttle minimized webviews.
- Select **Rules → Add rule**. For a text object, choose `system.cpu`, `always`, `text` and `CPU $value%`. For a sprite, set `gpu.percent > 70` to **behavior → Pulse**. Choose a numeric field with **always** and **x → $value** to move it horizontally. A literal or `$value` can supply a property. Colors use six-digit hex. Rules apply in order after position interpolation and before motion. Later matching rules win. Missing data leaves the underlying value intact. Hidden or trimmed objects can be selected in Layers.

## Data sources

Open **Data sources** to inspect live fields and save settings. Network connectors run only after configuration. Remote service failures clear stale readings and leave other sources running.

| Input | Configuration and sample fields |
| --- | --- |
| CPU and memory | Local psutil, every second. `system.cpu`, `system.ram` in percent and `system.usedGB` |
| GPU | NVIDIA's installed nvidia-smi reports the first GPU every three seconds. A Windows 3D engine counter fallback reports aggregate utilization where available. `gpu.percent`, optionally `gpu.temp` and `gpu.memoryMB` |
| Weather | Set both latitude and longitude. [Open-Meteo](https://open-meteo.com/en/docs) provides `weather.temp` in °C, `weather.wind` in km/h, `weather.humidity` and `weather.code` every ten minutes. Clear both coordinates to disable. Observe the provider's usage and attribution terms. |
| Spotify | Enable the local [Windows media session](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessionmanager) connector and play Spotify on this PC. `spotify.title`, `spotify.artist`, `spotify.playing`. No account token required. No active session yields empty metadata. |
| Calendar | Choose a trusted local .ics file up to 4 MB. Recurrences and all-day events are included. `calendar.title`, `calendar.start`, `calendar.minutes` and `calendar.active` reflect the current or next event over 30 days. The file is reread each minute. |
| GitHub | Enter owner/repository and optionally a token with repository metadata read access. [GitHub repository API](https://docs.github.com/en/rest/repos/repos#get-a-repository) supplies `github.stars`, `github.forks` and `github.issues` every two minutes. The issue count includes open pull requests. |
| Blender | Run the bundled render handler to publish `blender.frame`, `blender.total`, `blender.progress` in percent and `blender.status`. Progress is measured by frames written across the scene range. A single still reports start and completion. |
| AI agents | The bundled JSON hook maps agent events into `agent.status`, `agent.tool` and `agent.event`. It excludes prompts and responses. |
| Custom events | Use local HTTP or WebSocket to publish any scalar fields in the custom namespace. |

Settings live in `%LOCALAPPDATA%\Pixel Studio\settings.json`. Secrets use Windows Credential Manager entries under `PixelStudio/`. The GitHub token can be removed in Data sources. To rotate the script key, disable Script events, remove `PixelStudio/events` from Credential Manager, then enable the receiver again. Uninstallation may leave these per-user credentials and settings.

## Extend with scripts

Enable **Script events** and choose **Apply settings**. Only then does the Python process listen on 127.0.0.1 port 47831. The editor bridge itself uses private pipes. Event clients can post values only. They cannot read the device token, change settings or execute commands.

The source folder contains `examples`. In the installed app, find the same files in `engine\examples` beside the executable. The app needs no Python installation. Standalone client scripts use a separate Python 3 interpreter or Blender's Python. The included client retrieves the event key for the current Windows user. A process-scoped `PIXEL_STUDIO_KEY` can override it. Do not put secrets in projects or shell command arguments.

```powershell
python examples/pixel_event.py custom.build progress=65 status=running --ttl 120
python examples/pixel_event.py agent status=thinking
```

These events expose `custom.build.progress`, `custom.build.status` and `agent.status`. In another Python program import `publish` from pixel_event and call `publish("custom.job", {"done": 4, "total": 8})`.

- **Blender**. Open the saved `blender_progress.py` file in Blender's Text Editor after loading the scene and run it once. Keep `pixel_event.py` beside it. The [render handlers](https://docs.blender.org/api/5.0/bpy.app.handlers.html) attach to that session. Alternatively launch Blender with `--python` and the script path before the render options.
- **AI agents**. Point a lifecycle hook at `python <absolute-path-to-agent_hook.py>`. Supply a JSON object via stdin or the first argument. It recognizes `hook_event_name`, `event` or `type` plus optional `tool_name`. Events such as UserPromptSubmit, Stop and agent-turn-complete map to working or complete. Other event names pass through.
- **REST and WebSocket**. Send JSON via POST to `http://127.0.0.1:47831/events` or as a text frame on `ws://127.0.0.1:47831/ws`. Both require an Authorization header with the Bearer scheme and the script key. Browser Origin headers are rejected. Set application/json for HTTP. An accepted event returns `{"ok":true}`.

```json
{"source":"custom.build","values":{"progress":65,"status":"running"},"ttl":120}
```

Each message replaces one source snapshot. Accepted sources are agent, blender, custom and custom followed by a dot and a short identifier. Use letters, digits, underscores or hyphens in field names. Use 1–64 scalar fields per message, up to 32 KiB, and TTL from 1 to 86400 seconds. The default is 300 seconds. Values expire in memory. Add native polling connectors in `backend/sources.py` by registering an async producer returning a field dictionary and adding its settings to the validator and React panel.

## Build and verify from source

Use Windows x64 with Node.js 24, Rust stable MSVC, Visual Studio C++ build tools and Windows SDK, WebView2, and uv with Python 3.13. Run these PowerShell commands from the repository root.

```powershell
npm.cmd ci
uv venv --python 3.13
uv pip install -r requirements.txt
npm.cmd run desktop
```

Close the development window before packaging. The package command freezes Python and its dependencies, copies the script kit and documentation, builds the frontend and Rust release, and creates an NSIS installer. Release paths are under `src-tauri\target\release`. Keep the adjacent engine directory when using the unpacked executable.

```powershell
.venv\Scripts\python.exe -m pytest -q
npm.cmd test
npm.cmd run test:editor
npm.cmd run package
npm.cmd run test:native
```

After loading feeds, `node tests/research.mjs` exercises the desk using the local cache without sending images to hardware. Set `PIXEL_TEST_FEEDS=1` to also test populated Scholar and paper views during the native smoke test.

The editor test uses installed Chrome through Playwright. Close other Pixel Studio instances before the native smoke test. That test launches an isolated WebView profile and checks the bundled engine and discovery. For optional online tests run `.venv\Scripts\python.exe tests/integrations.py` with port 47831 free. It queries public weather and repository data and runs a temporary two-frame animation if Blender is installed. Automated tests do not send images to a real Times Gate.

## Protocol notes

Divoom's [device identification and routing implementation](https://github.com/DivoomDevelop/mcp-divoom-lan/blob/9663f94ecd93e86684eb1171b42b92c1acade2fa/src/devices.ts) and [TimeGate transport](https://github.com/DivoomDevelop/mcp-divoom-lan/blob/9663f94ecd93e86684eb1171b42b92c1acade2fa/src/timegate.ts) define the two routes, success fields, integer LocalToken and brightness probes. The [TimeGate guide](https://github.com/DivoomDevelop/mcp-divoom-lan/tree/9663f94ecd93e86684eb1171b42b92c1acade2fa) distinguishes JPEG frames from Pixoo raw RGB. The [working Home Assistant integration](https://github.com/averhaegen/hacs-divoom-times-gate-dev/blob/e8475a1485e00340646bcd52f39971ad34429990/custom_components/divoom_times_gate/device.py) provides an independent reference for image payloads and display masks.

| Hardware | HTTP target | Probe | Output |
| --- | --- | --- | --- |
| 400 | port 80, /post | Channel/GetAllConf | Draw/CommandList for small batches with sequential fallback |
| 402 | port 9000, /divoom_api | Channel/GetClockInfo | Ordered single requests with ReturnCode in the envelope |

The discovery service supplies Hardware. Manual auto-detection infers the profile from a successful authenticated brightness probe. The backend reads the picture counter or resets it when unsupported, then sends increasing IDs and 128 × 128 base64 JPEG files with one-hot LcdArray masks using Draw/SendHttpGif. Each output cycle samples one canvas time. At most one live frame is in flight. Obsolete intermediate poses are discarded, unchanged LCDs skipped and failed transfers invalidate the cache. Diagnostic cards bypass batching. A batch acknowledgment cannot guarantee simultaneous physical scanout. Firmware, JPEG complexity and Wi-Fi latency determine the effective refresh rate.
