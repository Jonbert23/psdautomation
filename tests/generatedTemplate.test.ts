import { describe, expect, it } from "vitest";
import { colorsOfArt, generatedTemplate } from "../shared/generatedTemplate";
import type { ReviewItem } from "../shared/review";

const item: ReviewItem = {
  id: "g1",
  kind: "background",
  label: "Navy waves",
  group: "Generated designs",
  source: "Design generator",
  art: { vw: 800, vh: 1000, groups: ([{ color: "#14213D", d: "M0 0H800V1000H0Z" }, { color: "#ca8a04", d: "M0 600H800V1000H0Z" }, { color: "#ffffff", d: "M0 300L800 200V260L0 360Z" }] as unknown as NonNullable<ReviewItem["art"]>["groups"]) },
};

describe("generated designs as templates", () => {
  it("takes the biggest colour as the main and a readable text colour", () => {
    expect(colorsOfArt(item.art!.groups)).toEqual(["#14213d", "#ca8a04", "#ffffff", "#ffffff"]);
    expect(colorsOfArt([{ color: "#f5f5f4", d: "M0 0H10V10Z" }])[3]).toBe("#1c1917");
  });

  it("builds a template with the art on every panel and lettering on top", () => {
    const t = generatedTemplate(item, { id: "itpl_gen_g1", name: "Navy waves" })!;
    expect(t.id).toBe("itpl_gen_g1");
    expect(t.group).toBe("Generated designs" === t.group ? "never" : t.group);
    const front = t.snapshot!.front;
    const art = front.layers.filter((l) => l.kind === "vector");
    expect(art.map((l) => l.name)).toEqual(["Navy", "Gold", "White"]);
    expect(front.layers.some((l) => l.kind === "text")).toBe(true);
    expect(t.snapshot!.back.layers[0].kind).toBe("vector");
  });
});

describe("generated design categories", () => {
  it("guesses a style category and never a retired one", async () => {
    const { guessCategory, backgroundGroupFor } = await import("../shared/generatedTemplate");
    const { TEMPLATE_CATEGORIES } = await import("../shared/templateCategories");
    const c = guessCategory(item.art!);
    expect(TEMPLATE_CATEGORIES as readonly string[]).toContain(c);
    expect(backgroundGroupFor("Tribal & ornament")).toBe("Tribal & ornaments");
    const t = generatedTemplate({ ...item, group: "Generated designs" }, { id: "x", name: "x" })!;
    expect(TEMPLATE_CATEGORIES as readonly string[]).toContain(t.group);
  });
});

describe("generated design names", () => {
  it("names a design like the built-in templates, keeps it stable and avoids names in use", async () => {
    const { generatedName, isPlaceholderName } = await import("../shared/generatedTemplate");
    const a = generatedName(item.art!, "Waves & flow", new Set(), "seed-1");
    expect(a).toMatch(/^Navy (Wave|Tide|Current|Swell) \w+$/);
    expect(generatedName(item.art!, "Waves & flow", new Set(), "seed-1")).toBe(a);
    expect(generatedName(item.art!, "Waves & flow", new Set([a]), "seed-1")).not.toBe(a);
    expect(isPlaceholderName("Generated design 2")).toBe(true);
    expect(isPlaceholderName(a)).toBe(false);
  });
});

describe("generated designs on the garment", () => {
  it("mirror on the back and the left side", async () => {
    const { applyToParts, mirroredParts } = await import("../shared/generator");
    const profile = { parts: [{ id: "f", name: "Front" }, { id: "b", name: "Back" }, { id: "l", name: "Left sleeve" }, { id: "r", name: "Right sleeve" }] };
    const m = mirroredParts(profile, "b");
    expect([...m].sort()).toEqual(["b", "l"]);
    const design = { id: "d", name: "d", parts: {} } as unknown as Parameters<typeof applyToParts>[0];
    const out = applyToParts(design, ["f", "b", "l", "r"], { kind: "vector", art: item.art! }, "Generated design", m);
    const flip = (id: string) => out.parts[id].layers.every((l) => (l as { flipX?: boolean }).flipX === true);
    expect([flip("f"), flip("b"), flip("l"), flip("r")]).toEqual([false, true, true, false]);
  });

  it("stay the right way round on the back alone, so their words read", async () => {
    const { mirroredFor } = await import("../shared/generator");
    const all = new Set(["b", "l"]);
    const sides = { front: "f", back: "b" };
    expect([...mirroredFor(["b"], all, sides)]).toEqual([]);
    expect([...mirroredFor(["l"], all, sides)]).toEqual([]);
    expect([...mirroredFor(["b", "l", "r"], all, sides)]).toEqual(["l"]);
    expect([...mirroredFor(["f", "b", "l"], all, sides)]).toEqual(["b", "l"]);
  });
});
