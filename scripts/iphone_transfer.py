"""Show a temporary local QR transfer window for a single Scriptable file."""

import asyncio
import ipaddress
import json
import os
import secrets
import socket
import time
import tkinter as tk
from pathlib import Path

import qrcode
from aiohttp import web
from PIL import ImageTk

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / "release" / "Pixel Studio.js"
PAGE = """<!doctype html>
<html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta charset="utf-8"><title>Pixel Studio • iPhone</title>
<style>
body{font:17px/1.5 system-ui;color:#edf2ff;background:#0c1020;margin:36px auto;padding:0 22px;max-width:570px}
b,a,h4{color:#60ecd0}h4{letter-spacing:2px;font-size:13px}h1{line-height:1.1}
li{margin-bottom:14px}ol{padding-left:22px}
button{background:#62efd1;border:0;padding:16px;font:600 17px system-ui;border-radius:12px;width:100%;color:#111831}
textarea{width:96%;font:12px monospace;background:#121933;color:#b9c7dd;border:0;padding:8px}
summary{padding:12px 0} small{color:#adc2d9} #info{color:#f4cd6d}
</style>
<h4>PIXEL STUDIO &nbsp; / &nbsp; iPHONE</h4><h1>Research Desk</h1>
<p>Use only on trusted home Wi-Fi. This page does not need your LocalToken.</p>
<ol>
<li>Install <a href="https://apps.apple.com/app/id1405459188" rel="noreferrer">Scriptable</a> and open it once. Come back here.</li>
<li>Copy the script. In Scriptable, tap <b>+</b>, paste into the empty editor and name the script <b>Pixel Studio</b>.</li>
</ol>
<button id="copy" disabled>Loading script…</button><p id="info"></p>
<details id="source"><summary>Review or select code manually</summary><textarea readonly id="code" rows="9"></textarea></details>
<ol start="3"><li>Tap the play triangle. Choose your Times Gate. Enter the LocalToken <b>only inside Scriptable</b>. Confirm your public Scholar ID, tap <b>Pair &amp; update</b> and allow Local Network access. Check for five cards.</li>
<li>For recurring checks, add a Scriptable widget on your Home Screen. Edit the widget and choose <b>Pixel Studio</b>. iOS chooses the actual frequency.</li>
<li>For scheduled checks, open Shortcuts → Automation → + → Time of Day → Daily → Run Immediately. Add Scriptable’s <b>Run Script</b>, select Pixel Studio and set its parameter to <b>sync</b>. Repeat for other times. Run once to grant permissions.</li></ol>
<small>Use one live sender at a time. You can close this page after pasting. No PC connection is needed for the script. Updates require access to your Times Gate on home Wi-Fi and the public feeds.</small>
<script src="page.js"></script></html>"""
CLIENT = """
const box=document.getElementById("code"),source=document.getElementById("source"),
  copy=document.getElementById("copy"),info=document.getElementById("info");
fetch("studio.js",{cache:"no-store"}).then(r=>{
  if(!r.ok)throw Error();
  return r.text()
}).then(text=>{
  box.value=text;copy.textContent="Copy Pixel Studio script";copy.disabled=false
}).catch(()=>{info.textContent="Transfer unavailable. Rescan while the PC transfer window is open."});
copy.onclick=()=>{
  source.open=true;
  box.focus();box.select();box.setSelectionRange(0,box.value.length);
  let ok=false;
  try{ok=document.execCommand("copy")}catch{}
  if(ok){source.open=false;info.textContent="Copied. Open Scriptable and tap + to paste."}
  else info.textContent="Touch the code, choose Select All, then Copy.";
};
"""


def local_address():
    target = json.loads(
        (Path(os.environ["LOCALAPPDATA"]) / "Pixel Studio/settings.json").read_text()
    )["target"]["host"]
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.connect((target, 80))
        host = sock.getsockname()[0]
    if not ipaddress.ip_address(host).is_private:
        raise RuntimeError("Expected a local address")
    return host


async def main():
    address = local_address()
    subnet = ipaddress.ip_network(address + "/24", strict=False)
    script = FILE.read_bytes()
    prefix = "/" + secrets.token_urlsafe(18) + "/"
    content = {
        prefix: ("text/html", PAGE.encode()),
        prefix + "page.js": ("application/javascript", CLIENT.encode()),
        prefix + "studio.js": ("text/plain", script),
    }
    deadline = time.monotonic() + 1800
    transferred = False

    async def serve(request):
        nonlocal transferred
        if (
            time.monotonic() > deadline
            or not request.remote
            or ipaddress.ip_address(request.remote) not in subnet
            or request.path not in content
        ):
            raise web.HTTPNotFound()
        mime, body = content[request.path]
        if request.path.endswith("/studio.js") and request.remote != address:
            transferred = True
            print("Script requested over Wi-Fi", flush=True)
        return web.Response(
            content_type=mime,
            charset="utf-8",
            body=body,
            headers={
                "Cache-Control": "no-store",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
            },
        )

    app = web.Application()
    app.router.add_get("/{tail:.*}", serve)
    runner = web.AppRunner(app, access_log=None, shutdown_timeout=1)
    await runner.setup()
    site = web.TCPSite(runner, address, 0)
    await site.start()
    url = f"http://{address}:{runner.addresses[0][1]}{prefix}"
    from aiohttp import ClientSession

    async with ClientSession() as s:
        async with s.get(url + "studio.js") as response:
            if await response.read() != script:
                raise RuntimeError("Script transfer self-test failed")
        async with s.get(url + "settings.json") as response:
            if response.status != 404:
                raise RuntimeError("Unexpected file access")
    print("Wi-Fi transfer checked", flush=True)
    win = tk.Tk()
    win.title("Pixel Studio  •  iPhone setup")
    win.resizable(False, False)
    win.configure(bg="#0c1020", padx=30, pady=18)

    def label(text, size, color="#eef3ff"):
        widget = tk.Label(
            win, text=text, font=("Segoe UI", size, "bold"), fg=color, bg="#0c1020"
        )
        widget.pack(pady=3)
        return widget

    label("PIXEL STUDIO     /     iPHONE", 11, "#60ecd0")
    label("Scan with your iPhone camera", 17)
    label("Use the same trusted Wi-Fi as this PC", 10, "#b9c7dd")
    qr = qrcode.QRCode(box_size=8, border=4)
    qr.add_data(url)
    img = ImageTk.PhotoImage(qr.make_image().get_image().convert("RGB"))
    tk.Label(win, image=img, bd=0).pack(pady=10)
    msg = label("Waiting for iPhone", 11, "#60ecd0")
    timer = label("", 10, "#b9c7dd")
    stopped = False

    def stop():
        nonlocal stopped
        stopped = True

    win.protocol("WM_DELETE_WINDOW", stop)
    tk.Button(win, text="Stop transfer", command=stop, padx=18, pady=4).pack(pady=6)
    win.attributes("-topmost", True)
    win.after(2500, lambda: win.attributes("-topmost", False))
    try:
        while not stopped and time.monotonic() < deadline:
            left = int(deadline - time.monotonic())
            timer.configure(
                text=f"Local transfer closes in {left // 60}:{left % 60:02d}"
            )
            if transferred:
                msg.configure(text="Script requested  •  Continue on iPhone")
            win.update()
            await asyncio.sleep(0.06)
    finally:
        win.destroy()
        await runner.cleanup()


if __name__ == "__main__":
    asyncio.run(main())
