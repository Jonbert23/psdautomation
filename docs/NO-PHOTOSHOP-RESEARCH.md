# Research: designing and producing without Photoshop

Date: 2026-12-10 · Status: research only, nothing built yet

**Goal:** let SHUZEE create designs inside the app and run the whole layout automation without Adobe Photoshop. Exact sizing in the layout automation is the top requirement.

---

## 1. What Photoshop does for the app today

Source: `photoshop/engine.jsx`, run by `electron/runner.ts`. For every garment copy in an order:

1. Open the order's design PSD. Type the names and numbers into its text layers (field mapping `layerName`). Checkbox fields show or hide layers.
2. Merge each part's layer group (front, back, sleeves…) into one image.
3. For each enabled part, open the size's PNG preset and measure its **visible-pixel bounds**. Then:
   - stretch the part artwork **non-uniformly** to exactly those bounds (`scaleX`/`scaleY`, centred);
   - clip it to the preset's shape (clipping mask) when `clippingMask` is on.
4. Lay the parts out. They go side by side with a 5 px gap, or at their saved `offsetX`/`offsetY` when a layout has been captured.
   - **Canvas size** = the union of all part boxes (rounded up).
   - **DPI** = the highest DPI among the PNG presets.
   - **Colour mode** = RGB, transparent background.
5. Save as PSD (layers kept, colour profile embedded), PNG (Save for Web, 24-bit, transparent) and/or JPG (quality 10, profile embedded). Same-name files are overwritten.

Things the engine currently ignores: `scaleMode`, `exportSettings.conflictPolicy`, `organizeBy`. Image fields throw "not applied in this engine yet".

**Conclusion:** none of this needs Photoshop itself. It is raster compositing plus text rendering. Both can be reproduced exactly in code. The hard parts are:
- text that renders the same every time;
- opening the PSDs users already have;
- matching Photoshop's pixel and bounds behaviour exactly.

---

## 2. Platforms compared

| Option | What it is | Offline | Cost | Exact sizing | Verdict |
|---|---|---|---|---|---|
| **A. Build our own** (editor + renderer) | In-app editor on Konva or Fabric.js, plus a renderer in the Electron main process (Skia via `skia-canvas` or `@napi-rs/canvas`, and libvips via `sharp`) | ✅ | Free (open-source libraries) | ✅ Full control, whole pixels | **Best long-term** |
| **B. IMG.LY CE.SDK** | Commercial Canva-like editor plus headless renderer. Supports Electron and Node server rendering, CMYK and PDF/X | ✅ | Price on request | ✅ | Fastest polished editor if there is budget |
| **C. Polotno SDK** | Commercial Canva-like editor (React and Konva). `polotno-node` renders PNG/JPG/PDF without a browser | ✅ | Price on request; licence is per website domain, so desktop terms need checking | ✅ | Cheaper alternative to B |
| **D. Photopea** (embedded) | Browser Photoshop clone in an iframe. It runs Photoshop CC 2015-style scripts, so `engine.jsx` could likely be ported with small changes | ❌ Online only | API free; licence for commercial embedding unclear | ✅ | Quickest stopgap, risky as a foundation |
| **E. Affinity 3.3** (free, owned by Canva) | Desktop app; JavaScript "Scripting Studio" added in Sept 2026 | ✅ | Free, needs a Canva account | ✅ | Same external-app dependency as Photoshop; scripting is brand new and its API docs are unclear |
| **F. GIMP 3** | Free, can run without its window, Python and Script-Fu batch scripting | ✅ | Free | ✅ | PSD import doesn't keep text editable, so it's a poor fit |
| **G. Adobe Photoshop API** (Firefly Services, cloud) | Photoshop on Adobe's servers: edit text layers, replace smart objects | ❌ | Charged per operation | ✅ | Still Adobe, still paid, uploads customer files |
| **H. Penpot** | Open-source vector design tool, self-hosted server, exports through headless Chromium | needs server | Free | ⚠️ | Ruled out: vector/web focus, no PSD workflow, heavy to run |

Notes:
- **Canva** itself has no offline rendering or desktop SDK we could embed; its Connect API sends users to Canva's cloud editor. Canva is only a reference for how the editor should *feel*.
- **Browser canvas limits:** Chromium recently raised the cap from about 268M px (16,384²) to about 537M px (about 23,170²), and per-side width is capped at 32,767 px. Big print files should therefore be rendered in Node, not in a browser canvas. This is why the renderer is separate from the editor in Option A.

---

## 3. Recommendation

**Option A: build "SHUZEE Studio" (our own editor and renderer), optionally with Option D (Photopea) as a short-term bridge.**

