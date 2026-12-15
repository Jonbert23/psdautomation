import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import { emptyDesign, isSvgPath, shapeLayer, validateDesign } from "../shared/design";
import { isDark, isPartTexture, libraryPattern, libraryPatternFor, libraryShape, PATTERN_GROUPS, PATTERNS, type PatternDef, SHAPE_GROUPS, type ShapeDef, SHAPES, seededRandom } from "../shared/elements";

// The library is empty for now, so the engine is tested with sample assets made here.
const STAR: ShapeDef = { id: "t-star", label: "Star", square: true, group: "Test", path: "M50 2 L61 38 L98 38 L68 60 L79 96 L50 74 L21 96 L32 60 L2 38 L39 38 Z" };
const BAND: ShapeDef = { id: "t-band", label: "Band", square: false, group: "Test", path: "M0 30 L100 30 L100 70 L0 70 Z", box: { x: 0, y: 0.5, w: 1, h: 0.14 } };
const STRIPES: PatternDef = { id: "t-stripes", label: "Stripes", category: "Test", tags: "lines", kind: "stripes", scale: 0.1, angle: 0 };
const DOT_FADE: PatternDef = { id: "t-dot-fade", label: "Dot fade", category: "Test", tags: "", kind: "dots", scale: 0.05, angle: 0, fade: { mode: "size", angle: 270 } };
const GLOW: PatternDef = { id: "t-glow", label: "Glow", category: "Test", tags: "", kind: "radial", scale: 0.5, angle: 0 };

describe("element library", () => {
  it("library entries are valid and unique (none yet)", () => {
    // Multi-colour artwork (uploaded elements) is drawn from its art; only plain shapes need an outline path.
    for (const s of SHAPES) if (!s.art) expect(isSvgPath(s.path), s.id).toBe(true);
    for (const s of SHAPES) if (s.art) expect(s.art.groups.length > 0 && s.art.groups.every((g) => g.d.length > 0), s.id).toBe(true);
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(SHAPES.length);
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
    for (const s of SHAPES) expect(SHAPE_GROUPS, s.id).toContain(s.group);
    for (const p of PATTERNS) expect(PATTERN_GROUPS, p.id).toContain(p.category);
  });

  it("square shapes stay square on a non-square panel", () => {
    const star = libraryShape(STAR, 0.75);
    // Panel is 0.75 as wide as tall: a 0.3 width fraction needs a 0.225 height fraction to be square.
    expect(star.h / star.w).toBeCloseTo(0.75);
    expect(star.sizing).toBe("keep");
    const band = libraryShape(BAND, 0.75);
    expect(band.w).toBe(1);
    expect(band.sizing).toBe("stretch");
  });

  it("patterns are see-through textures over the whole part", () => {
    const l = libraryPattern(STRIPES);
    expect([l.x, l.y, l.w, l.h]).toEqual([0, 0, 1, 1]);
    expect(l.fill).toBe("#00000000");
    expect(l.pattern).toBe("stripes");
    expect(l.patternId).toBe("t-stripes");
  });

  it("camo noise repeats exactly for the same layer (editor = export)", () => {
    const a = seededRandom("lyr_1");
    const b = seededRandom("lyr_1");
    const c = seededRandom("lyr_2");
    const seqA = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seqA);
    expect(c()).not.toBe(seqA[0]);
    expect(seqA.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it("flags a broken outline", () => {
    const p = { ...emptyProfile({ name: "T", categoryId: "custom" }), id: "p" };
    const d = emptyDesign(p);
    d.parts.x = { background: null, layers: [shapeLayer({ name: "Bad", shape: "path", path: "hello" })] };
    expect(validateDesign(d, p).some((i) => i.message.includes("broken outline"))).toBe(true);
    expect(isSvgPath("M0 0 L10 10 Z")).toBe(true);
    expect(isSvgPath("<script>")).toBe(false);
  });

  it("patterns contrast with the part they go on", () => {
    expect(libraryPatternFor(STRIPES, "#111827").fill2).toBe("#ffffff");
    expect(libraryPatternFor(STRIPES, "#f8fafc").fill2).toBe("#1c1917");
    // No colour on the part means the (usually light) preset shows, so use a dark texture.
    expect(libraryPatternFor(STRIPES, null).fill2).toBe("#1c1917");
    expect(isDark("#1d3a8a")).toBe(true);
    expect(isDark("#facc15")).toBe(false);
    expect(isPartTexture(libraryPatternFor(STRIPES, null))).toBe(true);
    expect(isPartTexture(libraryShape(STAR, 1))).toBe(false);
  });

  it("a preset's fade is copied onto the layer, and plain patterns have none", () => {
    const l = libraryPattern(DOT_FADE);
    expect(l.patternFade).toEqual(DOT_FADE.fade);
    // A copy, so editing a layer never changes the library.
    expect(l.patternFade).not.toBe(DOT_FADE.fade);
    expect(libraryPattern(STRIPES).patternFade).toBeUndefined();
  });

  it("glow fills show clearly over the part", () => {
    expect(libraryPatternFor(GLOW, "#111827").opacity).toBeGreaterThan(0.5);
  });

  it("a fade is full where it starts and gone where it ends", async () => {
    const { fadeStrength } = await import("../shared/render");
    // Fading up (270°): full at the bottom edge, nothing at the top, half way in the middle.
    expect(fadeStrength({ angle: 270 }, 50, 200, 100, 200)).toBeCloseTo(1);
    expect(fadeStrength({ angle: 270 }, 50, 0, 100, 200)).toBeCloseTo(0);
    expect(fadeStrength({ angle: 270 }, 50, 100, 100, 200)).toBeCloseTo(0.5);
    // Fading right (0°).
    expect(fadeStrength({ angle: 0 }, 0, 50, 100, 100)).toBeCloseTo(1);
    expect(fadeStrength({ angle: 0 }, 100, 50, 100, 100)).toBeCloseTo(0);
    expect(fadeStrength(undefined, 10, 10, 100, 100)).toBe(1);
  });
});
