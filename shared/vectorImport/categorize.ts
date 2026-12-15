import { mapD, parseD, subArea, subBox, type Pt, type Seg } from "./geom";
import type { ElementCandidate, Extraction, PatternCandidate } from "./extract";
import { styleTraits } from "./styleName";

/**
 * Where an imported piece goes in the library, by what it is: the same families the built-in library uses
 * ("Blades & swooshes", "Brush & grunge"…), plus a few only imports need ("Halftone & dots"). Measured from the
 * drawing, so a file's own layer names ("Layer 1", "Group 4") never decide it.
 */

export const ELEMENT_FAMILIES = [
  "Blades & swooshes",
  "Spikes & flames",
  "Side panels & frames",
  "Splits & sashes",
  "Marks & ornaments",
  "Tribal & ornaments",
  "Shards & claws",
  "HUD & tech",
  "Brush & grunge",
  "Halftone & dots",
  "Organic & flow",
  "Geometric",
] as const;
export type ElementFamily = (typeof ELEMENT_FAMILIES)[number];

export const PATTERN_FAMILIES = ["Halftone & dots", "Geometric", "Brush & grunge", "Organic & flow", "Esports textures"] as const;

export const TEMPLATE_FAMILIES = [
  "Blades & claws",
  "Yokes & armour",
  "Sashes & splits",
  "Tech & HUD",
  "Grunge & texture",
  "Organic & flow",
  "Tribal & ornament",
  "Geometric",
] as const;

type Art = { vw: number; vh: number; groups: { color: string; d: string; stroke?: number; at?: [number, number][]; opacity?: number }[] };

/** An element's drawing (flat shapes are stored as a 0–100 outline). */
export function artOf(el: ElementCandidate): Art {
  if (!el.path) return el.art;
  // Back to its true proportions, so circles measure round and blades measure thin.
  const { vw, vh } = el.art.vw > 0 && el.art.vh > 0 ? el.art : { vw: 100, vh: 100 };
  return { vw, vh, groups: [{ color: el.colors[0] ?? "#000000", d: mapD(el.path, (x, y) => [(x / 100) * vw, (y / 100) * vh]) }] };
}

/** A segment that draws a straight line: a line, or a curve whose handles lie on it (Illustrator saves many so). */
function straight(q: Seg, from: Pt): boolean {
  if (q.t === "L") return true;
  const dx = q.p[0] - from[0];
  const dy = q.p[1] - from[1];
  const len = Math.hypot(dx, dy);
  if (!len) return true;
  const off = (c: Pt) => Math.abs((c[0] - from[0]) * dy - (c[1] - from[1]) * dx) / len;
  return off(q.c1) < len * 0.02 && off(q.c2) < len * 0.02;
}

