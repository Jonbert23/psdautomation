import { REF_SET_MEMBERS } from "../shared/esportsElements";
import { describe, expect, it } from "vitest";
import { RETIRED_CATEGORIES, TEMPLATE_CATEGORIES } from "../shared/templateCategories";
import { DESIGN_FONTS, validateDesign, emptyDesign } from "../shared/design";
import { applyTemplate, DESIGN_TEMPLATES, templatePart } from "../shared/designTemplates";
import { BACKGROUNDS, PATTERNS, SHAPES } from "../shared/elements";
import { ESPORTS_PATTERNS, ESPORTS_SHAPES } from "../shared/esportsLibrary";
import { ESPORTS_TEMPLATE_GROUPS, ESPORTS_TEMPLATES } from "../shared/esportsTemplates";
import { emptyProfile } from "../shared/defaults";
import { MADE_FOR } from "../shared/madeFor";
import { ORIGINAL_DESIGNS } from "../shared/esportsOriginals";

/*
 * The library was cleared on 2026-12-13 to start over with new, measured designs. These rules hold at any size,
 * empty included, so every new element, pattern and template is checked as it is added.
 */

const FIELDS = { name: { key: "name", label: "Name" }, number: { key: "number", label: "Number" } };
const fonts = new Set(DESIGN_FONTS.map((f) => f.id));

describe("esports library", () => {
  it("elements and patterns have unique ids", () => {
    expect(new Set(ESPORTS_SHAPES.map((s) => s.id)).size).toBe(ESPORTS_SHAPES.length);
    expect(new Set(ESPORTS_PATTERNS.map((p) => p.id)).size).toBe(ESPORTS_PATTERNS.length);
  });

  it("templates stay in the style categories; never Original, Test or Generated designs", () => {
    const groups = ESPORTS_TEMPLATE_GROUPS;
    for (const g of groups) expect(RETIRED_CATEGORIES, g).not.toContain(g);
    for (const g of groups) expect(TEMPLATE_CATEGORIES as readonly string[], g).toContain(g);
    expect(groups.slice(0, 4)).toEqual(["Blades & claws", "Yokes & armour", "Sashes & splits", "Tech & HUD"]);
    expect(new Set(ESPORTS_TEMPLATE_GROUPS).size).toBe(ESPORTS_TEMPLATE_GROUPS.length);
    // A category beyond the four exists only because an original sits in it.
    for (const g of groups.slice(4)) expect(ESPORTS_TEMPLATES.some((t) => t.group === g), g).toBe(true);
    for (const t of ESPORTS_TEMPLATES) expect(ESPORTS_TEMPLATE_GROUPS).toContain(t.group);
  });

  it("no two templates share their pieces in the same places", () => {
    // Pen-drawn pieces (`path`) count as pieces too, by their own outline.
    const placed = (t: (typeof ESPORTS_TEMPLATES)[number]) => t.layers.filter((l) => (l.shape && l.shape !== "rect") || l.path);
    const sets = ESPORTS_TEMPLATES.map((t) => [...new Set(placed(t).map((l) => l.shape ?? l.path))].sort().join("+") + "|" + JSON.stringify(placed(t).map((l) => l.box)));
    expect(sets.filter((x, i) => sets.indexOf(x) !== i)).toEqual([]);
  });

  it("templates only use elements that exist, and every element is used by a template", () => {
    // Built-in backgrounds (es-up-b-…) are placed like a whole-panel element.
    const ids = new Set([...SHAPES.map((s) => s.id), ...BACKGROUNDS.map((b) => b.id)]);
    const used = new Set<string>();
    for (const t of ESPORTS_TEMPLATES) {
      for (const l of [...t.layers, ...(t.back ?? [])]) {
        if (!l.shape || l.shape === "rect" || l.shape === "ellipse") continue;
        expect(ids.has(l.shape), `${t.id} uses ${l.shape}`).toBe(true);
        used.add(l.shape);
      }
      for (const l of t.layers) if (l.pattern) expect(PATTERNS.some((p) => p.id === l.pattern), `${t.id} uses ${l.pattern}`).toBe(true);
    }
    // Combined family elements are for the library only: the templates draw their pieces, which must all be used.
    expect(ESPORTS_SHAPES.map((s) => s.id).filter((id) => !id.startsWith("es-set-") && !used.has(id))).toEqual([]);
    expect([...REF_SET_MEMBERS].filter((id) => !used.has(id))).toEqual([]);
  });

  it("every template says what it is made for (esports unless its original names other kinds) and is in the catalogue", () => {
    const kinds = new Set(MADE_FOR.map((m) => m.id));
    for (const t of ESPORTS_TEMPLATES) {
      expect(t.madeFor?.length).toBeGreaterThan(0);
      for (const k of t.madeFor ?? []) expect(kinds.has(k)).toBe(true);
      const own = ORIGINAL_DESIGNS.find((o) => t.name.endsWith(o.name))?.madeFor;
      expect(t.madeFor).toEqual(own ?? ["esports"]);
      expect(DESIGN_TEMPLATES).toContain(t);
    }
  });

  it("every shape and pattern is tagged esports and draws a valid outline", () => {
    for (const s of ESPORTS_SHAPES) {
      expect(s.madeFor).toEqual(["esports"]);
      expect(s.path).toMatch(/^M[\d.\- ,LMCZ]+Z$/);
      expect(s.path).not.toMatch(/NaN|Infinity/);
      expect(SHAPES).toContain(s);
    }
    for (const p of ESPORTS_PATTERNS) {
      expect(p.madeFor).toEqual(["esports"]);
      if (p.kind === "tile") expect(p.tile?.d).not.toMatch(/NaN|Infinity/);
      expect(PATTERNS).toContain(p);
    }
  });

  it("each template builds a front, a separate back and a sleeve, in installed fonts", () => {
    for (const t of ESPORTS_TEMPLATES) {
      expect(t.back, t.id).toBeDefined();
      for (const f of [t.type!.team, t.type!.number, t.type!.name]) expect(fonts.has(f), `${t.id} ${f}`).toBe(true);
      const front = templatePart(t, "front", FIELDS);
      const back = templatePart(t, "back", FIELDS);
      templatePart(t, "other", FIELDS);
      // The front carries the shop's own lettering, not the template's team name or number.
      expect(front.layers.filter((l) => l.kind === "text").map((l) => (l.kind === "text" ? l.text : ""))).toEqual(["SHUZEE GFX", "DESIGNS"]);
      expect(front.layers.filter((l) => l.name.endsWith("chest logo"))).toHaveLength(2);
      expect(back.layers.filter((l) => l.kind === "text").map((l) => (l.kind === "text" ? l.text : ""))).toEqual(["{name}", "{number}"]);
    }
  });

  it("applies to a whole garment and the result validates", () => {
    const part = (id: string, name: string, i: number) => ({
      id, name, enabled: true, required: true, sortOrder: i, photoshopLayer: id, layerKind: "group" as const,
      offsetX: 0, offsetY: 0, scaleMode: "stretch" as const, clippingMask: true, visibleInOutput: true,
    });
    const p = { ...emptyProfile({ name: "Jersey", categoryId: "custom" }), id: "p1", parts: [part("sl", "Left sleeve", 0), part("b", "Back", 1), part("f", "Front", 2)] };
    for (const t of ESPORTS_TEMPLATES.slice(0, 20)) expect(validateDesign(applyTemplate(emptyDesign(p), p, t, undefined, { f: 0.8, b: 0.8 }), p)).toEqual([]);
  });
});
