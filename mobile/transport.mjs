export const discovery = "https://app.divoom-gz.com/Device/ReturnSameLANDevice";
export function devices(raw) {
  return (raw.DeviceList || [])
    .map((row) => ({
      ip: row.DevicePrivateIP,
      revision: Number(row.Hardware),
      id: String(row.DeviceId || ""),
      mac: String(row.DeviceMac || ""),
    }))
    .filter(
      ({ ip, revision, id, mac }) =>
        [400, 402].includes(revision) &&
        id &&
        mac &&
        /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip) &&
        ip.split(".").length === 4 &&
        ip
          .split(".")
          .every((s) => /^(0|[1-9]\d{0,2})$/.test(s) && Number(s) < 256),
    );
}
export function match(list, paired) {
  // Never silently follow a matching private IP to another network or host.
  return list.find(
    (x) =>
      x.id === paired.id &&
      x.ip === paired.ip &&
      x.mac === paired.mac &&
      x.revision === paired.revision,
  );
}
export function driver(device, token, request) {
  const rev402 = device.revision === 402;
  const url =
    "http://" + device.ip + (rev402 ? ":9000/divoom_api" : ":80/post");
  async function post(cmd) {
    const payload = { ...cmd, LocalToken: Number(token) };
    if (rev402) payload.ReturnCode = 0;
    const reply = await request(url, payload);
    const codes = [reply.error_code, reply.ReturnCode].filter(
      (x) => x !== undefined,
    );
    if (!codes.length || codes.some((x) => x !== 0))
      throw Error("Device rejected the request");
    return reply;
  }
  return {
    async ping() {
      const r = await post(
        rev402
          ? { Command: "Channel/GetClockInfo", LcdIndex: 0, LcdIndependence: 0 }
          : { Command: "Channel/GetAllConf" },
      );
      if (
        !Number.isInteger(r.Brightness) ||
        r.Brightness < 0 ||
        r.Brightness > 100
      )
        throw Error("Invalid device reply");
    },
    async counter() {
      const r = await post({ Command: "Draw/GetHttpGifId" });
      const n = r.PicId ?? r.PicID;
      if (!Number.isInteger(n) || n < 0 || n >= 2147483640)
        throw Error("Invalid image counter");
      return n;
    },
    async send(index, id, jpeg) {
      await post({
        Command: "Draw/SendHttpGif",
        LcdArray: [0, 1, 2, 3, 4].map((i) => Number(i === index)),
        PicNum: 1,
        PicWidth: 128,
        PicOffset: 0,
        PicID: id,
        PicSpeed: 1000,
        PicData: jpeg,
      });
    },
  };
}
export async function publish(gate, state, frames, save, force = false) {
  let id = await gate.counter();
  if (id < state.lastID) state.sent = [];
  let count = 0;
  for (let i = 0; i < 5; i++) {
    if (!frames[i] || (!force && state.sent[i] === frames[i])) continue;
    await gate.send(i, ++id, frames[i]);
    state.sent[i] = frames[i];
    state.lastID = id;
    save();
    count++;
  }
  return count;
}
