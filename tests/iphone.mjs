import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { randomInt } from "node:crypto";
import { devices, match, driver, publish } from "../mobile/transport.mjs";

const bundle = readFileSync("release/Pixel Studio.js", "utf8");
const secret = randomInt(1e6, 1e8);
const item = {
  Hardware: 400,
  DeviceId: 1,
  DeviceMac: "example",
  DevicePrivateIP: "192.168.0.2",
};
const found = devices({ DeviceList: [item] })[0];
assert(!match([{ ...found, id: "2" }], found));
assert(!match([{ ...found, ip: "192.168.0.7" }], found));
for (const ip of [
  "8.8.8.8",
  "127.0.0.1",
  "192.168.0.2:80",
  "10.1.2.300",
  "10.1.2.03",
]) {
  assert.equal(
    devices({ DeviceList: [{ ...item, DevicePrivateIP: ip }] }).length,
    0,
  );
}
for (const rev of [400, 402]) {
  const cmds = [];
  const gate = driver(
    { ...found, revision: rev },
    secret,
    async (url, body) => {
      assert(url.endsWith(rev === 400 ? ":80/post" : ":9000/divoom_api"));
      assert.equal(body.ReturnCode, rev === 402 ? 0 : undefined);
      assert(body.LocalToken === secret);
      cmds.push(body.Command);
      return {
        Brightness: 45,
        PicID: 9,
        ...(rev === 400 ? { error_code: 0 } : { ReturnCode: 0 }),
      };
    },
  );
  await gate.ping();
  assert.equal(await publish(gate, { sent: [] }, [null, "abc"], () => {}), 1);
  assert.deepEqual(cmds, [
    rev === 400 ? "Channel/GetAllConf" : "Channel/GetClockInfo",
    "Draw/GetHttpGifId",
    "Draw/SendHttpGif",
  ]);
}
let disk = "",
  access = "",
  seen = [],
  votes = 42,
  outside = false;
const locals = {
  console,
  Script: { complete() {}, setShortcutOutput() {} },
  config: { runsInApp: true },
  args: {},
  Keychain: {
    contains: () => !!access,
    set: (k, d) => (access = d),
    get: () => access,
  },
  Alert: class {
    addAction() {}
    addCancelAction() {}
    addSecureTextField() {}
    addTextField() {}
    textFieldValue(i) {
      return i ? "Abc012345678" : String(secret);
    }
    async presentAlert() {
      return 0;
    }
  },
  FileManager: {
    local: () => ({
      joinPath() {
        return "state";
      },
      libraryDirectory() {
        return "local";
      },
      fileExists() {
        return !!disk;
      },
      writeString: (p, x) => (disk = x),
      readString: () => disk,
    }),
  },
  Color: class {
    constructor(v) {
      this.value = v;
    }
  },
  Size: class {},
  Rect: class {
    constructor(...r) {
      this.r = r;
    }
  },
  DrawContext: class {
    ops = [];
    setFillColor(c) {
      this.color = c.value;
    }
    fillRect(rect) {
      this.ops.push([this.color, rect.r]);
    }
    getImage() {
      assert(this.ops.length > 500);
      assert(!this.respectScreenScale);
      return this.ops;
    }
  },
  Data: { fromJPEG: (ops) => ({ toBase64String: () => JSON.stringify(ops) }) },
  Request: class {
    constructor(url) {
      this.url = url;
      this.response = { statusCode: 200 };
    }
    async loadString() {
      const url = this.url;
      if (url.includes("ReturnSameLANDevice"))
        return JSON.stringify({ DeviceList: outside ? [] : [item] });
      if (url.includes("scholar"))
        return [5, 2, 1, 0, 0, 0]
          .map((x) => '<td class="gsc_rsb_std">' + x + "</td>")
          .join("");
      if (url.includes("arxiv"))
        return '<div class="list-title mathjax"><span>Title:</span>Example</div>';
      if (url.includes("daily_papers"))
        return JSON.stringify([
          { paper: { title: "Paper", id: "2601.12345", upvotes: votes } },
        ]);
      if (url.includes("api/models")) return '[{"id":"group/Model"}]';
      return "<item><title>Research</title><pubDate>Fri, 18 Dec 2026 05:00:13 GMT</pubDate></item>";
    }
    async loadJSON() {
      assert(!outside);
      assert.equal(this.onRedirect(), null);
      const x = JSON.parse(this.body);
      assert(x.LocalToken === secret);
      if (x.Command === "Draw/SendHttpGif") seen.push(x);
      return { error_code: 0, PicId: 10 + seen.length, Brightness: 40 };
    }
  },
};
const run = () => vm.runInNewContext("(async()=>{" + bundle + "\n})()", locals);
await run();
assert.equal(seen.length, 5);
seen.forEach((x, i) => {
  assert.equal(x.PicID, 11 + i);
  assert.deepEqual(
    x.LcdArray,
    [0, 1, 2, 3, 4].map((n) => Number(n === i)),
  );
  assert.equal(x.PicNum, 1);
});
assert(!disk.includes(String(secret)));
locals.config.runsInApp = false;
await run();
assert.equal(seen.length, 5);
const state = JSON.parse(disk);
state.feeds.hot.next = 0;
disk = JSON.stringify(state);
votes++;
await run();
assert.equal(seen.length, 6);
assert.equal(seen[5].LcdArray[1], 1);
outside = true;
let result;
locals.Script.setShortcutOutput = (s) => {
  result = s;
};
await run();
assert.match(result, /No Times Gate/);
assert.equal(seen.length, 6);
outside = false;
locals.args.shortcutParameter = "sync";
locals.config.runsInApp = true;
await run();
assert.match(result, /No changes.*5\/5/);
locals.config = { runsInWidget: true };
let widget;
locals.ListWidget = class {
  addText(s) {
    return { value: s };
  }
  addDate() {
    return { applyTimeStyle() {} };
  }
  addSpacer() {}
};
locals.Font = { boldMonospacedSystemFont() {}, mediumSystemFont() {} };
locals.Color.white = () => "#fff";
locals.Script.setWidget = (w) => {
  widget = w;
};
const earliest = Date.now() + 1800000;
await run();
assert(widget.refreshAfterDate.getTime() >= earliest);
assert.equal(seen.length, 6);
const partial = { sent: [] };
const retry = [];
const flaky = {
  counter: async () => partial.lastID ?? 25,
  send: async (i) => {
    retry.push(i);
    if (retry.length === 2) throw Error("lost connection");
  },
};
await assert.rejects(
  publish(flaky, partial, ["a", "b", "c"], () => {}),
  /lost connection/,
);
assert.deepEqual(partial.sent, ["a"]);
await publish(flaky, partial, ["a", "b", "c"], () => {});
assert.deepEqual(retry, [0, 1, 1, 2]);
flaky.counter = async () => 0;
assert.equal(await publish(flaky, partial, ["a", "b", "c"], () => {}), 3);
console.log(
  "iPhone bundle passed simulated pairing, rendering, both routes, caching, differential updates and missing device tests",
);
