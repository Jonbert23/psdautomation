import { describe, expect, it } from "vitest";
import { backdropIndex, isPartBackground, libraryBackground } from "../shared/elements";
import { applyImported, checkAdditions, emptyImportedLibrary, normalizeImported } from "../shared/importedLibrary";
import { colourKey, combineElements, elementCards } from "../shared/vectorImport/combine";
import { extractDesign } from "../shared/vectorImport/extract";
import { boxOf, parseD, splitPieces, subArea, windClockwise } from "../shared/vectorImport/geom";
import { readDesignFile } from "../shared/vectorImport/read";
import { artToSvg, nodesToSvg } from "../shared/vectorImport/svgOut";
import { designToTemplate, elementToBackground, elementToShape, patternToDef, planTemplateLayers } from "../shared/vectorImport/toLibrary";
import { hex, type VGroup, type VNode, type VPath } from "../shared/vectorImport/types";

const enc = (s: string) => new TextEncoder().encode(s);
const paths = (nodes: VNode[]): VPath[] => nodes.flatMap((n) => (n.kind === "path" ? [n] : paths(n.children)));

describe("geometry", () => {
  it("measures boxes and areas of absolute path data", () => {
    const d = "M10 10 L30 10 L30 20 L10 20 Z";
    expect(boxOf(d)).toMatchObject({ x0: 10, y0: 10, x1: 30, y1: 20 });
    expect(Math.abs(subArea(parseD(d)[0]))).toBeCloseTo(200);
  });

  it("turns a path clockwise by its biggest outline, holes keeping the opposite direction", () => {
    const ccwRing = "M0 0 L0 10 L10 10 L10 0 Z M3 3 L7 3 L7 7 L3 7 Z";
    const [outer, hole] = parseD(windClockwise(ccwRing)).map((s) => Math.sign(subArea(s)));
    expect(outer).toBeGreaterThan(0);
    expect(hole).toBe(-outer);
    const cw = "M0 0 L10 0 L10 10 L0 10 Z";
    expect(windClockwise(cw)).toBe(cw);
  });

  it("splits a compound path into outlines, keeping each hole with its outline", () => {
    const ring = "M0 0 L10 0 L10 10 L0 10 Z M3 3 L7 3 L7 7 L3 7 Z";
    const dot = "M20 0 L24 0 L24 4 L20 4 Z";
    const pieces = splitPieces(`${ring} ${dot}`, true);
    expect(pieces).toHaveLength(2);
    expect(parseD(pieces[0])).toHaveLength(2);
  });
});

