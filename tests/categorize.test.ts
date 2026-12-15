import { describe, expect, it } from "vitest";
import { extractDesign } from "../shared/vectorImport/extract";
import { readDesignFile } from "../shared/vectorImport/read";
import { elementFamily, patternFamily } from "../shared/vectorImport/categorize";

const enc = (s: string) => new TextEncoder().encode(s);
const extract = (body: string) =>
  extractDesign(readDesignFile("t.svg", enc(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" fill="#111111"/>${body}</svg>`)));
const only = (body: string) => elementFamily(extract(body).elements[0]);

describe("import categories", () => {
  it("names pieces by what they are", () => {
    // A thin curved blade.
    expect(only(`<path d="M60 420 C140 300 220 200 330 60 C250 220 170 330 70 425 Z" fill="#e74c3c"/>`)).toBe("Blades & swooshes");
    // Hexagons in a cluster.
    const hex = (x: number, y: number) => `M${x} ${y}l20 -12l20 12v24l-20 12l-20 -12Z`;
    expect(only(`<path d="${[0, 1, 2, 3].map((i) => hex(100 + i * 44, 200)).join(" ")}" fill="#888888"/>`)).toBe("Geometric");
    // A strip of tribal teeth.
    const teeth = Array.from({ length: 12 }, (_, i) => `M${40 + i * 26} 100l13 -30l13 30Z`).join(" ");
    expect(only(`<path d="${teeth}" fill="#d4a017"/>`)).toBe("Tribal & ornaments");
  });

  it("files swatches by their names", () => {
    const p = { id: "p", name: "10 dpi 40%", source: "swatch" as const, tile: { d: "M0 0h10v10h-10z", w: 20, h: 20 }, angle: 0, color: "#000000", repeats: 0 };
    expect(patternFamily(p)).toBe("Halftone & dots");
    expect(patternFamily({ ...p, name: "Honeycomb" })).toBe("Geometric");
    expect(patternFamily({ ...p, name: "Zebra" })).toBe("Organic & flow");
  });
});
