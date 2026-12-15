import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import { emptyDesign, shapeLayer, validateDesign } from "../shared/design";
import { applyTemplate, type DesignTemplate, findTemplates, mainParts } from "../shared/designTemplates";
import { canManageTemplates, FIELD_NAME, FIELD_NUMBER, mergeTemplates, templateFromDraft } from "../shared/templateAdmin";
import type { GarmentProfile } from "../shared/types";

function profile(keys: { name?: string; number?: string } = { name: "surname", number: "num" }): GarmentProfile {
  const part = (id: string, name: string, i: number) => ({
    id, name, enabled: true, required: true, sortOrder: i, photoshopLayer: id, layerKind: "group" as const,
    offsetX: 0, offsetY: 0, scaleMode: "stretch" as const, clippingMask: true, visibleInOutput: true,
  });
  const attr = (id: string, key: string, type: "text" | "number", i: number) => ({ id, key, displayName: key, type, description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: i, options: [] });
  return {
    ...emptyProfile({ name: "Jersey", categoryId: "custom" }),
    id: "p1",
    parts: [part("sl", "Left sleeve", 0), part("b", "Back", 1), part("f", "Front", 2)],
    sizes: [{ id: "m", label: "M", description: "", enabled: true, sortOrder: 0, partDimensions: {} }],
    attributes: [...(keys.name ? [attr("a1", keys.name, "text", 0)] : []), ...(keys.number ? [attr("a2", keys.number, "number", 1)] : [])],
  };
}

const A: DesignTemplate = { id: "t-a", name: "Sample A", group: "Test", colors: ["#1d3a8a", "#f97316", "#38bdf8", "#ffffff"], layers: [{ name: "Panel" }] };
const B: DesignTemplate = { id: "t-b", name: "Sample B", group: "Test", colors: ["#b91c1c", "#facc15", "#111827", "#ffffff"], layers: [{ box: [0, 0, 0.2, 1] }] };

describe("template admin", () => {
  it("only the template admin account may manage templates", () => {
    expect(canManageTemplates({ email: "jonbertandam@gmail.com" })).toBe(true);
    expect(canManageTemplates({ email: "  JonBertAndam@Gmail.com " })).toBe(true);
    expect(canManageTemplates({ email: "someone@example.com" })).toBe(false);
    expect(canManageTemplates({ email: "" })).toBe(false);
    expect(canManageTemplates(null)).toBe(false);
  });

  it("edits replace their template in place, deleted templates go, and restoring brings them back", () => {
    const edited = { ...A, name: "Sample A edited" };
    expect(mergeTemplates([A, B], null)).toEqual([A, B]);
    expect(mergeTemplates([A, B], { saved: { "t-a": edited }, deleted: [] })).toEqual([edited, B]);
    expect(mergeTemplates([A, B], { saved: {}, deleted: ["t-a"] })).toEqual([B]);
    expect(mergeTemplates([A, B], { saved: { "t-a": edited }, deleted: ["t-a"] })).toEqual([B]);
    // an edit of a template that has left the library doesn't bring it back
    expect(mergeTemplates([B], { saved: { "t-a": edited }, deleted: [] })).toEqual([B]);
    // search works over the merged list
    expect(findTemplates("edited", null, mergeTemplates([A, B], { saved: { "t-a": edited }, deleted: [] }))).toEqual([edited]);
  });

  it("saves exactly what was edited, and the saved template puts the same layers back on", () => {
    const p = profile();
    const roles = mainParts(p);
    const draft = applyTemplate(emptyDesign(p), p, A);
    // the admin adds a stripe to the front and recolours the back
    draft.parts.f.layers.push(shapeLayer({ name: "Stripe", x: 0.4, y: 0, w: 0.2, h: 1, fill: "#00ff00" }));
    draft.parts.b.background = "#123456";
    const saved = templateFromDraft(A, draft, p, roles, "  New name ");
    expect(saved.id).toBe("t-a");
    expect(saved.name).toBe("New name");
    const again = applyTemplate(emptyDesign(p), p, saved);
    const noIds = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === "id" ? undefined : x)));
    expect(noIds(again.parts.f)).toEqual(noIds(draft.parts.f));
    expect(noIds(again.parts.b)).toEqual(noIds(draft.parts.b));
    expect(noIds(again.parts.sl)).toEqual(noIds(draft.parts.sl));
    expect(validateDesign(again, p)).toEqual([]);
  });

  it("name and number text follows each layout's own fields, and is dropped where a layout has none", () => {
    const p = profile();
    // the template puts the player name and number on the back as {surname} and {num}
    const draft = applyTemplate(emptyDesign(p), p, A);
    const saved = templateFromDraft(A, draft, p, mainParts(p), "A");
    const texts = (l: { kind: string; text?: string }[]) => l.filter((x) => x.kind === "text").map((x) => x.text);
    expect(texts(saved.snapshot!.back.layers)).toEqual([FIELD_NAME, FIELD_NUMBER]);
    // another layout with different field keys
    const q = profile({ name: "player", number: "jersey_no" });
    expect(texts(applyTemplate(emptyDesign(q), q, saved).parts.b.layers)).toEqual(["{player}", "{jersey_no}"]);
    // a layout with no number field: the number text is left out
    const r = profile({ name: "player" });
    expect(texts(applyTemplate(emptyDesign(r), r, saved).parts.b.layers)).toEqual(["{player}"]);
  });
});