Why A:
- Works fully offline with no third-party app.
- No per-seat or per-render licence costs.
- We control every pixel, which matters most for exact sizing.
- Fits the existing Electron + React stack.

If budget allows, B or C can replace the *editor UI* part of A to save time. The renderer rules below still apply.

### 3.1 Architecture

```
            ┌──────────────── one design format (JSON) ────────────────┐
            │ artboards per part · layers: image, text, shape, group    │
            │ text bound to order fields: {name}, {number}, …          │
            └──────────────────────────────────────────────────────────┘
                     │                                   │
      Studio editor (renderer process)        Production renderer (main process / worker)
      Konva/Fabric, Canva-like UX             Skia + libvips, exact whole pixels
      fast on-screen preview                  ── source of truth for output
                     │                                   │
                     └──── "accurate preview" button ────┘  (uses the production renderer)
```

**Production renderer: the single source of truth.**
- The same code makes the final files and the accurate preview, so what you check is what prints.
- Runs in a worker thread so the UI never freezes. It can report real progress per garment and support **cancel**, two features the Photoshop path cannot offer.
- Not limited by the browser's canvas size. Very large sheets can be rendered in tiles.

**Studio editor: Canva-like UX.**
- Drag, resize, rotate, snapping, smart guides, layers panel, undo/redo, keyboard nudging.
- Text tools: fonts, size, tracking, stroke, shadow, colour. **Auto-fit text to box**, so long surnames shrink instead of crossing seams.
- **Part outlines from the real PNG presets** drawn on each artboard, with a **size switcher (S…3XL)** to check every size while designing.
- Field placeholders (`{name}`, `{number}`) with a sample row preview.

**Import and export.**
- **PSD import** with `ag-psd`: image layers become image layers and text layers become editable text. Its known limits are partial paragraph/character style support, no 16-bit files, and some layer effects missing.
- **PSD export** with `ag-psd` (layered, opens in Photoshop), plus PNG and JPG with DPI metadata and an sRGB ICC profile.

### 3.2 How exact sizing is guaranteed

1. **Units:** everything is stored in whole pixels at the preset's own DPI, never in screen units. Display zoom never changes stored values.
2. **Same maths as Photoshop:**
   - Visible-pixel bounds = the box of pixels with alpha > 0, which matches Photoshop's `layer.bounds`.
   - Stretch = `presetBounds / artworkBounds` on each axis, centred.
   - Clipping = preset alpha.
   - Canvas = the union of part boxes (rounded up). DPI = the highest preset DPI.
3. **Metadata:** DPI is written into PNG (`pHYs` chunk), JPG (JFIF density) and PSD (resolution info).
4. **Resizing:** high-quality filter (Lanczos3 or bicubic). Pixel *sizes* always match exactly; anti-aliased edges can differ very slightly from Photoshop's "Bicubic Automatic".
5. **Parity test suite (required before switching):** run the same orders through Photoshop and through the new renderer.
   - **Must match exactly:** canvas width × height, DPI, and every part's box position and size.
   - **Must stay within a set tolerance:** pixel difference (e.g. mean error < 1 %, no shifted parts).
6. **Colour:** RGB with an embedded sRGB profile, which is what sublimation printers expect (they convert to CMYK themselves). CMYK output is not needed.
7. **Fonts:** fonts are registered the same way in the editor and the renderer. Missing fonts **block the run** with a clear message instead of silently swapping to another font.

### 3.3 Phases

| Phase | Deliverable | Photoshop still needed? |
|---|---|---|
| 0 | Parity harness: collect real Photoshop outputs as reference files, build automatic size and pixel comparison | Yes |
| 1 | Built-in renderer reading today's inputs (PNG presets + imported PSD), with a "Rendering engine: Photoshop / Built-in" setting | Optional |
| 2 | Studio editor (Canva-like) using the shared design format | No |
| 3 | PSD import/export, field binding, auto-fit text, image fields | No |
| 4 | Pass parity tests on real orders, then make Built-in the default; keep Photoshop as a fallback | No |

**Optional bridge:** embed Photopea and port `engine.jsx` to remove the Photoshop requirement quickly while phases 1–4 are built. Trade-offs: needs internet, licence for commercial embedding unclear, and Photopea warns its API is early and may have bugs.

### 3.4 Risks

| Risk | Mitigation |
|---|---|
| Text renders slightly differently from Photoshop | Production renderer is the only source of truth; accurate preview uses it; parity tests on real names |
| Old PSDs use features the importer can't read (effects, smart objects, blend modes) | Report unsupported layers clearly at import; flatten them to images when safe |
| Very large outputs use a lot of memory | Render in Node with libvips streaming or tiles; one worker per garment |
| The editor takes the longest to build | Build the renderer first (immediate value); consider Polotno or IMG.LY for the editor UI |

---

