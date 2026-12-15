import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import { emptyDesign, validateDesign } from "../shared/design";
import { applyTemplate, ART_GROUP_MIN, DESIGN_TEMPLATES, type DesignTemplate, documentColors, findTemplates, mainParts, TEMPLATE_GROUPS, templatePart } from "../shared/designTemplates";
import type { GarmentProfile } from "../shared/types";

function profile(): GarmentProfile {
  const part = (id: string, name: string, i: number) => ({
    id, name, enabled: true, required: true, sortOrder: i, photoshopLayer: id, layerKind: "group" as const,
    offsetX: 0, offsetY: 0, scaleMode: "stretch" as const, clippingMask: true, visibleInOutput: true,
  });
  return {
    ...emptyProfile({ name: "Jersey", categoryId: "custom" }),
    id: "p1",
    parts: [part("sl", "Left sleeve", 0), part("b", "Back", 1), part("f", "Front", 2)],
    sizes: [{ id: "m", label: "M", description: "", enabled: true, sortOrder: 0, partDimensions: {} }],
    attributes: [
      { id: "a1", key: "surname", displayName: "Surname", type: "text", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 0, options: [] },
      { id: "a2", key: "num", displayName: "Number", type: "number", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 1, options: [] },
    ],
  };
}

// The catalogue is empty for now, so the engine is tested with sample templates made here.
const A: DesignTemplate = { id: "t-a", name: "Sample A", group: "Test", colors: ["#1d3a8a", "#f97316", "#38bdf8", "#ffffff"], layers: [{ name: "Panel" }, { shape: "ellipse", box: [0.3, 0.3, 0.4, 0.3], fill: "#38bdf8" }] };
const B: DesignTemplate = { id: "t-b", name: "Sample B", group: "Test", colors: ["#b91c1c", "#facc15", "#111827", "#ffffff"], layers: [{ box: [0, 0, 0.2, 1] }] };

describe("design templates", () => {
  it("the catalogue has unique ids in known groups", () => {
    expect(new Set(DESIGN_TEMPLATES.map((t) => t.id)).size).toBe(DESIGN_TEMPLATES.length);
    for (const t of DESIGN_TEMPLATES) expect(TEMPLATE_GROUPS).toContain(t.group);
    expect(findTemplates("")).toEqual(DESIGN_TEMPLATES);
  });

  it("puts a template on the chosen parts only, leaving the others as they were", () => {
    const p = profile();
    const start = applyTemplate(emptyDesign(p), p, A);
    const noIds = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === "id" ? undefined : x)));
    const d = applyTemplate(start, p, B, ["sl"]);
    expect(noIds(d.parts.sl)).toEqual(noIds(applyTemplate(emptyDesign(p), p, B).parts.sl));
    expect(d.parts.f).toBe(start.parts.f);
    expect(d.parts.b).toBe(start.parts.b);
    // Front keeps its role (the number) when it is chosen on its own.
    expect(noIds(applyTemplate(start, p, B, ["f"]).parts.f)).toEqual(noIds(applyTemplate(emptyDesign(p), p, B).parts.f));
  });

  it("finds front and back by name, not by order", () => {
    expect(mainParts(profile())).toEqual({ front: "f", back: "b", others: ["sl"] });
  });

  it("fills every part and uses the layout's own fields", () => {
    const p = profile();
    for (const t of [A, B]) {
      const d = applyTemplate(emptyDesign(p), p, t);
      expect(Object.keys(d.parts).sort()).toEqual(["b", "f", "sl"]);
      expect(Object.values(d.parts).every((part) => part.background === t.colors[0])).toBe(true);
      const backTexts = d.parts.b.layers.flatMap((l) => (l.kind === "text" ? [l.text] : []));
      expect(backTexts).toEqual(["{surname}", "{num}"]);
      expect(validateDesign(d, p)).toEqual([]);
    }
  });

  it("sleeves take only the panel-wide layers, plus a cuff", () => {
    const p = profile();
    const sleeve = applyTemplate(emptyDesign(p), p, A).parts.sl.layers.map((l) => l.name);
    expect(sleeve).toEqual(["Panel", "Cuff"]);
  });

  it("lists document colours, most used first", () => {
    const p = profile();
    const colors = documentColors(applyTemplate(emptyDesign(p), p, A));
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors).toEqual(expect.arrayContaining([A.colors[0], A.colors[3]]));
  });
});

describe("artwork group", () => {
  const fields = { name: null, number: null };
  const tpl = (n: number): DesignTemplate => ({ id: "t", name: "T", group: "G", colors: ["#ffffff", "#000000", "#888888", "#111111"], layers: Array.from({ length: n }, (_, i) => ({ shape: "rect" as const, x: i / 100, y: 0, w: 0.1, h: 0.1, fill: "a" as const })) }) as unknown as DesignTemplate;

  it("folds many artwork layers into one collapsed group and leaves the lettering out of it", () => {
    const part = templatePart(tpl(ART_GROUP_MIN + 5), "front", fields);
    expect(part.groups).toEqual([{ id: "g-artwork", name: "Artwork", collapsed: true }]);
    const grouped = part.layers.filter((l) => l.groupId === "g-artwork");
    expect(grouped).toHaveLength(ART_GROUP_MIN + 5);
    expect(part.layers.filter((l) => l.kind === "text").every((l) => !l.groupId)).toBe(true);
  });

  it("leaves a few layers ungrouped", () => {
    const part = templatePart(tpl(3), "front", fields);
    expect(part.groups).toBeUndefined();
    expect(part.layers.some((l) => l.groupId)).toBe(false);
  });
});
