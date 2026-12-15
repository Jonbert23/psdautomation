import { describe, expect, it } from "vitest";
import { shapeLayer, type DesignLayer } from "../shared/design";
import { DESIGN_TEMPLATES, recipeLayer, templatePart } from "../shared/designTemplates";
import { MERGE_ABOVE, mergeByColour } from "../shared/mergeLayers";

const red = (x: number, y = 0.5, extra = {}) => shapeLayer({ x, y, w: 0.05, h: 0.05, fill: "#ff0000", ...extra });
const blue = (x: number, y = 0.5, w = 0.05) => shapeLayer({ x, y, w, h: 0.05, fill: "#0000ff" });

describe("mergeByColour", () => {
  it("merges solid pieces of one colour into one vector layer, keeping their see-through steps", () => {
    const out = mergeByColour([red(0.1), blue(0.3), red(0.6, 0.5, { opacity: 0.5 })]);
    expect(out.map((l) => l.kind)).toEqual(["vector", "shape"]);
    const v = out[0] as Extract<DesignLayer, { kind: "vector" }>;
    expect(v.groups).toHaveLength(2);
    expect(v.groups.map((g) => g.opacity)).toEqual([undefined, 0.5]);
    expect(v.groups.every((g) => g.color === "#ff0000")).toBe(true);
  });

  it("keeps a piece apart when a layer between them overlaps it, so the stack paints the same", () => {
    // The blue bar covers the second red piece's place: moving that piece under it would hide it.
    const out = mergeByColour([red(0.1), blue(0.55, 0.48, 0.2), red(0.6)]);
    expect(out).toHaveLength(3);
  });

  it("leaves patterns, outlines and rounded boxes as their own layers", () => {
    const pattern = shapeLayer({ fill: "#00000000", pattern: "stripes", fill2: "#ff0000" });
    const outline = red(0.8, 0.1, { strokeWidth: 0.02, strokeColor: "#ff0000" });
    const round = red(0.8, 0.8, { radius: 0.2 });
    const out = mergeByColour([pattern, outline, round]);
    expect(out).toEqual([pattern, outline, round]);
  });

  it("turns the longest original down to a short list", () => {
    const t = DESIGN_TEMPLATES.find((d) => d.name === "Platinum Skyline Dawn")!;
    const layers = t.layers.map((r) => recipeLayer(r, t.colors[1]));
    expect(layers.length).toBeGreaterThan(100);
    expect(mergeByColour(layers, 0.8).length).toBeLessThanOrEqual(20);
  });

  it("is used when a template part has more than the limit of artwork layers", () => {
    const t = DESIGN_TEMPLATES.find((d) => d.name === "Terracotta Gul Rampart")!;
    expect(t.layers.length).toBeGreaterThan(MERGE_ABOVE);
    const part = templatePart(t, "front", { name: null, number: { key: "number", label: "Number" } });
    const art = part.layers.filter((l) => l.kind !== "text");
    expect(art.length).toBeLessThan(t.layers.length / 3);
  });
});