## 4. Open questions for the team

1. **Build or buy:** our own editor (A), or is there budget for a commercial editor SDK (B or C)?
2. **Existing designs:** must old PSDs import and stay editable? Which Photoshop features do they use (stroke or shadow effects, blend modes, smart objects, adjustment layers)?
3. **Reference sample:** one design PSD, its PNG presets for two sizes, and the matching Photoshop output. This becomes the first parity test.
4. **Output specs:** largest print size and DPI produced, and the fonts used.
5. **Photopea bridge:** wanted, given it needs internet?

---

## 5. Sources

- Polotno: [pricing](https://polotno.com/pricing) · [polotno-node](https://npmjs.com/package/polotno-node) · [licence](https://polotno.com/license) · [HD exports](https://polotno.com/docs/hd-exports)
- IMG.LY: [CE.SDK](https://img.ly/creative-sdk) · [headless design engine](https://img.ly/use-cases/headless-design-engine/) · [pricing](https://img.ly/pricing.md)
- Canvas libraries: [Konva: choosing a canvas library](https://konvajs.org/docs/guides/best-canvas-library.html) · [Fabric vs Konva vs PixiJS](https://www.pkgpulse.com/guides/fabricjs-vs-konva-vs-pixijs-canvas-2d-graphics-2026)
- Image libraries: [ag-psd](https://github.com/Agamnentzar/ag-psd) · [skia-canvas](https://npmjs.com/package/skia-canvas) · [sharp output options](https://sharp.pixelplumbing.com/api-output) · [sharp compositing](https://sharp.pixelplumbing.com/api-composite/)
- Browser canvas limits: [Chromium canvas area change](https://bugzilla.mozilla.org/show_bug.cgi?id=1926476) · [Chromium limits.h](https://chromium.googlesource.com/chromium/src/+/HEAD/media/base/limits.h)
- Photopea: [API](https://www.photopea.com/api/) · [live messaging](https://photopea.com/api/live)
- Affinity: [Affinity 3.3 (CG Channel)](https://www.cgchannel.com/2026/09/canva-releases-affinity-3-3/) · [Affinity automation](https://www.affinity.studio/blog/affinity-automation-scripting-claude)
- GIMP: [batch tutorial](https://gimp.org/tutorials/Basic_Batch) · [Batcher for GIMP 3](https://github.com/kamilburda/batcher)
- Adobe: [Photoshop API](https://developer.adobe.com/photoshop/api) · [supported features](https://developer.adobe.com/firefly-services/docs/photoshop/features)
- Penpot: [exporter](https://help.penpot.app/technical-guide/developer/architecture/exporter)
- Sublimation print specs: [Custom Ink](https://www.customink.com/blog/what-is-sublimation-printing-for-activewear/) · [Printful guide](https://www.printful.com/uk/graphics-and-embroidery-guide)

---

## Implementation status (December 2026)

Studio is an **additional** engine. Orders with a PSD design still go through `electron/runner.ts` and Photoshop unchanged; only orders that pick a Studio design use the built-in renderer (`jobs:runOrder` in `electron/main.ts` routes on `order.designId`).

| Piece | Where |
| --- | --- |
| Design model, tokens, sizing rules, validation | `shared/design.ts` |
| Renderer (same code in editor, dev preview and export) | `shared/render.ts` |
| Exact sizing: PNG/JPG DPI writing, header read-back, size check, preset bounds | `shared/imageMeta.ts` |
| Snapping and rotation helpers | `shared/snap.ts` |
| Preset measuring (size, visible bounds, DPI) | `electron/designAssets.ts` |
| Hidden render window + bridge | `render.html`, `src/renderWorker.ts`, `src/studio/renderFiles.ts`, `electron/renderWorker.ts` |
| Built-in runner (progress, cancel, per-file size check, log) | `electron/builtinRunner.ts` |
| Designs module and Studio editor | `src/pages/Designs.tsx`, `src/pages/Studio.tsx` |
| Order choice of design / progress / cancel | `src/pages/OrderEditor.tsx` |

Parity with the Photoshop engine: same row/offset placement, artwork fills each preset's visible bounds and is clipped when the part has clipping on, canvas = union of preset sizes, DPI = highest preset DPI (72 when a PNG has none), JPG flattened on white, PSD layers `<layer>_ref` + clipped `<layer>_customized`.

Verification: `npm test` (unit tests incl. sizing, DPI, inverse geometry, snapping) and `npm run test:e2e` (real Electron: writes presets with mixed DPI and padding, runs an order, re-reads every PSD/PNG/JPG and checks pixel size and DPI).

Not done yet: PSD import; parity test against real Photoshop output on Windows (needs a machine with Photoshop); multi-select and grouping; curved text; gradients.
