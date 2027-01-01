// Generate › From a photo, the app's half of the AI redraw: the text-and-logo mask (size, pure 0/255, padding), the
// colour words for the prompt, the request shape, the colour snap (shading taken out, the photo's colours kept)
// and the Pen fit (straight edges as lines between corners, round edges as a few smooth curves).
import { describe, expect, it } from "vitest";
import { colourWords, COLOUR_WORDS, MASK_PAD, maskRgba, strokeMask } from "../shared/photoMask";
import { cleanAnalysis, cleanRequest, photoRequest } from "../shared/generator";
import { innerMask, labToRgb, rgbHex, snapColours } from "../shared/photoSnap";
import { findContours, fitLabels, fitMask, fitToSvg, resample } from "../shared/penFit";
import { rgbToLab } from "../shared/flatten";

const geo = (width: number, height: number) => ({ width, height, dx: 0, dy: 0, dw: width, dh: height });

describe("text-and-logo mask", () => {
  it("is the size of the picture sent, all 0 without strokes, and only 0/255 as pixels", () => {
    const m = strokeMask([], { x: 0, y: 0, w: 100, h: 200 }, geo(512, 1024));
    expect(m.length).toBe(512 * 1024);
    expect(m.every((v) => v === 0)).toBe(true);
    const rgba = maskRgba(strokeMask([{ points: [[50, 100]], size: 10 }], { x: 0, y: 0, w: 100, h: 200 }, geo(512, 1024)));
    expect(rgba.length).toBe(512 * 1024 * 4);
    const values = new Set<number>();
    let bad = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      values.add(rgba[i]);
      if (rgba[i + 3] !== 255 || rgba[i + 1] !== rgba[i] || rgba[i + 2] !== rgba[i]) bad++;
    }
    expect(bad).toBe(0);
    expect([...values].sort((a, b) => a - b)).toEqual([0, 255]);
  });

  it("maps strokes from photo pixels into the sent picture and grows them by 3.5 % of its longer side", () => {
    // Crop 200×400 at (100, 50) of the photo, sent at 2× (400×800), no padding.
    const crop = { x: 100, y: 50, w: 200, h: 400 };
    const g = geo(400, 800);
    const m = strokeMask([{ points: [[200, 250]], size: 20 }], crop, g);
    // The dot lands at (200, 400) in the sent picture, radius 20·2/2 + 0.035·800 = 48.
    const r = 20 + MASK_PAD * 800;
    const at = (x: number, y: number) => m[y * 400 + x];
    expect(at(200, 400)).toBe(1);
    expect(at(200 + Math.floor(r) - 2, 400)).toBe(1);
    expect(at(200 + Math.ceil(r) + 2, 400)).toBe(0);
    expect(at(200, 400 - Math.floor(r) + 2)).toBe(1);
    expect(at(200, 400 - Math.ceil(r) - 2)).toBe(0);
    // Without padding only the brush itself.
    const tight = strokeMask([{ points: [[200, 250]], size: 20 }], crop, g, 0);
    expect(tight[400 * 400 + 200 + 25]).toBe(0);
    expect(tight[400 * 400 + 200 + 18]).toBe(1);
  });

  it("follows a stroke's whole line and respects a thin crop's white padding", () => {
    const crop = { x: 0, y: 0, w: 100, h: 1000 };
    // A thin crop drawn at 51×512 in the middle of a 512×512 picture.
    const g = { width: 512, height: 512, dx: 230, dy: 0, dw: 51, dh: 512 };
    const m = strokeMask([{ points: [[10, 100], [90, 900]], size: 4 }], crop, g, 0.01);
    const k = 51 / 100;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const x = Math.floor(230 + (10 + 80 * t) * k);
      const y = Math.floor((100 + 800 * t) * 0.512);
      expect(m[y * 512 + x]).toBe(1);
    }
    expect(m[256 * 512 + 10]).toBe(0);
  });
});

