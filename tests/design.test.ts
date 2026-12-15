import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import type { GarmentProfile } from "../shared/types";
import {
  designTokens,
  emptyDesign,
  fieldValuesForRow,
  fillTokens,
  fontWeight,
  imageLayer,
  layerIsShown,
  resolveColor,
  sampleFieldValues,
  shapeLayer,
  textLayer,
  validateDesign,
} from "../shared/design";
import { boxToLayer, garmentCanvasSize, garmentDpi, hitLayer, imageEnlargement, layerBox, layerFrame, type PanelAsset } from "../shared/render";
import { alphaBounds, crc32, pngDpi, readImageInfo, sizeMismatch, withJpegDpi, withPngDpi } from "../shared/imageMeta";
import { validateOrder } from "../shared/validation";
import { emptyOrder } from "../shared/orders";

function profile(): GarmentProfile {
  const base = emptyProfile({ name: "Jersey", categoryId: "custom" });
  const part = (id: string, i: number) => ({
    id,
    name: id,
    enabled: true,
    required: true,
    sortOrder: i,
    photoshopLayer: id,
    layerKind: "group" as const,
    offsetX: 0,
    offsetY: 0,
    scaleMode: "stretch" as const,
    clippingMask: true,
    visibleInOutput: true,
  });
  return {
    ...base,
    id: "prf_1",
    parts: [part("front", 0), part("back", 1)],
    sizes: ["S", "M", "L"].map((label, i) => ({ id: `s${i}`, label, description: "", enabled: true, sortOrder: i, partDimensions: {} })),
    attributes: [
      { id: "a1", key: "name", displayName: "Player name", type: "text", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 0, options: [], mapping: { layerName: "name", layerKind: "text", partId: "back" } },
      { id: "a2", key: "number", displayName: "Number", type: "number", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 1, options: [], mapping: { layerName: "number", layerKind: "text", partId: "back" } },
      { id: "a3", key: "trim", displayName: "Trim", type: "color", description: "", required: false, defaultValue: "", placeholder: "", group: "", sortOrder: 2, options: [] },
    ],
  };
}

describe("designs", () => {
  it("starts a design with the layout's text fields placed on their parts", () => {
    const d = emptyDesign(profile());
    expect(Object.keys(d.parts)).toEqual(["front", "back"]);
    expect(d.parts.back.layers.map((l) => (l.kind === "text" ? l.text : ""))).toEqual(["{name}", "{number}"]);
    expect(d.parts.front.layers).toHaveLength(0);
    expect(d.referenceSizeId).toBe("s1");
  });

  it("fills tokens from an order row, leaving unknown tokens visible", () => {
    const p = profile();
    const values = fieldValuesForRow(p, { sizeId: "s2", attributeValues: { a1: "Cruz", a2: 7, a3: null } });
    expect(values).toEqual({ name: "Cruz", number: "7", trim: "", size: "L" });
    expect(fillTokens("{name} #{number} ({size}) {nope}", values)).toBe("Cruz #7 (L) {nope}");
  });

  it("gives believable sample values in the editor", () => {
    const values = sampleFieldValues(profile());
    expect(values.name).toBe("SANTOS");
    expect(values.number).toBe("23");
  });

  it("uses a color field only when it holds a hex color", () => {
    expect(resolveColor("#000000", "trim", { trim: "#ff0000" })).toBe("#ff0000");
    expect(resolveColor("#000000", "trim", { trim: "red" })).toBe("#000000");
    expect(resolveColor("#000000", undefined, { trim: "#ff0000" })).toBe("#000000");
  });

  it("shows conditional layers only for the matching value", () => {
    const l = shapeLayer({ visibleWhen: { key: "kit", equals: "away" } });
    expect(layerIsShown(l, { kit: "away" })).toBe(true);
    expect(layerIsShown(l, { kit: "home" })).toBe(false);
    expect(layerIsShown({ ...l, visibleWhen: undefined, hidden: true }, {})).toBe(false);
  });

  it("flags tokens that are not fields on the layout, and empty images", () => {
    const p = profile();
    const d = emptyDesign(p);
    d.parts.front.layers.push(textLayer({ text: "{sponsor}" }), imageLayer(""));
    const messages = validateDesign(d, p).map((i) => i.message);
    expect(messages.some((m) => m.includes("{sponsor}"))).toBe(true);
    expect(messages.some((m) => m.includes("has no picture"))).toBe(true);
    expect(designTokens(d)).toContain("number");
  });

  it("picks the nearest bundled font weight", () => {
    expect(fontWeight("anton", 800)).toBe(400);
    expect(fontWeight("oswald", 800)).toBe(700);
    expect(fontWeight("montserrat", 850)).toBe(800);
  });

  it("lets an order use a Studio design instead of a PSD", () => {
    const p = profile();
    const order = { ...emptyOrder(p), name: "Tigers", outputFolder: "/out", designId: "dsn_1" };
    order.items = [{ id: "r1", sizeId: "s0", quantity: 1, attributeValues: { a1: "Cruz", a2: 7 } }];
    expect(validateOrder(order, p).issues.some((i) => i.path === "designTemplatePath")).toBe(false);
    expect(validateOrder({ ...order, designId: undefined }, p).issues.some((i) => i.path === "designTemplatePath")).toBe(true);
  });
});

