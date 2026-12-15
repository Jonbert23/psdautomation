import { describe, expect, it } from "vitest";
import type { ShapeLayer } from "../shared/design";
import { shapeAsVector, vectorCropPatch, vectorCropStart } from "../shared/vectorImport/vectorCrop";

const shape = (p: Partial<ShapeLayer> = {}): ShapeLayer =>
  ({ id: "s1", name: "Blade", kind: "shape", x: 0.1, y: 0.2, w: 0.5, h: 0.3, rotation: 15, opacity: 1, hidden: false, locked: false, sizing: "keep", shape: "path", path: "M0,0L100,0L100,100L0,100Z", fill: "#c2410c", radius: 0, strokeWidth: 0, strokeColor: "#000000", ...p }) as ShapeLayer;

describe("cropping a plain shape", () => {
  it("becomes a one-colour drawing that fills its box like the shape did", () => {
    const v = shapeAsVector(shape())!;
    expect(v.kind).toBe("vector");
    expect(v.fit).toBe("stretch");
    expect([v.vw, v.vh]).toEqual([100, 100]);
    expect(v.groups).toEqual([{ color: "#c2410c", d: "M0 0L100 0L100 100L0 100Z", original: "#c2410c", share: 1 }]);
    // Same place, size, turn and name; none of the shape's own fields.
    expect([v.id, v.name, v.x, v.y, v.w, v.h, v.rotation]).toEqual(["s1", "Blade", 0.1, 0.2, 0.5, 0.3, 15]);
    expect("fill" in v || "path" in v || "radius" in v).toBe(false);
  });

  it("crops to the left half", () => {
    const v = shapeAsVector(shape())!;
    const start = vectorCropStart(v, 200, 100)!;
    expect(start.k).toEqual({ x: 0, y: 0, w: 200, h: 100 });
    const patch = vectorCropPatch(v, 200, 100, { x: 0, y: 0, w: 100, h: 100 });
    expect([patch.vw, patch.vh, patch.cropped]).toEqual([50, 100, true]);
  });

  it("leaves out shapes that would not look the same", () => {
    expect(shapeAsVector(shape({ strokeWidth: 0.1 }))).toBeNull();
    expect(shapeAsVector(shape({ colorKey: "primary" }))).toBeNull();
    expect(shapeAsVector(shape({ shape: "rect", radius: 0.2 }))).toBeNull();
    expect(shapeAsVector(shape({ shape: "ellipse" }))?.groups[0].d.startsWith("M50 0C")).toBe(true);
  });
});
