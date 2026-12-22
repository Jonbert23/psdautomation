import { describe, expect, it } from "vitest";
import { BASIC_SHAPES } from "../shared/basicShapes";
import { libraryShape, SHAPES } from "../shared/elements";
import { parseD, pathBounds } from "../shared/penPath";
import { isSvgPath } from "../shared/design";

describe("basic shape library", () => {
  it("has over 100 shapes, each unique, in the library and tagged for every kind of team", () => {
    expect(BASIC_SHAPES.length).toBeGreaterThanOrEqual(100);
    expect(new Set(BASIC_SHAPES.map((s) => s.id)).size).toBe(BASIC_SHAPES.length);
    expect(new Set(BASIC_SHAPES.map((s) => s.label)).size).toBe(BASIC_SHAPES.length);
    for (const s of BASIC_SHAPES) expect(SHAPES).toContain(s);
    for (const s of BASIC_SHAPES) expect(s.madeFor?.length).toBe(12);
  });

  it("every shape is valid path data fitted tightly to its box", () => {
    for (const s of BASIC_SHAPES) {
      expect(isSvgPath(s.path), s.id).toBe(true);
      const b = pathBounds(parseD(s.path))!;
      expect(b.x, s.id).toBeCloseTo(0, 0);
      expect(b.y, s.id).toBeCloseTo(0, 0);
      expect(b.w, s.id).toBeCloseTo(100, 0);
      expect(b.h, s.id).toBeCloseTo(100, 0);
      expect(s.path, s.id).not.toMatch(/NaN|Infinity/);
      expect(s.ratio, s.id).toBeGreaterThan(0);
    }
  });

  it("is added at its own proportions", () => {
    const banner = BASIC_SHAPES.find((s) => s.id === "bs-banner")!;
    const layer = libraryShape(banner, 0.75);
    // On screen: height ÷ width = (h × panel height) ÷ (w × panel width) = h ÷ (w × aspect).
    expect(layer.h / (layer.w * 0.75)).toBeCloseTo(banner.ratio!, 3);
    expect(layer.sizing).toBe("keep");
  });
});