describe("colour words", () => {
  it("names the main colours, most used first, 2 to 4 of them", () => {
    expect(colourWords([{ hex: "#47a9b9", share: 0.72 }, { hex: "#eeefea", share: 0.28 }])).toBe("teal and white");
    expect(colourWords([{ hex: "#14245a", share: 0.5 }, { hex: "#ffffff", share: 0.3 }, { hex: "#cc9933", share: 0.2 }])).toBe("navy, white and gold");
    // Same name once; at most four; specks left out once there are two names.
    expect(colourWords([{ hex: "#ffffff", share: 0.4 }, { hex: "#fafafa", share: 0.3 }, { hex: "#14245a", share: 0.29 }, { hex: "#ff0000", share: 0.01 }])).toBe("white and navy");
    const many = ["#ff0000", "#00aa00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff"].map((hex, i) => ({ hex, share: 0.2 - i * 0.01 }));
    expect(colourWords(many).split(/, | and /)).toHaveLength(4);
    expect(colourWords([{ hex: "#ffffff", share: 1 }])).toBe("white");
    expect(colourWords([])).toBe("");
    for (const c of [colourWords(many), colourWords([{ hex: "#123456", share: 1 }, { hex: "#abcdef", share: 0.5 }])]) expect(COLOUR_WORDS.test(c)).toBe(true);
  });
});

describe("From a photo request", () => {
  const img = "data:image/png;base64,iVBORw0KGgo=";
  it("sends the crop and its proportions with ai: true, and survives the request check", () => {
    const req = photoRequest({ garment: "Polo shirt", imageDataUrl: img, width: 800, height: 1200 });
    expect(req).toEqual({ mode: "extract", ai: true, prompt: "", garment: "Polo shirt", n: 1, imageDataUrl: img, aspect: 1.5 });
    expect(cleanRequest(req)).toEqual(req);
    expect(cleanRequest(req).parts).toBeUndefined();
  });
  it("needs a crop, keeps the size limit, and keeps the proportions within 1:3 to 3:1", () => {
    expect(() => cleanRequest(photoRequest({ garment: "x", imageDataUrl: "" }))).toThrow(/Crop/);
    expect(() => cleanRequest(photoRequest({ garment: "x", imageDataUrl: `data:image/png;base64,${"A".repeat(2_600_000)}` }))).toThrow(/too big/);
    expect(cleanRequest(photoRequest({ garment: "x", imageDataUrl: img, width: 100, height: 900 })).aspect).toBe(3);
  });
});

describe("Shop style request", () => {
  const img = "data:image/png;base64,iVBORw0KGgo=";
  it("sends the shop's pictures with the style, and refuses a style with none", () => {
    const req = cleanRequest({ mode: "style", prompt: "lightning", garment: "jersey", n: 1, styleId: "local_abc123", styleImages: [img, img] });
    expect(req.styleImages).toEqual([img, img]);
    expect(() => cleanRequest({ mode: "style", prompt: "lightning", garment: "jersey", n: 1, styleId: "local_abc123" })).toThrow(/Make the style again/);
  });
});

/** RGBA from a function giving [r, g, b] per pixel. */
function picture(w: number, h: number, f: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = f(x, y);
      const i = (y * w + x) * 4;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
  return out;
}

describe("colour snap", () => {
  it("finds a shaded two-colour print's two colours, and its shapes", () => {
    const w = 240;
    const h = 320;
    const navy: [number, number, number] = [30, 58, 138];
    const white: [number, number, number] = [240, 240, 236];
    // Diagonal band of white on navy, under a strong fold shadow (25 % darker at the left) and a little noise.
    let seed = 7;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 10;
    const inBand = (x: number, y: number) => y > 120 + x * 0.4 && y < 180 + x * 0.4;
    const shade = (x: number, y: number) => 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(x / 40)) * (0.85 + 0.15 * Math.cos(y / 60));
    const photo = picture(w, h, (x, y) => (inBand(x, y) ? white : navy).map((v) => v * shade(x, y) + noise()) as [number, number, number]);
    const r = snapColours({ w, h, photo, shapes: photo, seed: 3 });
    expect(r.palette).toHaveLength(2);
    expect(r.w).toBe(w * 2);
    expect(r.h).toBe(h * 2);
    // Each found colour is near one of the printed ones (shading taken out: the lit colour, not the shadow).
    const de = (a: [number, number, number], b: [number, number, number]) => {
      const [x, y] = [rgbToLab(...a), rgbToLab(...b)];
      return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    };
    const near = r.rgb.map((c) => Math.min(de(c, navy), de(c, white)));
    expect(Math.max(...near)).toBeLessThan(14);
    // The band is white and the rest navy, at 2×, almost everywhere.
    const whiteIdx = de(r.rgb[0], white) < de(r.rgb[1], white) ? 0 : 1;
    let wrong = 0;
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if ((r.labels[y * r.w + x] === whiteIdx) !== inBand(x / 2, y / 2)) wrong++;
    expect(wrong / (r.w * r.h)).toBeLessThan(0.01);
  });

  it("fills a logo left inside the erased area from the colours around it", () => {
    const w = 200;
    const h = 200;
    const teal: [number, number, number] = [71, 169, 185];
    const white: [number, number, number] = [238, 239, 234];
    const inLogo = (x: number, y: number) => Math.hypot(x - 100, y - 100) < 18;
    const photo = picture(w, h, (x) => (x < 140 ? teal : white));
    const shapes = picture(w, h, (x, y) => (inLogo(x, y) ? white : x < 140 ? teal : white));
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = Math.hypot(x - 100, y - 100) < 24 ? 1 : 0;
    const r = snapColours({ w, h, photo, shapes, mask, maskPad: 4 });
    const tealIdx = r.rgb.findIndex((c) => c[0] < 150);
    expect(r.labels[200 * r.w + 200]).toBe(tealIdx);
  });

  it("knows the pixels well inside their shapes", () => {
    const L = new Uint8Array(10 * 10);
    for (let p = 0; p < 100; p++) L[p] = p % 10 < 5 ? 0 : 1;
    const inner = innerMask(L, 10, 10);
    expect(inner[5 * 10 + 1]).toBe(1);
    expect(inner[5 * 10 + 3]).toBe(0);
    expect(inner[5 * 10 + 7]).toBe(1);
    expect(rgbHex(labToRgb(...rgbToLab(30, 58, 138)) as [number, number, number])).toBe("#1e3a8a");
  });
});

