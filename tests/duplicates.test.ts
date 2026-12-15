import { describe, expect, it } from "vitest";
import { extractDesign } from "../shared/vectorImport/extract";
import { readDesignFile } from "../shared/vectorImport/read";
import { findElementInLibrary, findPatternInLibrary } from "../shared/vectorImport/duplicates";
import { elementToShape, patternToDef } from "../shared/vectorImport/toLibrary";

const enc = (s: string) => new TextEncoder().encode(s);
const read = (body: string) =>
  extractDesign(readDesignFile("t.svg", enc(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" fill="#111111"/>${body}</svg>`)));
const blade = `M60 420 C140 300 220 200 330 60 C250 220 170 330 70 425 Z`;

describe("uploads already in the library", () => {
  it("knows an element saved before, recoloured and moved", () => {
    const first = read(`<path d="${blade}" fill="#e74c3c"/>`).elements[0];
    const saved = [elementToShape(first, { id: "s1", label: "Red blade", group: "Blades & swooshes" })];
    const again = read(`<g transform="translate(-30 10)"><path d="${blade}" fill="#2980b9"/></g>`).elements[0];
    expect(findElementInLibrary(again, saved, [])?.label).toBe("Red blade");
  });

  it("does not match a different shape", () => {
    const first = read(`<path d="${blade}" fill="#e74c3c"/>`).elements[0];
    const saved = [elementToShape(first, { id: "s1", label: "Red blade", group: "g" })];
    const other = read(`<path d="M60 60 L340 60 L200 440 Z" fill="#e74c3c"/>`).elements[0];
    expect(findElementInLibrary(other, saved, [])).toBeNull();
  });

  it("knows a pattern tile whatever it is called", () => {
    const p = { id: "p", name: "Dots", source: "swatch" as const, tile: { d: "M5 2C6.7 2 8 3.3 8 5C8 6.7 6.7 8 5 8C3.3 8 2 6.7 2 5C2 3.3 3.3 2 5 2Z", w: 10, h: 10 }, angle: 0, color: "#000000", repeats: 0 };
    const saved = [patternToDef(p, { id: "x", label: "Dots", category: "Halftone & dots" }, { width: 400, height: 500 })];
    expect(findPatternInLibrary({ ...p, name: "Spots", color: "#ff0000" }, saved)?.label).toBe("Dots");
    expect(findPatternInLibrary({ ...p, tile: { d: "M0 0h10v3h-10z", w: 10, h: 10 } }, saved)).toBeNull();
  });
});
