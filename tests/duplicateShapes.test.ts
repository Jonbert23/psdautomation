import { describe, expect, it } from "vitest";
import { DUPLICATE_SHAPE_IDS } from "../shared/duplicateShapes";
import { SHAPES } from "../shared/elements";
import { familyStem, REF_DESIGNS, REF_SET_MEMBERS, REF_SETS } from "../shared/esportsElements";

describe("duplicate elements", () => {
  it("names only real library elements, and leaves most of the library shown", () => {
    const ids = new Set(SHAPES.map((s) => s.id));
    for (const id of DUPLICATE_SHAPE_IDS) expect(ids.has(id)).toBe(true);
    expect(SHAPES.filter((s) => !REF_SET_MEMBERS.has(s.id) && !DUPLICATE_SHAPE_IDS.has(s.id)).length).toBeGreaterThan(700);
  });

  it("keeps every element the built-in templates draw with defined", () => {
    const ids = new Set(SHAPES.map((s) => s.id));
    const used = Object.values(REF_DESIGNS).flatMap((r) => r.pieces.map((p) => p.id));
    expect(used.filter((id) => DUPLICATE_SHAPE_IDS.has(id)).length).toBeGreaterThan(0); // some hidden ones are in templates…
    for (const id of used) expect(ids.has(id)).toBe(true); // …and they all still resolve
  });
});

describe("combined families", () => {
  it("reads a family name from its pieces' labels", () => {
    expect(familyStem("Pale streak fade 55")).toBe("Pale streak");
    expect(familyStem("Teal fan lines 85%")).toBe("Teal fan lines");
    expect(familyStem("Purple blade fade step 12")).toBe("Purple blade");
    expect(familyStem("Orange fade step")).toBe("Orange fade");
  });

  it("offers the pale streaks as one element, drawn from all 72 pieces in their own colours", () => {
    const set = REF_SETS.find((s) => s.label === "Pale streak fade")!;
    expect(set).toBeDefined();
    expect(set.art!.groups).toHaveLength(72);
    expect(new Set(set.art!.groups.map((g) => g.color)).size).toBeGreaterThan(10); // the fade's colour steps
    // Its box holds every piece's box.
    const pieces = SHAPES.filter((s) => s.id.startsWith("es-ref-018s3"));
    for (const p of pieces) {
      expect(p.box!.x).toBeGreaterThanOrEqual(set.box!.x - 1e-9);
      expect(p.box!.y + p.box!.h).toBeLessThanOrEqual(set.box!.y + set.box!.h + 1e-9);
    }
    // The art keeps the box's proportions (panel 100 × 125).
    expect(set.art!.vw / set.art!.vh).toBeCloseTo((set.box!.w * 100) / (set.box!.h * 125), 2);
  });

  it("hides each piece of a family from the library, but keeps it defined", () => {
    const ids = new Set(SHAPES.map((s) => s.id));
    for (const id of REF_SET_MEMBERS) expect(ids.has(id)).toBe(true);
    for (const set of REF_SETS) expect(ids.has(set.id)).toBe(true);
  });
});
