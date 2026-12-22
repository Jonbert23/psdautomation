import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CORE_FONTS, DESIGN_FONTS, fontFamily, fontWeight, fontWeights } from "../shared/design";
import { FONT_CATALOG, FONT_CATEGORIES, catalogFontPath } from "../shared/fontCatalog";

const publicDir = path.resolve(__dirname, "..", "public");

describe("font catalogue", () => {
  it("keeps the original 15 ids and families exactly (saved designs use them)", () => {
    expect(CORE_FONTS.map((f) => [f.id, f.family])).toEqual([
      ["inter", "Inter"],
      ["oswald", "Oswald"],
      ["anton", "Anton"],
      ["bebas-neue", "Bebas Neue"],
      ["montserrat", "Montserrat"],
      ["russo-one", "Russo One"],
      ["orbitron", "Orbitron"],
      ["audiowide", "Audiowide"],
      ["black-ops-one", "Black Ops One"],
      ["teko", "Teko"],
      ["saira-stencil", "Saira Stencil One"],
      ["graduate", "Graduate"],
      ["pirata-one", "Pirata One"],
      ["permanent-marker", "Permanent Marker"],
      ["chakra-petch", "Chakra Petch"],
    ]);
    expect(DESIGN_FONTS.slice(0, 15)).toEqual(CORE_FONTS);
    expect(fontWeight("orbitron", 400)).toBe(700);
    expect(fontWeights("teko")).toEqual([500, 600, 700]);
  });

  it("has 400+ families with unique ids and family names", () => {
    expect(DESIGN_FONTS.length).toBeGreaterThanOrEqual(400);
    expect(new Set(DESIGN_FONTS.map((f) => f.id)).size).toBe(DESIGN_FONTS.length);
    expect(new Set(DESIGN_FONTS.map((f) => f.family.toLowerCase())).size).toBe(DESIGN_FONTS.length);
  });

  it("gives every font a known category, and every category some fonts", () => {
    const ids = new Set(FONT_CATEGORIES.map((c) => c.id));
    for (const f of DESIGN_FONTS) expect(ids.has(f.category), f.id).toBe(true);
    for (const c of FONT_CATEGORIES) expect(DESIGN_FONTS.some((f) => f.category === c.id), c.id).toBe(true);
  });

  it("has a valid woff2 file on disk for every catalogue weight", () => {
    for (const f of FONT_CATALOG) {
      expect(f.weights.length, f.id).toBeGreaterThan(0);
      expect(f.weights.length, f.id).toBeLessThanOrEqual(4);
      expect([...f.weights].sort((a, b) => a - b), f.id).toEqual(f.weights);
      for (const w of f.weights) {
        expect(w % 100 === 0 && w >= 100 && w <= 900, `${f.id} ${w}`).toBe(true);
        const file = path.join(publicDir, catalogFontPath(f.id, w));
        expect(fs.existsSync(file), file).toBe(true);
        const head = Buffer.alloc(4);
        const fd = fs.openSync(file, "r");
        fs.readSync(fd, head, 0, 4, 0);
        fs.closeSync(fd);
        expect(head.toString("latin1"), file).toBe("wOF2");
      }
    }
  });

  it("lists every family in the licences file", () => {
    const licences = fs.readFileSync(path.join(publicDir, "fonts", "LICENSES.md"), "utf8");
    for (const f of DESIGN_FONTS) expect(licences.includes(`| ${f.family}`), f.family).toBe(true);
  });

  it("falls back to Inter for an unknown id", () => {
    expect(fontFamily("no-such-font")).toBe("Inter");
    expect(fontWeight("no-such-font", 700)).toBe(400);
    expect(fontWeights("no-such-font")).toEqual([400, 600, 700, 800]);
  });
});
