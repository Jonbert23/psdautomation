import { describe, expect, it } from "vitest";
import type { VectorLayer } from "../shared/design";
import { artBounds } from "../shared/vectorImport/tighten";
import { vectorCropPatch, vectorCropStart, vectorMapping } from "../shared/vectorImport/vectorCrop";

const layer = (over: Partial<VectorLayer> = {}): VectorLayer => ({
  id: "v", name: "v", kind: "vector", x: 0, y: 0, w: 1, h: 1, rotation: 0, opacity: 1, sizing: "stretch", vw: 100, vh: 100,
  groups: [{ color: "#000", original: "#000", share: 1, d: "M0 0L100 0L100 100L0 100Z" }],
  ...over,
});

describe("cropping an element", () => {
  it("starts the frame on what shows, with the whole drawing around it", () => {
    const s = vectorCropStart(layer({ fit: "stretch" }), 200, 400)!;
    expect(s.k).toEqual({ x: 0, y: 0, w: 200, h: 400 });
    expect(s.full).toEqual({ x: 0, y: 0, w: 200, h: 400 });
  });

  it("keeps the art's scale and place inside the frame", () => {
    const l = layer({ fit: "stretch" });
    const k = { x: 50, y: 100, w: 100, h: 200 };
    const p = vectorCropPatch(l, 200, 400, k);
    expect(p.cropped).toBe(true);
    expect([p.vw, p.vh]).toEqual([50, 50]);
    // The frame's corner is the drawing's point (25, 25), now at the new origin.
    expect(artBounds({ groups: p.groups })).toEqual([-25, -25, 75, 75]);
    // Same units per pixel as before.
    const before = vectorMapping(l, 200, 400);
    const after = vectorMapping({ ...l, ...p }, k.w, k.h);
    expect([after.kx, after.ky]).toEqual([before.kx, before.ky]);
  });

  it("reads a mirrored frame from the other side", () => {
    const p = vectorCropPatch(layer({ fit: "stretch", flipX: true }), 100, 100, { x: 0, y: 0, w: 40, h: 100 });
    // Seen on the left of a mirrored layer is the drawing's right side: x 60..100.
    expect(artBounds({ groups: p.groups })![0]).toBeCloseTo(-60);
  });

  it("can widen a crop again, because the paths are kept whole", () => {
    const p = vectorCropPatch(layer({ fit: "stretch" }), 100, 100, { x: 20, y: 20, w: 60, h: 60 });
    const s = vectorCropStart({ ...layer(), ...p, fit: "stretch", w: 0.6, h: 0.6 }, 60, 60)!;
    expect(s.full).toEqual({ x: -20, y: -20, w: 100, h: 100 });
    expect(s.k).toEqual({ x: 0, y: 0, w: 60, h: 60 });
  });
});