describe("Pen fit", () => {
  const W = 200;
  const H = 200;
  const mask = (f: (x: number, y: number) => boolean) => {
    const m = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = f(x + 0.5, y + 0.5) ? 1 : 0;
    return m;
  };
  it("fits a triangle as three corner points joined by straight lines", () => {
    const [a, b, c] = [
      [40, 40],
      [170, 70],
      [70, 170],
    ];
    const side = (p: number[], q: number[], x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const regions = fitMask(mask((x, y) => side(a, b, x, y) >= 0 && side(b, c, x, y) >= 0 && side(c, a, x, y) >= 0), W, H, { tol: 1.5, turn: 30 });
    expect(regions).toHaveLength(1);
    const pts = regions[0].bez;
    expect(pts).toHaveLength(3);
    expect(pts.every((p) => p.length === 2)).toBe(true);
    // Each fitted corner is within 2.5 px of a real one (the region is grown 1 px).
    for (const corner of [a, b, c]) expect(Math.min(...pts.map((p) => Math.hypot(p[0] - corner[0], p[1] - corner[1])))).toBeLessThan(2.5);
  });

  it("fits a circle with a few smooth points and no corners", () => {
    const regions = fitMask(mask((x, y) => Math.hypot(x - 100, y - 100) < 60), W, H, { tol: 1.5, turn: 30 });
    expect(regions).toHaveLength(1);
    const pts = regions[0].bez;
    expect(pts.length).toBeGreaterThanOrEqual(2);
    expect(pts.length).toBeLessThanOrEqual(6);
    expect(pts.every((p) => p.length === 6)).toBe(true);
    for (const p of pts) expect(Math.abs(Math.hypot(p[0] - 100, p[1] - 100) - 60.5)).toBeLessThan(2);
  });

  it("keeps a hole as an even-odd cut and writes one path per colour over a base rectangle", () => {
    const ring = (x: number, y: number) => Math.hypot(x - 100, y - 100) < 70 && Math.hypot(x - 100, y - 100) > 35;
    const labels = mask(ring);
    const fit = fitLabels(labels, W, H, [
      [20, 40, 120],
      [240, 240, 240],
    ]);
    expect(fit.regions[1]).toHaveLength(2);
    expect(fit.regions[1].filter((r) => r.hole)).toHaveLength(1);
    const { svg, shapes } = fitToSvg(fit, ["#142878", "#f0f0f0"]);
    expect(shapes).toBe(fit.regions[0].length + 2);
    expect(svg).toMatch(/^<svg[^>]*viewBox="0 0 200 200"/);
    expect(svg).toContain('<rect width="200" height="200" fill="#142878"/>');
    expect(svg.match(/<path /g)).toHaveLength(1);
    expect(svg).toContain('fill-rule="evenodd" fill="#f0f0f0"');
  });

  it("measures outlines as closed loops and resamples them evenly", () => {
    const f = new Float32Array(10 * 10);
    for (let y = 3; y < 7; y++) for (let x = 3; x < 7; x++) f[y * 10 + x] = 1;
    const cs = findContours(f, 10, 10, 0.5);
    expect(cs).toHaveLength(1);
    expect(cs[0][0]).toEqual(cs[0][cs[0].length - 1]);
    const r = resample(cs[0].map(([y, x]) => [x, y] as [number, number]), 1);
    expect(r.length).toBeGreaterThanOrEqual(8);
  });
});

describe("dropInvented", () => {
  it("replaces a small shape the redraw invented with what the photo shows, and keeps shapes the photo has", async () => {
    const { dropInvented } = await import("../shared/photoSnap");
    const w = 100, h = 100;
    const photo = new Uint8Array(w * h);
    const L = new Uint8Array(w * h);
    for (let y = 40; y < 60; y++) for (let x = 10; x < 30; x++) (photo[y * w + x] = 1), (L[y * w + x] = 1); // real shape
    for (let y = 70; y < 74; y++) for (let x = 60; x < 75; x++) L[y * w + x] = 1; // invented tag
    expect(dropInvented(L, photo, w, h, 2)).toBe(1);
    expect(L[71 * w + 65]).toBe(0);
    expect(L[50 * w + 20]).toBe(1);
  });
});

describe("maskGrayPng", () => {
  it("writes a real 8-bit grayscale PNG that decodes back to the mask", async () => {
    const { maskGrayPng } = await import("../shared/photoMask");
    const { inflateSync } = await import("node:zlib");
    const w = 7, h = 5;
    const mask = new Uint8Array(w * h);
    mask[0] = 1; mask[w * 2 + 3] = 1; mask[w * h - 1] = 1;
    const png = await maskGrayPng(mask, w, h);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const v = new DataView(png.buffer, png.byteOffset);
    expect(String.fromCharCode(...png.subarray(12, 16))).toBe("IHDR");
    expect(v.getUint32(16)).toBe(w);
    expect(v.getUint32(20)).toBe(h);
    expect(png[24]).toBe(8); // bit depth
    expect(png[25]).toBe(0); // colour type: grayscale
    const idatLen = v.getUint32(33);
    expect(String.fromCharCode(...png.subarray(37, 41))).toBe("IDAT");
    const raw = inflateSync(png.subarray(41, 41 + idatLen));
    const px: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.push(raw[y * (w + 1) + 1 + x]);
    expect(px).toEqual([...mask].map((m) => (m ? 255 : 0)));
  });
});

describe("flat AI redraw with Sol's analysis", () => {
  // A flat 160 × 240 artwork: navy field, a gold diagonal band, and small burgundy spots (with a little noise, as the
  // image model gives).
  const W = 160;
  const H = 240;
  const noise = (x: number, y: number) => ((x * 7 + y * 13) % 5) - 2;
  const art = picture(W, H, (x, y) => {
    const n = noise(x, y);
    if ((x - 30) ** 2 + (y - 40) ** 2 < 16 || (x - 120) ** 2 + (y - 200) ** 2 < 16) return [128 + n, 13, 44];
    if (Math.abs(x - y * 0.6 - 20) < 14) return [237 + n, 184 + n, 59];
    return [6, 29 + n, 70 + n];
  });

  it("uses the named colours, refines them to the picture's own, and keeps small spots", () => {
    const snap = snapColours({ w: W, h: H, photo: art, shapes: art, flat: true, palette: ["#0a2050", "#f0b030", "#900020"] });
    expect(snap.palette).toHaveLength(3);
    const [navy, gold, burgundy] = snap.palette.map((hx) => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16)));
    expect(Math.abs(navy[2] - 70)).toBeLessThan(6);
    expect(Math.abs(gold[0] - 237)).toBeLessThan(6);
    expect(Math.abs(burgundy[0] - 128)).toBeLessThan(8);
    // The 4-px spots survive (they're real details, not specks).
    expect(snap.shares[2]).toBeGreaterThan(0.002);
  });

  it("drops a named colour the picture doesn't have, and never drops a thin named colour", () => {
    const snap = snapColours({ w: W, h: H, photo: art, shapes: art, flat: true, palette: ["#0a2050", "#f0b030", "#900020", "#00ff00"] });
    expect(snap.palette).toHaveLength(3);
    expect(snap.palette.some((hx) => hx.startsWith("#0") && hx.slice(3, 5) === "ff")).toBe(false);
  });

  it("keeps a faint tone-on-tone pattern as its own colour, without rims around the lettering", () => {
    // Charcoal rings on black, with white lettering softened at its edge as the image model draws it.
    const tonal = picture(W, H, (x, y) => {
      const n = noise(x, y) / 2;
      const d = Math.min(Math.abs(x - 80) - 30, 0) === 0 ? 99 : Math.abs(y - 60) - 8;
      if (d < 0) return [243, 235, 219];
      if (d < 2) return [30, 29, 28];
      const ring = Math.hypot((x % 40) - 20, (y % 40) - 20);
      return ring > 9 && ring < 15 ? [28 + n, 28 + n, 28 + n] : [11 + n, 11 + n, 11 + n];
    });
    const snap = snapColours({ w: W, h: H, photo: tonal, shapes: tonal, flat: true, palette: ["#0c0c0c", "#f3ebdb"] });
    expect(snap.palette).toHaveLength(3);
    const tone = snap.palette.findIndex((hx) => { const v = parseInt(hx.slice(1, 3), 16); return v > 20 && v < 40; });
    expect(tone).toBeGreaterThanOrEqual(0);
    expect(snap.shares[tone]).toBeGreaterThan(0.12);
  });

  it("leaves a plain ground and a soft gradient as one colour", () => {
    for (const shade of [() => 12, (y: number) => 12 + y / 12]) {
      const plain = picture(W, H, (x, y) => (Math.abs(x - 80) < 20 ? [146, 8, 35] : Array(3).fill(shade(y) + noise(x, y)) as [number, number, number]));
      expect(snapColours({ w: W, h: H, photo: plain, shapes: plain, flat: true, palette: ["#101010", "#920823"] }).palette).toHaveLength(2);
    }
  });

  it("keeps a thin small letter (an I) as a full bar", () => {
    const letter = picture(W, H, (x, y) => (x >= 78 && x < 83 && y >= 100 && y < 116 ? [12, 12, 12] : [146, 8, 35]));
    const snap = snapColours({ w: W, h: H, photo: letter, shapes: letter, flat: true, palette: ["#920823", "#0c0c0c"] });
    const fit = fitLabels(snap.labels, snap.w, snap.h, snap.rgb, { median: 3, tol: 1.5, turn: 30, minArea: 40 });
    const bar = fit.regions.flat().filter((r) => r.area < 1000);
    expect(bar.length).toBeGreaterThan(0);
    for (const r of bar) {
      // The drawn outline (curves sampled) covers what was measured: it used to collapse to a sliver.
      const pts = r.bez.flatMap((q, i) => {
        const e = r.bez[(i + 1) % r.bez.length];
        const [c1x, c1y, c2x, c2y] = q.length === 6 ? q.slice(2) : [q[0], q[1], e[0], e[1]];
        return Array.from({ length: 20 }, (_, k) => {
          const t = k / 20;
          const m = 1 - t;
          const at = (a: number, b: number, c: number, d: number) => m ** 3 * a + 3 * m * m * t * b + 3 * m * t * t * c + t ** 3 * d;
          return [at(q[0], c1x, c2x, e[0]), at(q[1], c1y, c2y, e[1])];
        });
      });
      const area = Math.abs(pts.reduce((a, q, i) => a + q[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * q[1], 0) / 2);
      expect(area).toBeGreaterThan(r.area * 0.85);
    }
  });

  it("fits geometric artwork with straight lines", () => {
    const snap = snapColours({ w: W, h: H, photo: art, shapes: art, flat: true, palette: ["#0a2050", "#f0b030", "#900020"] });
    const curvy = fitToSvg(fitLabels(snap.labels, snap.w, snap.h, snap.rgb, { median: 3, tol: 1.5, turn: 30, minArea: 120 }), snap.palette);
    const straight = fitToSvg(fitLabels(snap.labels, snap.w, snap.h, snap.rgb, { median: 3, tol: 1.5, turn: 30, minArea: 120, straight: true }), snap.palette);
    const curves = (svg: string) => (svg.match(/C/g) ?? []).length;
    expect(curves(straight.svg)).toBeLessThanOrEqual(curves(curvy.svg));
    expect(straight.points).toBeLessThanOrEqual(curvy.points);
  });

  it("checks Sol's analysis again on this computer", () => {
    expect(cleanAnalysis({ colours: [{ name: "Navy<b>", hex: "#061D46" }, { name: "x", hex: "blue" }], style: "weird", remove: ["badge", 4], notes: "a" })).toEqual({
      colours: [{ name: "Navyb", hex: "#061d46" }],
      style: "mixed",
      remove: ["badge"],
      notes: "a",
    });
    expect(cleanAnalysis({ colours: [] })).toBeUndefined();
    expect(cleanAnalysis("nope")).toBeUndefined();
  });
});
