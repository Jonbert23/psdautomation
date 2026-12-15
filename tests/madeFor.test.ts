import { describe, expect, it } from "vitest";
import { DESIGN_TEMPLATES } from "../shared/designTemplates";
import { PATTERNS, SHAPES } from "../shared/elements";
import { isMadeFor, MADE_FOR, madeForLabel } from "../shared/madeFor";

describe("made-for categories", () => {
  it("has twelve categories with unique ids and labels", () => {
    expect(MADE_FOR).toHaveLength(12);
    expect(new Set(MADE_FOR.map((c) => c.id)).size).toBe(12);
    expect(new Set(MADE_FOR.map((c) => c.label)).size).toBe(12);
    expect(madeForLabel("office")).toBe("Office & corporate");
  });

  it("shows everything with no category, and only tagged items with one", () => {
    expect(isMadeFor({}, null)).toBe(true);
    expect(isMadeFor({}, "esports")).toBe(false);
    expect(isMadeFor({ madeFor: ["esports", "basketball"] }, "basketball")).toBe(true);
    expect(isMadeFor({ madeFor: ["esports"] }, "office")).toBe(false);
  });

  it("only tags items with categories that exist", () => {
    const ids = new Set<string>(MADE_FOR.map((c) => c.id));
    for (const item of [...DESIGN_TEMPLATES, ...SHAPES, ...PATTERNS]) for (const id of item.madeFor ?? []) expect(ids.has(id)).toBe(true);
  });
});
