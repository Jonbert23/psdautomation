import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import { emptyOrder } from "../shared/orders";
import type { Design } from "../shared/design";
import type { AttributeDefinition, ProductionOrder } from "../shared/types";
import { buildChecklist, canJump, firstBlockedStep, initialStep, moveStep, sizeTotals, stepBlocker, type OrderStep } from "../src/components/order/orderSteps";

function profile() {
  const partId = "part_front";
  const attr: AttributeDefinition = {
    id: "attr_name",
    key: "jersey_name",
    displayName: "Jersey Name",
    type: "text",
    description: "",
    required: true,
    defaultValue: "",
    placeholder: "",
    group: "player",
    sortOrder: 0,
    options: [],
    mapping: { layerName: "surname", layerKind: "text", partId },
  };
  const sizes = ["S", "M", "L"].map((label, i) => ({ id: `size_${label}`, label, description: "", enabled: true, sortOrder: i, partDimensions: {} }));
  return emptyProfile({
    name: "Basketball jersey",
    categoryId: "basketball-jersey",
    parts: [
      {
        id: partId,
        name: "Front body",
        enabled: true,
        required: true,
        sortOrder: 0,
        photoshopLayer: "front",
        layerKind: "reference",
        offsetX: 0,
        offsetY: 0,
        scaleMode: "stretch",
        clippingMask: true,
        visibleInOutput: true,
      },
    ],
    sizes,
    attributes: [attr],
    presetAssignments: sizes.map((s) => ({ sizeId: s.id, partId, filePath: `C:/presets/${s.label}.png` })),
  });
}

const design = (profileId: string): Design => ({
  id: "dsn_1",
  name: "Home kit",
  profileId,
  referenceSizeId: "size_M",
  parts: {},
  createdAt: "2026-12-22T00:00:00Z",
  updatedAt: "2026-12-22T00:00:00Z",
});

function filled(p = profile()): ProductionOrder {
  const o = emptyOrder(p);
  return {
    ...o,
    name: "Tigers",
    designId: "dsn_1",
    outputFolder: "C:/out",
    items: [
      { id: "r1", sizeId: "size_S", quantity: 2, attributeValues: { attr_name: "ANA" } },
      { id: "r2", sizeId: "size_M", quantity: 3, attributeValues: { attr_name: "BEN" } },
      { id: "r3", sizeId: "size_M", quantity: 1, attributeValues: { attr_name: "CY" } },
    ],
  };
}

describe("order dialog steps", () => {
  it("blocks step 1 until a project or Photoshop file is chosen", () => {
    const p = profile();
    const o = { ...filled(p), designId: undefined };
    expect(stepBlocker(1, o, p, [])).toBe("Choose a project or a Photoshop file.");
    expect(stepBlocker(1, { ...o, designTemplatePath: "C:/a.psd" }, p, [])).toBe("");
    expect(stepBlocker(1, { ...o, designId: "dsn_1" }, p, [design(p.id)])).toBe("");
    expect(stepBlocker(1, { ...o, designId: "gone" }, p, [design(p.id)])).toMatch(/deleted/);
  });

  it("blocks step 2 on row problems only, not on a missing name", () => {
    const p = profile();
    const o = { ...filled(p), name: "" };
    expect(stepBlocker(2, o, p, [design(p.id)])).toBe("");
    expect(stepBlocker(2, { ...o, items: [] }, p, [])).toBe("Add at least one player.");
    const blankName = { ...o, items: [{ ...o.items[0], attributeValues: { attr_name: "" } }] };
    expect(stepBlocker(2, blankName, p, [])).not.toBe("");
  });

  it("blocks step 3 on name, folder and file types", () => {
    const p = profile();
    const o = filled(p);
    expect(stepBlocker(3, o, p, [design(p.id)])).toBe("");
    expect(stepBlocker(3, { ...o, name: " " }, p, [])).toBe("Give the order a name.");
    expect(stepBlocker(3, { ...o, outputFolder: "" }, p, [])).toBe("Pick the folder for the finished files.");
    expect(stepBlocker(3, { ...o, exportFormats: { ...o.exportFormats, savePsd: false, savePng: false, saveJpg: false } }, p, [])).toBe("Tick at least one file type.");
  });

  it("finds the first step that still needs work", () => {
    const p = profile();
    const o = filled(p);
    expect(firstBlockedStep(o, p, [design(p.id)])).toBeNull();
    expect(firstBlockedStep({ ...o, items: [] }, p, [design(p.id)])).toBe(2);
    expect(firstBlockedStep({ ...o, designId: undefined }, p, [])).toBe(1);
    expect(firstBlockedStep(o, null, [])).toBe(1);
  });

  it("opens existing orders on Output and Studio projects on Players", () => {
    expect(initialStep({ existing: true, designGiven: false })).toBe(3);
    expect(initialStep({ existing: false, designGiven: true })).toBe(2);
    expect(initialStep({ existing: false, designGiven: false })).toBe(1);
  });

  it("only moves forward past clear steps; back always works", () => {
    expect(moveStep(1, "next", "")).toBe(2);
    expect(moveStep(1, "next", "Choose a project")).toBe(1);
    expect(moveStep(3, "next", "")).toBe(3);
    expect(moveStep(3, "back", "anything")).toBe(2);
    expect(moveStep(1, "back", "")).toBe(1);
    const blockers: Record<OrderStep, string> = { 1: "", 2: "Add at least one player.", 3: "" };
    expect(canJump(1, 2, blockers)).toBe(true);
    expect(canJump(1, 3, blockers)).toBe(false);
    expect(canJump(3, 1, blockers)).toBe(true);
  });

  it("keeps the draft when moving back and forward", () => {
    const p = profile();
    const draft = filled(p);
    const before = JSON.stringify(draft);
    let step: OrderStep = 1;
    // Walk forward and back the way the dialog does: the step changes, the draft object is never touched.
    for (const dir of ["next", "next", "back", "back", "next"] as const) {
      step = moveStep(step, dir, stepBlocker(step, draft, p, [design(p.id)]));
    }
    expect(step).toBe(2);
    expect(JSON.stringify(draft)).toBe(before);
    expect(buildChecklist(draft, p, [design(p.id)]).every((c) => c.ok)).toBe(true);
  });

  it("counts garments per size in size order", () => {
    const p = profile();
    const t = sizeTotals(filled(p), p);
    expect(t.total).toBe(6);
    expect(t.text).toBe("6 garments · S 2 · M 4");
    expect(sizeTotals({ ...filled(p), items: [filled(p).items[0]] }, p).bySize).toEqual([{ id: "size_S", label: "S", count: 2 }]);
  });

  it("names the project in the checklist and links each item to its step", () => {
    const p = profile();
    const list = buildChecklist(filled(p), p, [design(p.id)]);
    expect(list.find((c) => c.text.startsWith("Project:"))?.text).toBe("Project: Home kit");
    expect(new Set(list.map((c) => c.step))).toEqual(new Set([1, 2, 3]));
  });
});
