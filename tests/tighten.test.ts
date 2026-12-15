import { describe, expect, it } from "vitest";
import type { VectorLayer } from "../shared/design";
import { artBounds, tightenLayer } from "../shared/vectorImport/tighten";

const layer = (over: Partial<VectorLayer> = {}): VectorLayer => ({
  id: "v", name: "v", kind: "vector", x: 0, y: 0, w: 1, h: 1, rotation: 0, opacity: 1, sizing: "stretch",
  vw: 100, vh: 200, fit: "stretch",
  groups: [{ color: "#000", original: "#000", share: 1, d: "M0 50L20 50L20 150L0 150Z" }],
  ...over,
});

/** Where a drawing point lands on the part (0..1), for a stretched layer. */
const onPart = (l: VectorLayer, ax: number, ay: number) => {
  const u = ax / l.vw;
  const t = ay / l.vh;
  return [l.x + (l.flipX ? 1 - u : u) * l.w, l.y + (l.flipY ? 1 - t : t) * l.h];
};

describe("layer boxes hug their art", () => {
  it("pulls a whole-part box in to the art without moving it", () => {
    const before = layer();
    const after = tightenLayer(before);
    expect(after.x).toBeCloseTo(0);
    expect(after.y).toBeCloseTo(0.25);
    expect(after.w).toBeCloseTo(0.2);
    expect(after.h).toBeCloseTo(0.5);
    expect(artBounds(after)).toEqual([0, 0, 20, 100]);
    // The corner of the art is at the same place on the part.
    expect(onPart(after, 20, 100)).toEqual(onPart(before, 20, 150).map((v) => expect.closeTo(v, 6)));
  });

  it("keeps mirrored art in place", () => {
    const before = layer({ flipX: true });
    const after = tightenLayer(before);
    expect(after.x).toBeCloseTo(0.8);
    expect(onPart(after, 0, 0)).toEqual(onPart(before, 0, 50).map((v) => expect.closeTo(v, 6)));
  });

  it("crops cropped art to what showed and keeps its scale", () => {
    // A square drawing covering a tall part (aspect 0.5): only x 25..75 shows.
    const before = layer({ vw: 100, vh: 100, fit: "cover", groups: [{ color: "#000", original: "#000", share: 1, d: "M0 0L100 0L100 40L0 40Z" }] });
    const after = tightenLayer(before, 0.5) as VectorLayer;
    expect(after.fit).toBe("stretch");
    expect([after.x, after.y, after.w, after.h].map((v) => +v.toFixed(4))).toEqual([0, 0, 1, 0.4]);
    expect([after.vw, after.vh].map((v) => +v.toFixed(4))).toEqual([50, 40]);
  });

  it("leaves turned, tight and non-vector layers alone", () => {
    const full = layer({ groups: [{ color: "#000", original: "#000", share: 1, d: "M0 0L100 0L100 200L0 200Z" }] });
    expect(tightenLayer(full)).toBe(full);
    const turned = layer({ rotation: 10 });
    expect(tightenLayer(turned)).toBe(turned);
  });
});
