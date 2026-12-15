// Bundles scripts/e2e-builtin.ts next to the app's main.js so it finds preload.js and ../dist/render.html.
import { build } from "esbuild";
await build({
  entryPoints: ["scripts/e2e-builtin.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: "dist-electron/e2e-builtin.js",
  external: ["electron"],
  logLevel: "warning",
});