describe("layer sizing rules", () => {
  const ref = { w: 1000, h: 1200 };
  const layer = { x: 0.4, y: 0.4, w: 0.2, h: 0.2, sizing: "stretch" as const };

  it("stretch follows the panel's width and height separately (Photoshop's behaviour)", () => {
    const box = layerBox({ ...textLayer(), ...layer }, { w: 1200, h: 1200 }, ref);
    expect(box).toEqual({ x: 480, y: 480, w: 240, h: 240 });
    const f = layerFrame(layer, { w: 1200, h: 1200 }, ref);
    expect(f.sx).toBeCloseTo(1.2);
    expect(f.sy).toBeCloseTo(1);
  });

  it("keep proportions scales evenly by the smaller change, around the same centre", () => {
    const box = layerBox({ ...shapeLayer(), ...layer, sizing: "keep" }, { w: 1200, h: 1200 }, ref);
    expect(box.w).toBeCloseTo(200);
    expect(box.h).toBeCloseTo(240);
    expect(box.x + box.w / 2).toBeCloseTo(600);
    expect(box.y + box.h / 2).toBeCloseTo(600);
  });

  it("is an identity at the reference size", () => {
    const f = layerFrame(layer, ref, ref);
    expect([f.sx, f.sy]).toEqual([1, 1]);
  });

  it("turns a box typed or dragged at any size back into the same stored layer", () => {
    for (const sizing of ["stretch", "keep"] as const) {
      const l = { ...shapeLayer(), x: 0.1, y: 0.2, w: 0.3, h: 0.25, sizing };
      const panel = { w: 1300, h: 1500 };
      const back = boxToLayer(layerBox(l, panel, ref), sizing, panel, ref);
      expect(back.x).toBeCloseTo(0.1);
      expect(back.y).toBeCloseTo(0.2);
      expect(back.w).toBeCloseTo(0.3);
      expect(back.h).toBeCloseTo(0.25);
    }
  });

  it("hit-tests rotated layers", () => {
    const l = { ...shapeLayer(), x: 0.4, y: 0.45, w: 0.2, h: 0.1, rotation: 90 };
    expect(hitLayer(l, { x: 500, y: 690 }, ref, ref)).toBe(true);
    expect(hitLayer({ ...l, rotation: 0 }, { x: 500, y: 690 }, ref, ref)).toBe(false);
  });

  it("reports how far an image is enlarged past its pixels", () => {
    const img = imageLayer("x.png", { x: 0, y: 0, w: 0.5, h: 0.5, sizing: "stretch", fit: "contain" });
    expect(imageEnlargement(img, ref, ref, { w: 250, h: 300 })).toBeCloseTo(2);
  });
});

