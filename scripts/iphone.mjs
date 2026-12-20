import { build } from "esbuild";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const settings = process.argv.includes("--profile")
  ? JSON.parse(
      readFileSync(
        join(process.env.LOCALAPPDATA, "Pixel Studio", "research.json"),
        "utf8",
      ),
    )
  : {};
const profile = settings.profile || "",
  category = settings.category || "cs.AI";
if (!/^[\w-]{0,32}$/.test(profile) || !/^[a-z]+\.[A-Za-z]+$/.test(category))
  throw Error("Invalid profile settings");
mkdirSync("release", { recursive: true });
await build({
  entryPoints: ["mobile/iphone.mjs"],
  outfile: "release/Pixel Studio.js",
  bundle: true,
  platform: "neutral",
  format: "esm",
  target: "es2022",
  define: {
    PROFILE_DEFAULT: JSON.stringify(profile),
    CATEGORY_DEFAULT: JSON.stringify(category),
  },
  banner: {
    js: "// Variables used by Scriptable.\n// icon-color: teal; icon-glyph: satellite;\n// Pixel Studio • Times Gate Research Desk",
  },
  plugins: [
    {
      name: "omit-desktop-bridge",
      setup(builder) {
        builder.onResolve({ filter: /^\.\/bridge$/ }, () => ({
          path: "bridge",
          namespace: "ios",
        }));
        builder.onLoad({ filter: /.*/, namespace: "ios" }, () => ({
          contents: "export function rpc() {throw Error('Desktop only')}",
        }));
      },
    },
  ],
});
