import { describe, expect, it } from "vitest";
import { shapeLayer, textLayer, vectorLayer, type VectorLayer } from "../shared/design";
import { mergeByColour, mergeToVector } from "../shared/mergeLayers";
import { boxOf } from "../shared/vectorImport/geom";
import { stepSize } from "../src/studio/editor/EraserOverlay";

const art = (colours: string[]) =>
  vectorLayer(
    { vw: 100, vh: 50, groups: colours.map((c, i) => ({ color: c, original: c, share: 1 / colours.length, d: `M${i * 50} 0H${i * 50 + 50}V50H${i * 50}Z` })) },
    { x: 0.2, y: 0.2, w: 0.4, h: 0.4, fit: undefined },
  );

describe("Merge Layers (Ctrl+E)", () => {
  it("keeps shapes and multi-colour vector art as one vector layer, bottom first, colours kept", () => {
    const out = mergeToVector([shapeLayer({ x: 0, y: 0, w: 0.5, h: 0.5, fill: "#112233" }), art(["#ff0000", "#00ff00"])], 1, "Logo") as VectorLayer;
    expect(out?.kind).toBe("vector");
    expect(out.name).toBe("Logo");
    expect(out.groups.map((g) => g.color)).toEqual(["#112233", "#ff0000", "#00ff00"]);
    expect([out.x, out.y, out.w, out.h, out.fit, out.sizing]).toEqual([0, 0, 1, 1, "stretch", "stretch"]);
  });

  it("places contained art the way the canvas draws it: scaled evenly and centred in its box", () => {
    // The box is 400 × 400 drawing units; the 100 × 50 art fits at 4× and sits 100 units down.
    const out = mergeToVector([art(["#ff0000"])], 1, "Art")!;
    const b = boxOf(out.groups[0].d);
    expect(b.x0).toBeCloseTo(200);
    expect(b.x1).toBeCloseTo(400);
    expect(b.y0).toBeCloseTo(300);
    expect(b.y1).toBeCloseTo(500);
  });

  it("falls back (null) for anything that must become a picture", () => {
    const plain = shapeLayer({ fill: "#000000" });
    expect(mergeToVector([plain, textLayer({ text: "10" })], 1, "x")).toBeNull();
    expect(mergeToVector([plain, shapeLayer({ fill: "#000000", erase: [{ pts: [0.5, 0.5], r: 0.1, hardness: 1, opacity: 1 }] })], 1, "x")).toBeNull();
    expect(mergeToVector([plain, shapeLayer({ fill: "#000000", shadow: { color: "#000", x: 0, y: 0.1, blur: 0.1 } })], 1, "x")).toBeNull();
    expect(mergeToVector([plain, shapeLayer({ fill: "#000000", pattern: "stripes" })], 1, "x")).toBeNull();
  });

  it("never merges erased layers by colour when a template is applied", () => {
    const erased = shapeLayer({ x: 0.6, w: 0.05, h: 0.05, fill: "#ff0000", erase: [{ pts: [0.5, 0.5], r: 0.2, hardness: 1, opacity: 1 }] });
    const out = mergeByColour([shapeLayer({ x: 0.1, w: 0.05, h: 0.05, fill: "#ff0000" }), erased]);
    expect(out).toHaveLength(2);
    expect(out[1]).toBe(erased);
  });
});

describe("Eraser brush sizes", () => {
  it("steps through Photoshop-like sizes with [ and ] and stops at the ends", () => {
    expect(stepSize(40, true)).toBe(50);
    expect(stepSize(40, false)).toBe(30);
    expect(stepSize(33, true)).toBe(40);
    expect(stepSize(1, false)).toBe(1);
    expect(stepSize(500, true)).toBe(500);
  });
});