describe("garment canvas", () => {
  const asset = (partId: string, width: number, height: number, dpi: number): PanelAsset => ({
    partId,
    width,
    height,
    dpi,
    bounds: { x: 0, y: 0, w: width, h: height },
    refBounds: { x: 0, y: 0, w: width, h: height },
    image: {} as CanvasImageSource,
  });

  it("matches the Photoshop engine: row with a 5 px gap, tallest part, highest DPI", () => {
    const p = profile();
    const assets = [asset("front", 2550, 3300, 150), asset("back", 2550, 3200, 300)];
    expect(garmentCanvasSize(p, assets)).toEqual({ width: 5105, height: 3300 });
    expect(garmentDpi(assets)).toBe(300);
    expect(garmentDpi([asset("front", 10, 10, 0)])).toBe(72);
  });

  it("uses saved offsets when the layout was arranged freely", () => {
    const p = profile();
    p.parts[1] = { ...p.parts[1], offsetX: 3000, offsetY: 100 };
    expect(garmentCanvasSize(p, [asset("front", 2550, 3300, 150), asset("back", 2550, 3300, 150)])).toEqual({ width: 5550, height: 3400 });
  });
});

function makePng(width: number, height: number, alphaAt: (x: number, y: number) => number): Uint8Array {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    for (let x = 0; x < width; x++) raw[y * (width * 4 + 1) + 1 + x * 4 + 3] = alphaAt(x, y);
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(new Uint8Array(Buffer.concat([Buffer.from(type, "ascii"), data]))), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", ihdr),
      chunk("IDAT", raw), // header tests never decode pixels
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

describe("exact sizing checks", () => {
  it("writes and reads PNG DPI without changing the pixels", () => {
    const png = makePng(30, 20, () => 255);
    expect(pngDpi(png)).toBeNull();
    const tagged = withPngDpi(png, 150);
    expect(readImageInfo(tagged)).toEqual({ format: "png", width: 30, height: 20, dpi: 150 });
    const retagged = withPngDpi(tagged, 300);
    expect(pngDpi(retagged)).toBe(300);
    expect(retagged.length).toBe(tagged.length);
  });

  it("produces a PNG whose chunk checksums are valid", () => {
    const tagged = withPngDpi(makePng(4, 4, () => 255), 200);
    let o = 8;
    while (o < tagged.length) {
      const len = new DataView(tagged.buffer, tagged.byteOffset).getUint32(o);
      const crc = new DataView(tagged.buffer, tagged.byteOffset).getUint32(o + 8 + len);
      expect(crc32(tagged.subarray(o + 4, o + 8 + len))).toBe(crc);
      o += 12 + len;
    }
  });

  it("writes JPEG DPI into the JFIF header, adding one when missing", () => {
    const sof = [0xff, 0xc0, 0, 17, 8, 0, 40, 0, 60, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
    const bare = new Uint8Array([0xff, 0xd8, ...sof, 0xff, 0xd9]);
    const tagged = withJpegDpi(bare, 150);
    expect(readImageInfo(tagged)).toEqual({ format: "jpg", width: 60, height: 40, dpi: 150 });
    expect(readImageInfo(withJpegDpi(tagged, 300)).dpi).toBe(300);
  });

  it("finds a preset's visible pixels, ignoring transparent padding", () => {
    const data = new Uint8Array(10 * 8 * 4);
    for (let y = 2; y < 6; y++) for (let x = 3; x < 9; x++) data[(y * 10 + x) * 4 + 3] = 255;
    expect(alphaBounds(data, 10, 8)).toEqual({ x: 3, y: 2, w: 6, h: 4 });
    expect(alphaBounds(new Uint8Array(16), 2, 2)).toBeNull();
  });

  it("explains a mismatch in plain words", () => {
    expect(sizeMismatch({ format: "png", width: 100, height: 50, dpi: 150 }, { width: 100, height: 50, dpi: 150 })).toBe("");
    expect(sizeMismatch({ format: "png", width: 99, height: 50, dpi: null }, { width: 100, height: 50, dpi: 150 })).toBe(
      "Size check failed (PNG): 99 × 50 px instead of 100 × 50 px, no DPI instead of 150 DPI.",
    );
  });
});