/** Shape measures of a drawing, in its own frame. */
function measure(art: Art) {
  let subs = 0;
  let segs = 0;
  let curves = 0;
  let lines = 0;
  let square = 0;
  let area = 0;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  /** Pieces that are triangles (tribal teeth), straight-sided polygons (hexagons, stars) and round dots. */
  let triangles = 0;
  let polygons = 0;
  let dots = 0;
  for (const g of art.groups)
    for (const s of parseD(g.d)) {
      subs++;
      {
        const b = subBox(s);
        const bw = b.x1 - b.x0;
        const bh = b.y1 - b.y0;
        const aspect = Math.max(bw, bh) / Math.max(1e-6, Math.min(bw, bh));
        const n = s.segs.filter((q) => !(q.p[0] === s.start[0] && q.p[1] === s.start[1])).length + 1;
        let from = s.start;
        let bent = 0;
        for (const q of s.segs) {
          if (!straight(q, from)) bent++;
          from = q.p;
        }
        const lined = bent === 0;
        const round = s.segs.length >= 4 && bent >= s.segs.length * 0.75;
        const f = Math.abs(subArea(s)) / Math.max(1e-9, bw * bh);
        if (lined && n === 3) triangles++;
        else if (lined && n >= 4 && n <= 10 && aspect < 2) polygons++;
        if (round && aspect < 1.4 && f > 0.65 && f < 0.85) dots++;
      }
      area += Math.abs(subArea(s));
      const b = subBox(s);
      [x0, y0, x1, y1] = [Math.min(x0, b.x0), Math.min(y0, b.y0), Math.max(x1, b.x1), Math.max(y1, b.y1)];
      let [px, py] = s.start;
      for (const q of s.segs) {
        segs++;
        if (!straight(q, [px, py])) curves++;
        else {
          const len = Math.hypot(q.p[0] - px, q.p[1] - py);
          if (len > 0) {
            lines++;
            // Tech art keeps to right angles and 45° steps.
            const deg = ((Math.atan2(q.p[1] - py, q.p[0] - px) * 180) / Math.PI + 360) % 45;
            if (deg < 3 || deg > 42) square++;
          }
        }
        [px, py] = q.p;
      }
    }
  const bw = Math.max(1e-6, x1 - x0);
  const bh = Math.max(1e-6, y1 - y0);
  return {
    subs,
    curvy: segs ? curves / segs : 0,
    square: lines ? square / lines : 0,
    fill: Number.isFinite(x0) ? area / (bw * bh) : 0,
    stroked: art.groups.length > 0 && art.groups.every((g) => g.stroke),
    triangles,
    polygons,
    dots,
    segsPerSub: subs ? segs / subs : 0,
    traits: styleTraits({ ...art, vw: bw, vh: bh }),
  };
}

/** The family of one element or background, from its drawing and where it sits on the panel. */
export function elementFamily(el: ElementCandidate): ElementFamily {
  const m = measure(artOf(el));
  const t = m.traits;
  const { x, y, w, h } = el.box;
  if (m.stroked || (t.lines >= 8 && t.lines >= t.specks / 4)) return m.curvy >= 0.3 ? "Blades & swooshes" : "HUD & tech";
  if ((t.dots >= 12 && t.dots >= t.specks) || (m.subs >= 6 && m.dots >= m.subs * 0.7)) return "Halftone & dots";
  // Rows of small triangles: tribal bands and motifs.
  if (m.subs >= 8 && m.triangles >= 6 && m.triangles >= m.subs * 0.2) return "Tribal & ornaments";
  // Hexagons, stars, diamonds: straight-sided polygons.
  if (m.subs >= 1 && m.polygons >= Math.max(1, m.subs * 0.5) && m.curvy < 0.1 && m.square < 0.75) return "Geometric";
  if (t.specks >= 40 && t.specks >= m.subs * 0.6) return "Brush & grunge";
  if (t.splashes >= 0.05 && t.splashes >= t.shards) return "Brush & grunge";
  // Ragged edges of many short straight steps: brush strokes.
  if (m.segsPerSub >= 40 && m.curvy < 0.3 && m.fill < 0.6) return "Brush & grunge";
  // Right angles and 45° steps, no curves: circuit lines, HUD frames.
  if (m.curvy < 0.15 && m.square >= 0.75 && m.subs >= 2) return "HUD & tech";
  // A small, detailed, many-coloured piece: a crest, a tribal motif.
  if (el.colors.length >= 2 && m.subs >= 6 && Math.max(w, h) < 0.45) return "Marks & ornaments";
  // Down one side of the body, or across the top.
  const side = h >= 0.5 && w <= 0.4 && (x <= 0.12 || x + w >= 0.88);
  const yoke = w >= 0.8 && y <= 0.1 && h <= 0.45;
  if ((side || yoke) && m.fill >= 0.3) return "Side panels & frames";
  // A band across the body, corner to corner.
  if (w >= 0.7 && h >= 0.3 && m.fill < 0.6 && m.subs <= 4 && !yoke) return "Splits & sashes";
  // Many points in a row: spikes, flames.
  if (m.subs === 1 && m.curvy < 0.6 && el.path && countPoints(el.path) >= 5) return "Spikes & flames";
  if (m.subs <= 3 && m.fill < 0.35 && m.curvy >= 0.4) return "Blades & swooshes";
  if (t.shards >= 0.05 && m.curvy < 0.4) return "Shards & claws";
  if (m.subs >= 6 && m.fill < 0.5 && m.curvy >= 0.3) return "Marks & ornaments";
  return m.curvy >= 0.45 ? "Organic & flow" : "Geometric";
}

