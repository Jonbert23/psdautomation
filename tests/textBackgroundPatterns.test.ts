import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import { emptyDesign, textLayer, validateDesign, vectorLayer } from "../shared/design";
import { backgroundPatternLayer } from "../shared/render";
import { patternColourFor } from "../shared/recolor";
import type { GarmentProfile } from "../shared/types";

function profile(): GarmentProfile {
  const base = emptyProfile({ name: "Jersey", categoryId: "custom" });
  const part = (id: string, i: number) => ({ id, name: id, enabled: true, required: true, sortOrder: i, photoshopLayer: id, layerKind: "group" as const, offsetX: 0, offsetY: 0, scaleMode: "stretch" as const, clippingMask: true, visibleInOutput: true });
  return { ...base, id: "prf_1", parts: [part("front", 0)], sizes: [{ id: "s0", label: "M", description: "", enabled: true, sortOrder: 0, partDimensions: {} }], attributes: [] };
}

describe("patterns in text and backgrounds", () => {
  it("draws a background pattern as a whole-part rectangle over the background colour", () => {
    const pattern = { pattern: "stripes" as const, fill2: "#ffffff", patternScale: 0.1 };
    const l = backgroundPatternLayer(pattern, "#1d4ed8");
    expect(l).toMatchObject({ kind: "shape", shape: "rect", x: 0, y: 0, w: 1, h: 1, pattern: "stripes", fill2: "#ffffff", opacity: 1 });
    // The colour is already painted underneath, so a pattern lays only its own lines.
    expect(l.fill).toBe("#00000000");
  });

  it("starts a background fade from the background colour, or from nothing over the preset", () => {
    expect(backgroundPatternLayer({ pattern: "gradient", fill2: "#000000" }, "#dc2626").fill).toBe("#dc2626");
    expect(backgroundPatternLayer({ pattern: "gradient", fill2: "#000000" }, null).fill).toBe("#00000000");
  });

  it("reuses the stand-in layer while nothing changes, so the drawn pixels stay cached", () => {
    const pattern = { pattern: "dots" as const, fill2: "#ffffff" };
    expect(backgroundPatternLayer(pattern, "#000000")).toBe(backgroundPatternLayer(pattern, "#000000"));
    expect(backgroundPatternLayer(pattern, "#ffffff")).not.toBe(backgroundPatternLayer(pattern, "#000000"));
  });

  it("flags a damaged library pattern on text and on a background, and accepts good ones", () => {
    const p = profile();
    const d = emptyDesign(p);
    const good = { pattern: "tile" as const, patternTile: { d: "M0 0L10 0L10 10Z", w: 10, h: 10 } };
    d.parts.front.backgroundPattern = good;
    d.parts.front.layers.push({ ...textLayer({ text: "TEAM" }), ...good });
    expect(validateDesign(d, p).map((i) => i.message).filter((m) => m.includes("pattern"))).toEqual([]);
    d.parts.front.backgroundPattern = { pattern: "tile" };
    d.parts.front.layers.push({ ...textLayer({ text: "23" }), pattern: "tile", name: "Number" });
    const messages = validateDesign(d, p).map((i) => i.message);
    expect(messages).toContain("The background pattern is damaged. Choose it again.");
    expect(messages.some((m) => m.includes('pattern on "Number"'))).toBe(true);
  });

  it("checks a pattern laid over an element (a background asset) too", () => {
    const p = profile();
    const d = emptyDesign(p);
    const art = { vw: 10, vh: 10, groups: [{ color: "#333333", original: "#333333", share: 1, d: "M0 0L10 0L10 10Z" }] };
    d.parts.front.layers.push({ ...vectorLayer(art, { name: "Charcoal texture" }), pattern: "tile", patternTile: { d: "M0 0L10 0L10 10Z", w: 10, h: 10 } });
    expect(validateDesign(d, p).map((i) => i.message).filter((m) => m.includes("pattern"))).toEqual([]);
    d.parts.front.layers.push({ ...vectorLayer(art, { name: "Splash" }), pattern: "tile" });
    expect(validateDesign(d, p).some((i) => i.message.includes('pattern on "Splash"'))).toBe(true);
  });

  it("starts a new pattern in a colour that shows on what it covers", () => {
    // White letters on a navy kit: navy lines.
    expect(patternColourFor("#ffffff", "#1e3a8a")).toBe("#1e3a8a");
    // White letters on a white kit: black lines, not invisible white ones.
    expect(patternColourFor("#ffffff", "#f8fafc")).toBe("#000000");
    // A dark background on its own: white lines.
    expect(patternColourFor("#0b1424", null)).toBe("#ffffff");
    // Hollow letters (no fill) take their cue from the part.
    expect(patternColourFor("#00000000", "#0b1424")).toBe("#ffffff");
  });
});
