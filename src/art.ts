// Original pixel sprites. Rows are indexed into a shared, editable palette.
const ink: Record<string, string> = {
  k: "#14132c",
  p: "#653fbc",
  v: "#ac7aff",
  m: "#f15199",
  r: "#e63862",
  s: "#ffa8ae",
  o: "#ff893c",
  y: "#ffdf74",
  w: "#f6fcff",
  b: "#5a83ee",
  c: "#57eeff",
  d: "#2c3c87",
  g: "#45db98",
  l: "#baff87",
  t: "#177b89",
};
const patterns: Record<string, string[]> = {
  ship: [
    "           kk",
    "          kwk",
    "        kkwck",
    "    kk kwwcbkk",
    "    kbkwwcbdddkk",
    "   kbwwwkkkkccwwkk",
    "  kkwwwwkccckwwwwwkk",
    "  kwbwmmkbbbkwwwwwwwk",
    "  kbdpmmwwwwoooooook",
    "   kbdppppbbdddddkk",
    "    kkkdbbbdkkkkk",
    "       kdbwwk",
    "        kkdbk",
    "          kkk",
  ],
  fox: [
    " kk          kk",
    " koko      kokk",
    " koook    koook",
    " kwoookkkkooowk",
    " kwooooooooowk",
    "  kooyooooyook",
    " kooooooooooook",
    " koookoooookook",
    "kooowkwooowkwook",
    "kwowwwwkkwwwwwok",
    " kwwwwwwwwwwwkk",
    "  kkwwwwwwwkk",
    "    kkkkkkk",
  ],
  bot: [
    "       cc",
    "       tc",
    "       kk",
    "    kkkkkkkk",
    "  kkwwwwwwwwkk",
    "  kwwwwwwwwwwk",
    "kkwkkkkkkkkkkwkk",
    "kbwkddcdddcdddwbk",
    "kbwkddcdddcdddwbk",
    "kkwkkkkkkkkkkwkk",
    "  kbwwwwwwwwbk",
    "   kkbbbbbbkk",
    "  ckwwkmmkwwkc",
    "  ckbwkkkwwbkc",
    "    kkddddkk",
    "    bb    bb",
  ],
  heart: [
    "  kkk   kkk",
    " krrrk krrrk",
    "krssrrkrrrrrk",
    "krsrrrrrrrrrk",
    "krrrrrrrrrrrk",
    "kmrrrrrrrrrmk",
    " kmrrrrrrrmk",
    "  kmrrrrrmk",
    "   kmrrrmk",
    "    kmrmk",
    "     kmk",
    "      k",
  ],
  ghost: [
    "     kkkkk",
    "   kkvvvvwkk",
    "  kvvwwwwwwvk",
    " kvwwwwwwwwwwk",
    " kvwwwwwwwwwwk",
    " kvwwwkkwwkkwk",
    " kvwwwkkwwkkwk",
    " kvwswwwwwwwsk",
    " kvwwwwwwwwwwk",
    " kvwwwwwwwwwwk",
    " kvwwwwwwwwwvk",
    " kvwwkkwwwkkvk",
    " kvwk  kvk  kk",
    "  kk    k",
  ],
  gem: [
    "   kkkkkkk",
    "  kccwwwcck",
    " kctcwwwctck",
    "kcttcwwwcttck",
    "kccccwwccccck",
    " kbccwwcccbk",
    "  kbccwccbk",
    "   kbcwcbk",
    "    kbcbk",
    "     kbk",
    "      k",
  ],
  fire: [
    "       k",
    "      kyk",
    "      kyok",
    "     kyook",
    "    koorok  k",
    "  k koroork ok",
    " kokorrroorkrk",
    " koorrooyorrrk",
    " krrrooyyoorrk",
    " kroooywwyoork",
    " kroyywwwyyork",
    "  koywwwwwyok",
    "   kyywwwyyk",
    "    kkkkkkk",
  ],
  shroom: [
    "     kkkkkk",
    "   kkrrrrrrkk",
    "  krwwrrrwwwrk",
    " krwwwrrrwwwrrk",
    " krwwrrrrrwrrrk",
    "krrrrrrwwrrrrwwk",
    "krwwrrwwwwrrrwwk",
    "krwwrrrwwrrrrrrk",
    "kmmrrrrrrrrrrmmk",
    " kkkkkkkkkkkkkk",
    "   kwwkwwkwwk",
    "   kwwkwwkwwk",
    "   kwwwwwwwwk",
    "    kkkkkkkk",
  ],
  planet: [
    "       kkkkk",
    "     kkvvvvmkk",
    "    kvwwvvvmmmk",
    "   kvwvvvmmmmmmk kk",
    "   kvvvvmmmmmppkyyk",
    "  kvvvmmmmpppyyook",
    " kkvmmmmppyyyoopk",
    "kykkppyyyyoooppk",
    "koyyyyoooppppppk",
    " koooooppvppppk",
    "kk kpppvvppppk",
    "    kkpppppkk",
    "      kkkkk",
  ],
  sprout: [
    "              ",
    "  kkk     kkk",
    " klglk   kglgk",
    " kgllgk kglggk",
    "  ktggkkgggtk",
    "   kttkgktkk",
    "     kkgkk",
    "     kkgk",
    "    kwwwwwk",
    "   kwwwwwwwk",
    "   kwkwwwkwk",
    "   kwwwwwwwk",
    "    kbbbbbk",
    "     kk kk",
  ],
};
export const assets = [
  ["ship", "Starship"],
  ["planet", "Saturn"],
  ["ghost", "Ghost"],
  ["heart", "Heart"],
  ["bot", "Pixel bot"],
  ["fox", "Fox"],
  ["gem", "Crystal"],
  ["shroom", "Mushroom"],
  ["fire", "Flame"],
  ["sprout", "Sprout"],
  ["sky", "Twilight sky"],
  ["ridge", "Alpine peaks"],
  ["pines", "Pine forest"],
  ["stars", "Starlight"],
];
export function surface(w = 640, h = 128) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function landscape(id: string, frame: number) {
  const ctx = surface();
  const rnd = random(99);
  function dot(x: number, y: number, c: string, w = 1, h = 1) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
  }
  if (id === "sky") {
    const ramps = [
      "#171549",
      "#221956",
      "#302072",
      "#4b2a92",
      "#7734ad",
      "#aa3bb4",
      "#dc50aa",
      "#fa739d",
      "#ffa680",
      "#ffce89",
    ];
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 640; x++) {
        const warmth = Math.max(0, 1 - Math.abs(x - 320) / 306);
        const pct = Math.max(
          0,
          y / 11 + warmth * warmth * 2 + Math.sin(x / 45) * 0.2,
        );
        const n = Math.min(9, Math.floor(pct + (rnd() > 0.84 ? 0.12 : 0)));
        dot(x, y, ramps[n]);
      }
    }
    for (let i = 0; i < 44; i++) {
      const x = rnd() * 640,
        y = 18 + rnd() * 45;
      const color = y > 42 ? "#fc80b3" : "#ab5ee8";
      ctx.globalAlpha = 0.24 + rnd() * 0.36;
      for (let j = 0; j < 8; j++)
        dot(
          x + rnd() * 37,
          y + rnd() * 5,
          color,
          3 + rnd() * 38,
          1 + rnd() * 2,
        );
    }
    ctx.globalAlpha = 1;
    for (let y = -31; y <= 31; y++) {
      const w = Math.round(Math.sqrt(31 * 31 - y * y));
      const col = [
        "#fff7bb",
        "#ffe78c",
        "#ffcb7d",
        "#ffa26c",
        "#ff706d",
        "#ff527f",
      ][Math.min(5, Math.floor((y + 31) / 10))];
      if (y > 5 && y % 5 === 0) continue;
      dot(320 - w, 51 + y, col, w * 2);
    }
    for (let i = 0; i < 15; i++)
      dot(245 + rnd() * 127, 46 + rnd() * 26, "#ff928b", 8 + rnd() * 45);
  } else if (id === "stars") {
    for (let i = 0; i < 215; i++) {
      const x = Math.floor(rnd() * 640),
        y = Math.floor(rnd() * 57);
      if (Math.abs(x - 320) < 36) continue;
      const glow = (i + frame) % 5 === 0;
      dot(x, y, glow ? "#fffedd" : rnd() > 0.4 ? "#f3cefe" : "#86b7ff");
      if (i % 14 === 0) {
        dot(x - 1, y, "#fff2f7", 3);
        dot(x, y - 1, "#fff2f7", 1, 3);
        if (glow) dot(x, y - 2, "#fff", 1, 5);
      }
    }
  } else if (id === "ridge") {
    const ridge = (
      points: number[],
      shade: string,
      light: string,
      edge: string,
      base: number,
    ) => {
      let noise = 0;
      for (let x = 0; x < 640; x++) {
        const u = (x / 640) * (points.length - 1),
          n = Math.floor(u),
          slope = points[n + 1] - points[n];
        noise = noise * 0.84 + (rnd() - 0.5) * 2.8;
        const y = Math.floor(points[n] + slope * (u - n) + noise);
        dot(x, y, shade, 1, base - y);
        if (x < 320 ? slope > 0 : slope < 0) {
          const depth = (1 - (u - n)) * 8 + rnd() * 3 + 4 * Math.sin(x * 0.55);
          dot(x, y, light, 1, Math.min(base - y, Math.max(1, depth)));
          if (rnd() > 0.22) dot(x, y, edge, 1, rnd() * 3);
        } else if (rnd() > 0.65) dot(x, y, light, 1, 2);
      }
    };
    ridge(
      [
        65, 43, 63, 48, 64, 55, 73, 60, 75, 69, 81, 71, 66, 73, 57, 62, 44, 60,
        49, 51, 44,
      ],
      "#a14aab",
      "#dd65ad",
      "#ff9eb1",
      88,
    );
    ridge(
      [
        46, 60, 38, 60, 72, 51, 67, 74, 65, 79, 83, 76, 71, 54, 72, 62, 36, 56,
        47, 68, 59,
      ],
      "#60369c",
      "#a34bb7",
      "#f87fbe",
      88,
    );
    ridge(
      [
        54, 31, 51, 68, 56, 69, 75, 79, 83, 85, 89, 84, 81, 77, 70, 76, 60, 68,
        53, 39, 62,
      ],
      "#352778",
      "#7247ba",
      "#d66ec2",
      90,
    );
    for (let y = 88; y < 128; y++) {
      const water = [
        "#fb86aa",
        "#df68b1",
        "#ad51b1",
        "#8246b3",
        "#5636a2",
        "#41328d",
        "#2c287a",
        "#242464",
      ][Math.floor((y - 88) / 5)];
      dot(0, y, water, 640);
      for (let j = 0; j < 46; j++) {
        const x = rnd() * 640;
        dot(x, y, rnd() > 0.55 ? "#9654c6" : "#6747bd", 2 + rnd() * 26);
      }
      for (let j = 0; j < 11; j++) {
        const x = 320 + (rnd() - 0.5) * (y - 48) * 2;
        dot(
          x,
          y,
          Math.abs(x - 320) < 25 ? "#ffd493" : "#fd85ae",
          1 + rnd() * 17,
        );
      }
    }
  } else if (id === "pines") {
    function pine(x: number, y: number, h: number, shade: string, lit: string) {
      dot(x - 1, y - h, shade, 2, h);
      for (let k = 1; k < h * 0.89; k++) {
        const width = Math.floor(
          ((k % Math.ceil(h / 5)) * 0.48 + k * 0.16) * (0.65 + rnd() * 0.45),
        );
        dot(x - width, y - h + k, shade, width * 2 + 1);
        if (rnd() > 0.45) dot(x + (x < 320 ? width : -width), y - h + k, lit);
      }
    }
    for (let i = 0; i < 3; i++) {
      const col = ["#342770", "#211e53", "#101435"][i];
      for (let x = 0; x < 640; x++) {
        const a = Math.abs(x - 317) / 320;
        const y = Math.floor(
          Math.max(71 + i * 12, 140 + i * 19 - 98 * a) +
            Math.sin(x * 0.051 + i) * 3 +
            rnd() * 2,
        );
        if (y > 128) continue;
        dot(x, y, col, 1, 128 - y);
        if (rnd() < 0.16)
          pine(
            x,
            y + 2,
            3 + rnd() * (5 + i * 9) * a,
            col,
            i === 0 ? "#7845a1" : "#3e3080",
          );
      }
    }
    for (const [x, h] of [
      [4, 57],
      [19, 89],
      [38, 43],
      [58, 61],
      [89, 46],
      [130, 32],
      [513, 31],
      [553, 50],
      [585, 64],
      [605, 56],
      [626, 83],
      [639, 73],
    ])
      pine(x, 124, h, "#101435", "#3e2b6d");
  }
  return ctx.canvas;
}
const cache = new Map<string, HTMLCanvasElement>();
export function sprite(id: string, tick = 0) {
  const f = id === "stars" ? tick % 5 : patterns[id] ? tick % 4 : 0;
  const key = id + f;
  if (cache.has(key)) return cache.get(key)!;
  const rows = patterns[id];
  if (!rows) {
    const c = landscape(id, f);
    cache.set(key, c);
    return c;
  }
  const ctx = surface(24, 20);
  const w = Math.max(...rows.map((r) => r.length));
  const x = id === "ship" ? 3 : Math.floor((24 - w) / 2);
  const y = Math.floor((20 - rows.length) / 2);
  rows.forEach((row, j) =>
    [...row].forEach((px, i) => {
      if (!ink[px]) return;
      ctx.fillStyle = ink[px];
      if ((id === "fire" || id === "gem") && f === 2 && px === "y")
        ctx.fillStyle = ink.w;
      const shift =
        id === "fire" && j < 7
          ? (f % 3) - 1
          : id === "ghost" && j > 10
            ? f % 2
            : 0;
      ctx.fillRect(x + i + shift, y + j, 1, 1);
    }),
  );
  if (id === "ship") {
    ctx.fillStyle = ink.o;
    ctx.fillRect(2 - (f % 3), y + 6, 4 + (f % 3), 3);
    ctx.fillStyle = ink.y;
    ctx.fillRect(1 + (f % 2), y + 7, 4, 1);
  } else if (f === 1) {
    ctx.fillStyle = ink.w;
    ctx.fillRect(1, 3, 3, 1);
    ctx.fillRect(2, 2, 1, 3);
  }
  cache.set(key, ctx.canvas);
  return ctx.canvas;
}
