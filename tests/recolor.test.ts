import { describe, expect, it } from "vitest";
import { colourSwatches, hexToHsl, recolourLike, tintAll } from "../shared/recolor";
import { REF_SETS } from "../shared/esportsElements";

const g = (color: string, share = 0.25) => ({ color, original: color, share, d: "" });

describe("recolouring vector art from one pick", () => {
  it("shows each colour once, however many pieces use it", () => {
    const s = colourSwatches([g("#0f8f8a"), g("#0F8F8A"), g("#1d2426"), g("#0f8f8a")]);
    expect(s.map((x) => x.indices)).toEqual([[0, 1, 3], [2]]);
    expect(s[0].share).toBeCloseTo(0.75);
  });

  it("changes every piece in the picked colour, and only those", () => {
    const out = recolourLike([g("#0f8f8a"), g("#1d2426"), g("#0f8f8a")], 2, "#ff0000");
    expect(out.map((x) => x.color)).toEqual(["#ff0000", "#1d2426", "#ff0000"]);
  });

  it("turns a one-colour family (dozens of pieces) into one swatch", () => {
    const set = REF_SETS.find((s) => s.label === "Side panel teal fade")!;
    expect(set.art!.groups.length).toBeGreaterThan(10);
    expect(colourSwatches(set.art!.groups)).toHaveLength(1);
  });

  it("recolours a whole colour fade to one hue, keeping its light-to-dark order", () => {
    const set = REF_SETS.find((s) => s.label === "Pale streak fade")!;
    const before = set.art!.groups.map((x) => hexToHsl(x.original)[2]);
    const out = tintAll(set.art!.groups, "#d8141c");
    const hues = out.map((x) => hexToHsl(x.color)).filter(([, s, l]) => s > 0.05 && l > 0.05 && l < 0.95).map(([h]) => h);
    for (const h of hues) expect(Math.min(Math.abs(h - hexToHsl("#d8141c")[0]), 360 - Math.abs(h - hexToHsl("#d8141c")[0]))).toBeLessThan(3);
    const after = out.map((x) => hexToHsl(x.color)[2]);
    // Lighter pieces stay lighter than darker ones (away from the clamp at the ends).
    for (let i = 0; i < before.length; i++)
      for (let j = 0; j < before.length; j++) if (before[i] < before[j] - 0.02 && after[j] < 0.96 && after[i] > 0.04) expect(after[i]).toBeLessThan(after[j]);
  });

  it("starts from the original colours each time, so picks never drift", () => {
    const groups = [g("#ddedf6", 0.5), g("#5a8fc0", 0.5)];
    const once = tintAll(groups, "#2ec4b6");
    const twice = tintAll(tintAll(groups, "#c9962b"), "#2ec4b6");
    expect(twice.map((x) => x.color)).toEqual(once.map((x) => x.color));
  });
});
