/**
 * End-to-end check of the built-in renderer inside real Electron (no Photoshop):
 * writes PNG presets to a temp folder, creates a layout, a Studio design and an order,
 * runs it through electron/builtinRunner.ts + the hidden render window, then re-reads every file.
 *
 *   npm run build && node scripts/build-e2e.mjs && npx electron dist-electron/e2e-builtin.js
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { app, nativeImage } from "electron";
import { WorkspaceStore } from "../electron/store";
import { runDesignOrder } from "../electron/builtinRunner";
import { stopRenderWorker } from "../electron/renderWorker";
import { emptyDesign, imageLayer, shapeLayer, vectorLayer } from "../shared/design";
import { vectorize } from "../shared/vectorize";
import { libraryPattern, libraryShape, PATTERNS, SHAPES } from "../shared/elements";
import { emptyProfile } from "../shared/defaults";
import { emptyOrder } from "../shared/orders";
import { readImageInfo, withPngDpi } from "../shared/imageMeta";

function presetPng(w: number, h: number, pad: number, dpi: number): Buffer {
  // BGRA bitmap: an opaque block with `pad` transparent pixels on every side.
  const buf = Buffer.alloc(w * h * 4);
  for (let y = pad; y < h - pad; y++)
    for (let x = pad; x < w - pad; x++) {
      const o = (y * w + x) * 4;
      buf[o] = 220;
      buf[o + 1] = 228;
      buf[o + 2] = 233;
      buf[o + 3] = 255;
    }
  const png = nativeImage.createFromBitmap(buf, { width: w, height: h }).toPNG();
  return Buffer.from(withPngDpi(new Uint8Array(png), dpi));
}

// The bundle sits in dist-electron/ (next to preload.js); remove it so it never ships in an installer.
try {
  fs.rmSync(__filename, { force: true });
  fs.rmSync(`${__filename}.map`, { force: true });
} catch {
  /* ignore */
}

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shuzee-e2e-"));
  app.setPath("userData", path.join(root, "userData"));
  const presets = path.join(root, "presets");
  const out = path.join(root, "out");
  fs.mkdirSync(presets, { recursive: true });
  fs.mkdirSync(out, { recursive: true });

  const sizes = [
    { id: "s", label: "S", front: [1800, 2400], sleeve: [800, 650] },
    { id: "xl", label: "XL", front: [2100, 2700], sleeve: [950, 760] },
  ];
  const presetAssignments = [];
  for (const s of sizes) {
    for (const [partId, [w, h]] of [["front", s.front], ["back", s.front], ["sleeve", s.sleeve]] as const) {
      const file = path.join(presets, `${partId}_${s.label}.png`);
      fs.writeFileSync(file, presetPng(w, h, partId === "sleeve" ? 20 : 0, partId === "sleeve" ? 300 : 200));
      presetAssignments.push({ sizeId: s.id, partId, filePath: file });
    }
  }
  const logo = path.join(presets, "logo.png");
  fs.writeFileSync(logo, presetPng(300, 300, 0, 72));

  const store = new WorkspaceStore(path.join(root, "userData"));
  const part = (id: string, i: number, required = true) => ({
    id, name: id, enabled: true, required, sortOrder: i, photoshopLayer: id, layerKind: "group" as const,
    offsetX: 0, offsetY: 0, scaleMode: "stretch" as const, clippingMask: true, visibleInOutput: true,
  });
  const profile = store.saveProfile({
    ...emptyProfile({ name: "E2E jersey", categoryId: "custom" }),
    parts: [part("front", 0), part("back", 1), part("sleeve", 2, false)],
    sizes: sizes.map((s, i) => ({ id: s.id, label: s.label, description: "", enabled: true, sortOrder: i, partDimensions: {} })),
    presetAssignments,
    attributes: [
      { id: "a1", key: "name", displayName: "Name", type: "text", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 0, options: [], mapping: { layerName: "name", layerKind: "text", partId: "back" } },
      { id: "a2", key: "number", displayName: "Number", type: "number", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 1, options: [], mapping: { layerName: "number", layerKind: "text", partId: "back" } },
    ],
  });
  const design = emptyDesign(profile, "E2E design");
  design.parts.front.background = "#1d3a8a";
  design.parts.front.layers.push(imageLayer(logo, { x: 0.6, y: 0.15, w: 0.2, h: 0.15 }), shapeLayer({ shape: "ellipse", sizing: "keep" }));
  // Library outlines and every pattern kind must render in the real export window without errors.
  for (const def of PATTERNS) design.parts.front.layers.push(libraryPattern(def));
  for (const def of SHAPES) design.parts.front.layers.push(libraryShape(def, 0.8));
  // Traced (vector) art, as "Convert to vector" makes it: a navy badge with a white hole for lettering.
  {
    const width = 120;
    const height = 120;
    const px = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        let c = [255, 255, 255, 255];
        if (x >= 15 && x < 105 && y >= 15 && y < 105) c = [29, 58, 138, 255];
        if (x >= 35 && x < 85 && y >= 70 && y < 90) c = [255, 255, 255, 255];
        px.set(c, (y * width + x) * 4);
      }
    const art = vectorize({ width, height, data: px }, { colors: 4, detail: "medium", background: "edges", cleanup: "normal" });
    if (art.groups.length !== 2) throw new Error(`vectorize: expected 2 colours, got ${art.groups.length}`);
    design.parts.front.layers.push(vectorLayer(art, { x: 0.1, y: 0.6, w: 0.3, h: 0.3 }));
  }
  design.parts.back.background = "#1d3a8a";
  store.saveDesign(design);

  const order = store.saveOrder({
    ...emptyOrder(profile),
    name: "E2E",
    designId: design.id,
    outputFolder: out,
    exportFormats: { savePsd: true, savePng: true, saveJpg: true, jpgQuality: 10 },
    items: [
      { id: "r1", sizeId: "s", quantity: 1, attributeValues: { a1: "CRUZ", a2: 7 } },
      { id: "r2", sizeId: "xl", quantity: 2, attributeValues: { a1: "MACAPAGAL-ARROYO", a2: 23 } },
    ],
  });

  const started = Date.now();
  const job = await runDesignOrder(store, order, design);
  const lines = [`status=${job.status} engine=${job.engine} items=${job.items.length} in ${Date.now() - started} ms`];
  // Expected: row of front + back + sleeve with 5 px gaps; height = tallest; DPI = highest preset DPI (300).
  const expect = { s: [1800 + 5 + 1800 + 5 + 800, 2400], xl: [2100 + 5 + 2100 + 5 + 950, 2700] };
  let ok = job.status === "completed";
  for (const item of job.items) {
    if (item.error) {
      ok = false;
      lines.push(`ERROR ${item.error.message}`);
    }
    for (const file of item.outputPaths) {
      const info = readImageInfo(new Uint8Array(fs.readFileSync(file)));
      const want = file.includes("_XL_") ? expect.xl : expect.s;
      const match = info.width === want[0] && info.height === want[1] && info.dpi === 300;
      if (!match) ok = false;
      lines.push(`${match ? "OK " : "BAD"} ${path.basename(file)} ${info.width}x${info.height} @${info.dpi} (want ${want[0]}x${want[1]} @300)`);
    }
  }
  lines.push(ok ? "E2E PASS" : "E2E FAIL");
  console.log(lines.join("\n"));
  stopRenderWorker();
  fs.rmSync(root, { recursive: true, force: true });
  app.exit(ok ? 0 : 1);
}

app.whenReady().then(() => main().catch((e) => {
  console.error("E2E ERROR", e);
  app.exit(2);
}));