/** Sharp outward tips along an outline: where the path turns back on itself by more than 120°. */
function countPoints(d: string): number {
  let tips = 0;
  for (const s of parseD(d)) {
    const pts = [s.start, ...s.segs.map((q) => q.p)];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]];
      const b = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]];
      const la = Math.hypot(a[0], a[1]);
      const lb = Math.hypot(b[0], b[1]);
      if (!la || !lb) continue;
      if ((a[0] * b[0] + a[1] * b[1]) / (la * lb) < -0.5) tips++;
    }
  }
  return tips;
}

const PATTERN_WORDS: [RegExp, (typeof PATTERN_FAMILIES)[number]][] = [
  [/\b(\d+\s*dpi|halftone|dots?|polka|screen)\b/i, "Halftone & dots"],
  [/\b(grunge|brush|noise|scratch|distress|speck|spatter|rough)/i, "Brush & grunge"],
  [/\b(check|harlequin|diamond|honeycomb|hex|parquet|grid|stripe|chevron|triang|square|cube|brick|plaid|tartan|argyle|zig)/i, "Geometric"],
  [/\b(sand|surface|pond|willow|branch|zebra|daffodil|flower|floral|foliage|leaf|leaves|wood|marble|wave|camo|leopard|tiger|water|cloud|stone|terrain)/i, "Organic & flow"],
];

/** A pattern's family: its swatch name when that says (Illustrator's "10 dpi 20%", "Honeycomb"), else its motif. */
export function patternFamily(p: PatternCandidate): (typeof PATTERN_FAMILIES)[number] {
  for (const [re, fam] of PATTERN_WORDS) if (re.test(p.name)) return fam;
  const m = measure({ vw: p.tile.w, vh: p.tile.h, groups: [{ color: p.color, d: p.tile.d }] });
  // Round blobs spaced apart: dots.
  if (m.curvy >= 0.6 && m.subs <= 4 && m.fill >= 0.6) return "Halftone & dots";
  if (m.curvy < 0.2) return "Geometric";
  if (m.subs >= 12) return "Brush & grunge";
  return "Organic & flow";
}

const TEMPLATE_OF: Record<ElementFamily, (typeof TEMPLATE_FAMILIES)[number]> = {
  "Blades & swooshes": "Blades & claws",
  "Spikes & flames": "Blades & claws",
  "Shards & claws": "Blades & claws",
  "Side panels & frames": "Yokes & armour",
  "Splits & sashes": "Sashes & splits",
  "HUD & tech": "Tech & HUD",
  "Brush & grunge": "Grunge & texture",
  "Halftone & dots": "Grunge & texture",
  "Marks & ornaments": "Tribal & ornament",
  "Tribal & ornaments": "Tribal & ornament",
  "Organic & flow": "Organic & flow",
  Geometric: "Geometric",
};

/**
 * A whole design's family: what most of its art is, weighed by how much of the panel each piece covers. Textures
 * that lie behind everything count for less, so a grunge backdrop does not outweigh the blades on top.
 */
export function templateFamily(ex: Extraction, leftOut: ReadonlySet<string> = new Set()): (typeof TEMPLATE_FAMILIES)[number] {
  const weight = new Map<string, number>();
  for (const el of ex.elements) {
    if (leftOut.has(el.id) || el.hidden) continue;
    const fam = TEMPLATE_OF[elementFamily(el)];
    const cover = Math.min(1, el.box.w * el.box.h) * el.copies;
    const w = el.suggest === "background" || fam === "Grunge & texture" ? cover * 0.35 : cover;
    weight.set(fam, (weight.get(fam) ?? 0) + w);
  }
  const best = [...weight.entries()].sort((a, b) => b[1] - a[1])[0];
  return (best?.[0] as (typeof TEMPLATE_FAMILIES)[number] | undefined) ?? "Geometric";
}

