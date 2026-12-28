import { describe, expect, it } from "vitest";
import { recipeLayer, templatePart } from "../shared/designTemplates";
import { ESPORTS_TEMPLATE_GROUPS, ESPORTS_TEMPLATES } from "../shared/esportsTemplates";
import { TEST_DESIGNS } from "../shared/esportsTestDesigns";
import { RETIRED_CATEGORIES } from "../shared/templateCategories";

const isTest = (t: { name: string }) => TEST_DESIGNS.some((d) => d.name === t.name);
import type { VectorLayer } from "../shared/design";

const fields = { name: { key: "name", label: "Name" }, number: { key: "number", label: "Number" } };

describe("test designs built from the updated library", () => {
  it("are templates filed by style, after every other template", () => {
    const tests = ESPORTS_TEMPLATES.filter(isTest);
    expect(tests.map((t) => t.name)).toEqual(TEST_DESIGNS.map((d) => d.name));
    expect(ESPORTS_TEMPLATES.slice(-tests.length)).toEqual(tests);
    for (const t of tests) {
      expect(RETIRED_CATEGORIES).not.toContain(t.group);
      expect(ESPORTS_TEMPLATE_GROUPS).toContain(t.group);
    }
  });

  it("generate every part, with the combined elements as one vector layer each", () => {
    for (const t of ESPORTS_TEMPLATES.filter(isTest)) {
      for (const role of ["front", "back", "other"] as const) {
        const part = templatePart(t, role, fields);
        expect(part.layers.length).toBeGreaterThan(0);
      }
      const front = templatePart(t, "front", fields).layers;
      const sets = t.layers.filter((l) => l.shape?.startsWith("es-set-")).length;
      expect(front.filter((l) => l.kind === "vector" && !l.name.endsWith("chest logo"))).toHaveLength(sets);
      // The back is the front seen from behind: its art is mirrored.
      const back = templatePart(t, "back", fields).layers.filter((l): l is VectorLayer => l.kind === "vector");
      expect(back).toHaveLength(sets);
    }
  });

  it("keeps a family's own colour steps, unless the recipe recolours it", () => {
    const own = recipeLayer({ shape: "es-set-018s300" }, "#ff0000") as VectorLayer;
    expect(own.kind).toBe("vector");
    expect(new Set(own.groups.map((g) => g.color)).size).toBeGreaterThan(10);
    const recoloured = recipeLayer({ shape: "es-set-018s300", fill: "#123456" }, "#ff0000") as VectorLayer;
    expect(new Set(recoloured.groups.map((g) => g.color))).toEqual(new Set(["#123456"]));
  });

  it("gives a one-colour family the accent by default, keeping its see-through steps", () => {
    const l = recipeLayer({ shape: "es-set-016g01" }, "#c9962b") as VectorLayer;
    expect(new Set(l.groups.map((g) => g.color))).toEqual(new Set(["#c9962b"]));
    expect(new Set(l.groups.map((g) => g.opacity)).size).toBeGreaterThan(1);
  });
});