describe("SVG reader", () => {
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 300" width="200" height="300">
  <defs>
    <style>.gold { fill: #d4a017 }</style>
    <path id="tri" d="M0 0 L10 0 L5 8 Z"/>
    <clipPath id="c"><rect x="0" y="0" width="100" height="100"/></clipPath>
  </defs>
  <g id="Background"><rect width="200" height="300" fill="#111111"/></g>
  <g id="Stripes" transform="translate(10 20)">
    <rect class="gold" x="0" y="0" width="50" height="10"/>
    <circle cx="100" cy="100" r="20" fill="rgb(0, 102, 204)" fill-opacity="0.5"/>
    <use xlink:href="#tri" x="40" y="40" fill="#ffffff"/>
    <g clip-path="url(#c)"><path d="M0 0h20v20h-20z" fill-rule="evenodd" fill="#ff0000"/></g>
  </g>
  <text x="10" y="10">TEAM</text>
</svg>`;
  const doc = readDesignFile("kit.svg", enc(svg));

  it("reads the artboard and top-level groups as layers", () => {
    expect(doc.format).toBe("svg");
    expect([doc.width, doc.height]).toEqual([200, 300]);
    expect(doc.layers.map((l) => l.name)).toEqual(["Background", "Stripes"]);
  });

  it("resolves CSS classes, colours, opacity, transforms, uses, clips and fill rules", () => {
    const [bg, stripes] = doc.layers as VGroup[];
    const fillOf = (p: VPath) => (p.fill ? hex(p.fill) : null);
    expect(fillOf(paths(bg.children)[0])).toBe("#111111");
    const ps = paths(stripes.children);
    const gold = ps.find((p) => fillOf(p) === "#d4a017")!;
    expect(boxOf(gold.d)).toMatchObject({ x0: 10, y0: 20, x1: 60, y1: 30 });
    const circle = ps.find((p) => fillOf(p) === "#0066cc")!;
    expect(circle.opacity).toBeCloseTo(0.5);
    expect(boxOf(circle.d).x0).toBeCloseTo(90, 0);
    const tri = ps.find((p) => fillOf(p) === "#ffffff")!;
    expect(boxOf(tri.d)).toMatchObject({ x0: 50, y0: 60 });
    expect(ps.find((p) => fillOf(p) === "#ff0000")!.evenOdd).toBe(true);
    expect(JSON.stringify(stripes)).toContain('"clip"');
  });

  it("notes what it leaves out", () => {
    expect(doc.notes.join(" ")).toMatch(/text/i);
  });

  it("writes back to SVG", () => {
    const out = nodesToSvg(doc.layers, doc.width, doc.height);
    expect(out).toMatch(/^<svg/);
    expect(out).toContain("#d4a017");
  });
});

describe("CorelDRAW EPS reader", () => {
  const eps = [
    "%!PS-Adobe-3.0 EPSF-3.0",
    "%%Creator: CorelDRAW",
    "%%BoundingBox: 0 0 100 200",
    "%%Page: 1 1",
    "%%BoundingBox: 0 0 100 200",
    "@rax %Note: Object",
    "/$fm 1 def",
    "1.0 0.0 0.0 @c",
    "0 0 1 0 0 create_rgb_color set_solid_fill",
    "0 0 m 100 0 L 100 50 L 0 50 L @c F",
    "@rax %Note: Object",
    "/$fm 0 def",
    "0 0 1 0 0 create_rgb_color set_solid_fill",
    "10 100 m 90 100 L 90 190 L 10 190 L @c 30 120 m 70 120 L 70 170 L 30 170 L @c F",
    "%%PageTrailer",
  ].join("\n");

  it("reads objects, colours, flipped coordinates and the fill rule", () => {
    const doc = readDesignFile("tribal.eps", enc(eps));
    expect(doc.format).toBe("corel-eps");
    expect([doc.width, doc.height]).toEqual([100, 200]);
    const [band, ring] = paths(doc.layers);
    expect(band.evenOdd).toBe(false);
    expect(ring.evenOdd).toBe(true);
    // PostScript y grows up; the document's grows down.
    expect(boxOf(band.d)).toMatchObject({ y0: 150, y1: 200 });
  });

  it("refuses EPS files from other apps with a clear message", () => {
    expect(() => readDesignFile("x.eps", enc("%!PS-Adobe-3.0 EPSF-3.0\n%%Creator: Other\n"))).toThrow(/Illustrator or CorelDRAW/);
    expect(() => readDesignFile("x.pdf", enc(""))).toThrow(/EPS or SVG/);
  });
});

describe("extraction", () => {
  // A dark panel, one big two-colour emblem, and a grid of 8×8 = 64 dots.
  const dots = Array.from({ length: 64 }, (_, i) => {
    const x = 210 + (i % 8) * 20;
    const y = 20 + Math.floor(i / 8) * 20;
    return `<rect x="${x}" y="${y}" width="6" height="6" fill="#ffffff"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">
    <g id="Base"><rect width="400" height="600" fill="#1c1917"/></g>
    <g id="Emblem">
      <g><path d="M20 300 L180 300 L100 450 Z" fill="#c2410c"/><path d="M60 320 L140 320 L100 400 Z" fill="#facc15"/></g>
    </g>
    <g id="Dots">${dots}</g>
  </svg>`;
  const ex = extractDesign(readDesignFile("demo.svg", enc(svg)));

  it("keeps the whole design and its main colours", () => {
    expect(ex.width).toBe(400);
    expect(ex.design.groups.length).toBeGreaterThan(0);
    expect(ex.colors[0]).toBe("#1c1917");
    expect(artToSvg(ex.design)).toContain("#c2410c");
  });

  it("finds the emblem as an element, leaving out the full-panel background", () => {
    const emblem = ex.elements.find((e) => e.colors.includes("#c2410c"));
    expect(emblem).toBeDefined();
    expect(emblem!.colors).toContain("#facc15");
    expect(ex.elements.some((e) => e.box.w > 0.98 && e.box.h > 0.98)).toBe(false);
  });

  it("finds the repeated dots as a pattern with their spacing", () => {
    expect(ex.patterns).toHaveLength(1);
    const p = ex.patterns[0];
    expect(p.source).toBe("repeat");
    expect(p.repeats).toBeGreaterThanOrEqual(20);
    expect(p.tile.w).toBeCloseTo(20, 0);
    expect(p.color).toBe("#ffffff");
  });

  it("turns picks into library entries and a whole-panel template", () => {
    const el = ex.elements.find((e) => e.colors.includes("#c2410c"))!;
    const shape = elementToShape(el, { id: "ielm-1", label: "Emblem", group: "My elements" });
    expect(shape.group).toBe("My elements");
    expect(shape.art ? shape.art.groups.every((g) => g.original === g.color) : !!shape.path).toBe(true);

    const pat = patternToDef(ex.patterns[0], { id: "ipat-1", label: "Dots", category: "My patterns" }, ex);
    expect(pat.kind).toBe("tile");
    expect(pat.scale).toBeCloseTo(20 / 400, 2);

    const tpl = designToTemplate(ex, { id: "itpl-1", name: "Demo", group: "My designs", lettering: true });
    const front = tpl.snapshot!.front;
    const art = front.layers.find((l) => l.kind === "vector");
    expect(art).toMatchObject({ x: 0, y: 0, w: 1, h: 1, fit: "stretch" });
    expect(tpl.snapshot!.back.layers.find((l) => l.kind === "vector")).toMatchObject({ flipX: true });
    expect(tpl.snapshot!.other.layers.find((l) => l.kind === "vector")).toMatchObject({ fit: "cover" });
    expect(front.layers.some((l) => l.kind === "text")).toBe(true);
    expect(designToTemplate(ex, { id: "itpl-2", name: "Plain", group: "My designs", lettering: false }).snapshot!.front.layers.some((l) => l.kind === "text")).toBe(false);
  });
});

describe("combining elements (in the review)", () => {
  // Every shape a different size, so none of them count as copies of another.
  const shape = (i: number, fill: string) => {
    const x = 10 + (i % 6) * 60;
    const y = 10 + Math.floor(i / 6) * 60;
    return `<g><rect x="${x}" y="${y}" width="${20 + i}" height="20" fill="${fill}"/><rect x="${x + 5}" y="${y + 25}" width="8" height="${8 + i}" fill="${fill}"/></g>`;
  };
  const file = (n: number) => {
    const shapes = Array.from({ length: n }, (_, i) => shape(i, i % 2 ? "#ff0000" : "#0000ff")).join("");
    return extractDesign(readDesignFile("x.svg", enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><g id="L">${shapes}</g></svg>`)));
  };

  it("leaves the file's pieces apart: combining is the admin's choice", () => {
    const ex = file(14);
    expect(ex.elements.length).toBe(14);
    expect(ex.elements.some((e) => e.members)).toBe(false);
  });

  it("shows one card per colour when combining, and every piece on its own when not", () => {
    const ex = file(14);
    expect(elementCards(ex.elements, false, new Set())).toHaveLength(14);
    const cards = elementCards(ex.elements, true, new Set());
    expect(cards.map((c) => c.members.length).sort()).toEqual([7, 7]);
    expect(new Set(cards.map((c) => colourKey(c.members[0]))).size).toBe(2);
  });

  it("keeps pieces taken out on their own, and a colour down to one piece is just that piece", () => {
    const ex = file(14);
    const blue = ex.elements.filter((e) => e.colors[0] === "#0000ff");
    const out = new Set([blue[0].id, blue[1].id]);
    const cards = elementCards(ex.elements, true, out);
    expect(cards).toHaveLength(4);
    expect(cards.find((c) => c.id === blue[0].id)?.members).toEqual([blue[0]]);
    const allButOne = new Set(blue.slice(1).map((e) => e.id));
    const single = elementCards(ex.elements, true, allButOne).find((c) => c.members[0] === blue[0]);
    expect(single?.id).toBe(blue[0].id);
  });

  it("combines pieces in place, as one recolourable outline when they are flat", () => {
    const ex = file(14);
    const red = ex.elements.filter((e) => e.colors[0] === "#ff0000");
    const el = combineElements(red, ex, "mix:red", "Red group");
    expect(el.members).toEqual(red.map((e) => e.id));
    expect(el.colors).toEqual(["#ff0000"]);
    // Spans from the leftmost to the rightmost red piece.
    expect(el.box.x).toBeCloseTo(Math.min(...red.map((e) => e.box.x)), 5);
    expect(el.box.x + el.box.w).toBeCloseTo(Math.max(...red.map((e) => e.box.x + e.box.w)), 5);
    if (el.path) expect(boxOf(el.path).x1).toBeLessThanOrEqual(100.01);
    else expect(el.art.groups.length).toBeGreaterThan(0);
    // Saving it puts every piece in the shape.
    const shape = elementToShape(el, { id: "ielm-r", label: "Red group", group: "My elements" });
    expect(parseD(shape.path || shape.art!.groups.map((g) => g.d).join(" ")).length).toBeGreaterThanOrEqual(red.length * 2);
  });

  it("combines multi-colour pieces as artwork", () => {
    const ex = extractDesign(
      readDesignFile(
        "m.svg",
        enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><g id="L">
          <g><rect x="10" y="10" width="40" height="40" fill="#ff0000"/><rect x="20" y="20" width="10" height="${12}" fill="#ffffff"/></g>
          <g><rect x="200" y="300" width="60" height="30" fill="#ff0000"/><rect x="210" y="305" width="14" height="9" fill="#ffffff"/></g>
        </g></svg>`),
      ),
    );
    const el = combineElements(ex.elements, ex, "mix:rw", "Badges");
    expect(el.path).toBeUndefined();
    expect(el.art.groups.map((g) => g.color).sort()).toEqual(["#ff0000", "#ffffff"]);
    expect(el.art.vw).toBeCloseTo(250, 0);
  });
});

describe("backgrounds", () => {
  // A one-colour texture, as drawing apps save one: a group of brush strokes, each a path of many irregular specks,
  // across the lower two thirds of the panel (more than half of it). And a small emblem.
  const speck = (i: number) => {
    const x = 20 + ((i * 97) % 340);
    const y = 180 + ((i * 53) % 390);
    return `M${x} ${y} l${6 + (i % 7)} ${i % 3} l-${2 + (i % 4)} ${5 + (i % 5)} z`;
  };
  const strokes = Array.from({ length: 6 }, (_, k) => `<path d="${Array.from({ length: 20 }, (_, j) => speck(k * 20 + j)).join(" ")}" fill="#333333"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">
    <g id="Texture"><g>${strokes}</g></g>
    <g id="Emblem"><path d="M150 40 L250 40 L200 140 Z" fill="#c2410c"/><path d="M180 50 L220 50 L200 90 Z" fill="#ffffff"/></g>
  </svg>`;
  const ex = extractDesign(readDesignFile("bg.svg", enc(svg)));
  const texture = ex.elements.find((e) => e.colors[0] === "#333333")!;

  it("suggests big one-colour textures as backgrounds, and nothing else", () => {
    expect(texture.suggest).toBe("background");
    expect(ex.elements.find((e) => e.colors.includes("#c2410c"))!.suggest).toBeUndefined();
  });

  it("keeps a background where it sat in the design, over the whole artboard", () => {
    const bg = elementToBackground(texture, { id: "ibkg-1", label: "Grunge", group: "My backgrounds" }, ex);
    expect(bg.art).toMatchObject({ vw: 400, vh: 600 });
    const box = boxOf(bg.art.groups.map((g) => g.d).join(" "));
    expect(box.x0).toBeCloseTo(20, 0);
    expect(box.y0).toBeCloseTo(180, 0);
    expect(bg.art.groups.every((g) => g.original === g.color)).toBe(true);
    const layer = libraryBackground(bg);
    expect(layer).toMatchObject({ kind: "vector", x: 0, y: 0, w: 1, h: 1, fit: "stretch" });
    expect(isPartBackground(layer)).toBe(true);
  });

  it("goes above the part's backgrounds and textures, below everything else", () => {
    const full = { x: 0, y: 0, w: 1, h: 1 };
    const layers = [
      { kind: "vector", ...full },
      { kind: "shape", pattern: "tile", ...full },
      { kind: "text", x: 0.2, y: 0.2, w: 0.5, h: 0.1 },
      { kind: "vector", ...full },
    ];
    expect(backdropIndex(layers)).toBe(2);
    expect(backdropIndex([])).toBe(0);
    expect(backdropIndex([{ kind: "vector", x: 0.3, y: 0.3, w: 0.4, h: 0.3 }])).toBe(0);
  });

  it("is stored with the library, and older stored files still load", () => {
    const bg = elementToBackground(texture, { id: "ibkg-1", label: "Grunge", group: "My backgrounds" }, ex);
    checkAdditions({ backgrounds: [bg] });
    expect(() => checkAdditions({ backgrounds: [{ ...bg, art: { vw: 0, vh: 0, groups: [] } }] })).toThrow(/broken artwork/);
    const lib = applyImported(emptyImportedLibrary(), { backgrounds: [bg] });
    expect(lib.backgrounds.map((b) => b.id)).toEqual(["ibkg-1"]);
    expect(applyImported(lib, {}, { backgrounds: ["ibkg-1"] }).backgrounds).toEqual([]);
    expect(normalizeImported({ shapes: [], patterns: [], templates: [] } as never).backgrounds).toEqual([]);
  });
});

describe("template layers", () => {
  // Bottom to top: background, red A, blue B, red C (over B), white D away from everything.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><g id="L">
    <rect width="400" height="600" fill="#111111"/>
    <g><rect x="20" y="20" width="100" height="100" fill="#ff0000"/><rect x="30" y="30" width="20" height="20" fill="#ff0000"/></g>
    <g><rect x="60" y="60" width="120" height="120" fill="#0000ff"/><rect x="70" y="70" width="20" height="20" fill="#0000ff"/></g>
    <g><rect x="150" y="150" width="60" height="60" fill="#ff0000"/><rect x="160" y="160" width="10" height="10" fill="#ff0000"/></g>
    <g><rect x="300" y="450" width="50" height="50" fill="#ffffff"/><rect x="310" y="460" width="10" height="10" fill="#ffffff"/></g>
  </g></svg>`;
  const ex = extractDesign(readDesignFile("t.svg", enc(svg)));
  const own = (o: string | null) => (o ? ex.elements.find((e) => e.id === o)! : null);

  it("cuts the design into runs, each owned by one element, that together are the design", () => {
    expect(ex.parts.flatMap((p) => p.groups)).toEqual(ex.design.groups);
    expect(ex.parts[0].owner).toBeNull(); // the background colour belongs to no element
    expect(ex.parts.slice(1).map((p) => own(p.owner)!.colors[0])).toEqual(["#ff0000", "#0000ff", "#ff0000", "#ffffff"]);
  });

  it("gives each card a layer, in the file's stacking, splitting a card only where something lies between", () => {
    // Combined by colour: red A and red C are one card, but blue B overlaps C and lies between them.
    const byColour = (o: string | null) => (o ? { key: own(o)!.colors[0], name: own(o)!.colors[0] } : { key: "", name: "Other details" });
    const layers = planTemplateLayers(ex.parts, byColour);
    expect(layers.map((l) => l.name)).toEqual(["Other details", "#ff0000", "#0000ff", "#ff0000 (2)", "#ffffff"]);
    // Every group is kept, once.
    expect(layers.flatMap((l) => l.groups).length).toBe(ex.design.groups.length);
  });

  it("joins a card's runs when nothing between them overlaps", () => {
    // White D and red A as one card: D overlaps neither B nor C, so it joins A's layer.
    const pair = (o: string | null) => {
      if (!o) return { key: "", name: "Other details" };
      const c = own(o)!.colors[0];
      return c === "#ffffff" || (c === "#ff0000" && own(o)!.box.x < 0.2) ? { key: "AD", name: "A+D" } : { key: o, name: c };
    };
    expect(planTemplateLayers(ex.parts, pair).map((l) => l.name)).toEqual(["Other details", "A+D", "#0000ff", "#ff0000"]);
  });

  it("builds the template with those layers on every part, lettering on top", () => {
    const layers = planTemplateLayers(ex.parts, (o) => (o ? { key: o, name: o } : { key: "", name: "Other details" }));
    const tpl = designToTemplate(ex, { id: "itpl-l", name: "Layered", group: "My designs", lettering: true, layers });
    for (const part of [tpl.snapshot!.front, tpl.snapshot!.back, tpl.snapshot!.other]) {
      const art = part.layers.filter((l) => l.kind === "vector");
      expect(art.map((l) => l.name)).toEqual(layers.map((l) => l.name));
      // Artwork first (bottom), then whatever lettering the part gets (sleeves get none).
      expect(part.layers.slice(0, art.length).every((l) => l.kind === "vector")).toBe(true);
    }
    expect(tpl.snapshot!.front.layers[tpl.snapshot!.front.layers.length - 1].kind).toBe("text");
    expect(tpl.snapshot!.back.layers.filter((l) => l.kind === "vector").every((l) => l.flipX)).toBe(true);
    // Without layers it is still one.
    expect(designToTemplate(ex, { id: "itpl-o", name: "One", group: "My designs", lettering: false }).snapshot!.front.layers).toHaveLength(1);
  });
});

describe("imported library", () => {
  it("adds, replaces by id and removes entries", () => {
    const shape = { id: "ielm-1", label: "A", group: "My elements", path: "M0 0 L1 0 L1 1 Z", square: true };
    let lib = applyImported(emptyImportedLibrary(), { shapes: [shape] });
    expect(lib.shapes).toHaveLength(1);
    lib = applyImported(lib, { shapes: [{ ...shape, label: "B" }] });
    expect(lib.shapes.map((s) => s.label)).toEqual(["B"]);
    lib = applyImported(lib, {}, { shapes: ["ielm-1"] });
    expect(lib.shapes).toHaveLength(0);
  });

  it("rejects malformed additions", () => {
    expect(() => checkAdditions({ shapes: [{ id: "", label: "x" } as never] })).toThrow();
  });
});

// The real sample files, when they are on this computer (they are not part of the project). Node's modules come
// through getBuiltinModule: the Electron renderer plugin rewrites `node:fs` imports for the browser build.
type Fs = { existsSync(p: string): boolean; readFileSync(p: string): Uint8Array };
const { existsSync, readFileSync } = (process as unknown as { getBuiltinModule(m: string): unknown }).getBuiltinModule("fs") as Fs;
const { homedir } = (process as unknown as { getBuiltinModule(m: string): { homedir(): string } }).getBuiltinModule("os");
const join = (...p: string[]) => p.join("/");
const SAMPLES = ["Design 01.eps", "Design 02.eps", "Design 27.eps", "Polynesian Design 19.eps"].map((f) => join(homedir(), "Downloads", f));
describe.skipIf(!SAMPLES.every(existsSync))("sample EPS files", () => {
  const read = (i: number) => {
    const file = SAMPLES[i];
    return extractDesign(readDesignFile(file, new Uint8Array(readFileSync(file))));
  };

  it("Design 01 (Illustrator): layers, hidden logo, halftone repeat", () => {
    const ex = read(0);
    expect(ex.format).toBe("illustrator-eps");
    expect(ex.layers[0].hidden).toBeGreaterThan(0);
    expect(ex.elements.some((e) => e.hidden)).toBe(true);
    expect(ex.patterns.some((p) => p.source === "repeat" && p.repeats > 1000)).toBe(true);
  }, 30000);

  it("Design 02 (Illustrator): the saved pattern swatch", () => {
    const ex = read(1);
    expect(ex.patterns.some((p) => p.source === "swatch")).toBe(true);
    expect(ex.elements.length).toBeGreaterThan(0);
  }, 30000);

  it("Design 27 (CorelDRAW): its pieces combine into a few colour groups and stay small", () => {
    const ex = read(2);
    expect(ex.elements.length).toBeGreaterThan(10);
    expect(elementCards(ex.elements, true, new Set()).length).toBeLessThanOrEqual(10);
    expect(JSON.stringify(ex.elements).length).toBeLessThan(2_000_000);
  }, 30000);

  it("Polynesian Design 19 (CorelDRAW): 38 tribal pieces, one combined card per colour", () => {
    const ex = read(3);
    expect(ex.format).toBe("corel-eps");
    expect(ex.elements).toHaveLength(38);
    const cards = elementCards(ex.elements, true, new Set());
    expect(cards.map((c) => c.members.length).sort((a, b) => b - a)).toEqual([20, 14, 3, 1]);
    // The grunge texture (20 pieces of dark grey), combined, is offered as a background.
    const grunge = cards.find((c) => c.members[0].colors[0] === "#333333")!;
    expect(combineElements(grunge.members, ex, grunge.id, "Grunge").suggest).toBe("background");
  }, 30000);
});
