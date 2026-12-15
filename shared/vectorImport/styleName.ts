import { parseD, subArea, subBox } from "./geom";
import { hexToHsl } from "../recolor";

/**
 * A name for an uploaded design that says what it looks like ("Charcoal and Yellow Grunge Shards"), worked out from
 * the artwork itself: its main colour and accent, and the motif its shapes add up to. The admin can still change it.
 */

interface Shape {
  color: string;
  d: string;
  opacity?: number;
  stroke?: number;
  at?: [number, number][];
}

export interface StyleTraits {
  base: string;
  accent: string | null;
  /** Tiny flecks and specks (grunge, splatter). */
  specks: number;
  /** Share of the page covered by straight-edged pointed pieces (shards, blades, wedges). */
  shards: number;
  /** Share of the page covered by big curvy, ragged shapes (ink splashes, paint). */
  splashes: number;
  /** Outlines drawn as lines. */
  lines: number;
  /** Repeated small motifs (dots, halftone). */
  dots: number;
}

/** Plain colour names a designer would use, from the colour's hue, saturation and lightness. */
export function colourName(hex: string): string {
  const [h, s, l] = hexToHsl(hex);
  if (l < 0.07) return "Black";
  if (s < 0.14 || (l < 0.2 && s < 0.25)) return l < 0.27 ? "Charcoal" : l < 0.45 ? "Grey" : l < 0.8 ? "Silver" : "White";
  if (l > 0.93) return "White";
  const dark = l < 0.3;
  if (h < 12 || h >= 345) return dark ? "Maroon" : s > 0.5 && l > 0.7 ? "Pink" : "Red";
  // Gold is a deeper, softer orange-yellow (#cc9933); a vivid orange stays orange and a bright lemon is yellow.
  if (h >= 34 && h < 52 && (l < 0.55 || s < 0.7)) return dark ? "Bronze" : "Gold";
  if (h < 44) return dark ? "Brown" : "Orange";
  if (h < 68) return dark ? "Olive" : "Yellow";
  if (h < 95) return "Lime";
  if (h < 160) return dark ? "Forest" : "Green";
  if (h < 190) return "Teal";
  if (h < 205) return "Cyan";
  if (h < 250) return dark ? "Navy" : "Blue";
  if (h < 290) return "Purple";
  if (h < 330) return "Magenta";
  return "Pink";
}

/** Measures the artwork: colours by area and what kinds of shapes it is made of. */
export function styleTraits(art: { vw: number; vh: number; groups: Shape[] }, background?: string | null): StyleTraits {
  const page = Math.max(1, art.vw * art.vh);
  const area = new Map<string, number>();
  if (background) area.set(background.slice(0, 7).toLowerCase(), page);
  const t = { specks: 0, shards: 0, splashes: 0, lines: 0, dots: 0 };
  for (const g of art.groups) {
    const key = g.color.slice(0, 7).toLowerCase();
    const subs = parseD(g.d);
    const copies = 1 + (g.at?.length ?? 0);
    if (g.stroke) {
      t.lines += subs.length * copies;
      area.set(key, (area.get(key) ?? 0) + subs.length * g.stroke * Math.sqrt(page) * 0.05 * copies);
      continue;
    }
    let groupArea = 0;
    for (const s of subs) {
      const a = Math.abs(subArea(s));
      groupArea += a;
      const b = subBox(s);
      const bw = Math.max(1e-6, b.x1 - b.x0);
      const bh = Math.max(1e-6, b.y1 - b.y0);
      const frac = a / page;
      const fill = a / (bw * bh);
      const aspect = Math.max(bw, bh) / Math.min(bw, bh);
      const curvy = s.segs.length ? s.segs.filter((q) => q.t === "C").length / s.segs.length : 0;
      if (g.at?.length && frac < 0.002) t.dots += copies;
      else if (frac < 0.0004) t.specks += copies;
      // Shards: a few straight edges around a pointed, partly empty box (a wedge fills about half of it).
      else if (frac < 0.6 && ((s.segs.length <= 30 && curvy < 0.5 && fill < 0.55) || (aspect >= 3.5 && fill < 0.45))) t.shards += frac * copies;
      // Splashes: big shapes of many curves with ragged edges.
      else if (frac > 0.005 && frac < 0.9 && s.segs.length >= 40 && curvy > 0.6 && fill < 0.7) t.splashes += frac * copies;
    }
    area.set(key, (area.get(key) ?? 0) + groupArea * copies * (g.opacity ?? 1));
  }
  const ranked = [...area.entries()].sort((a, b) => b[1] - a[1]);
  const base = ranked[0]?.[0] ?? "#000000";
  // The accent: the most colourful colour that covers a visible part of the design.
  const accent =
    ranked
      .filter(([c, a]) => c !== base && a / page >= 0.008)
      .map(([c]) => ({ c, hsl: hexToHsl(c) }))
      .filter(({ hsl: [, s, l] }) => s >= 0.35 && l > 0.15 && l < 0.88)
      .sort((a, b) => b.hsl[1] - a.hsl[1])[0]?.c ?? null;
  return { base, accent, ...t };
}

/** The style name, from the traits. */
export function styleName(art: { vw: number; vh: number; groups: Shape[] }, background?: string | null): string {
  const t = styleTraits(art, background);
  const baseName = colourName(t.base);
  let colours = baseName;
  if (t.accent && colourName(t.accent) !== baseName) colours = `${baseName} and ${colourName(t.accent)}`;
  else {
    // No strong accent: name the second neutral when it reads clearly against the base (black and grey).
    const [, , lb] = hexToHsl(t.base);
    const second = art.groups
      .map((g) => g.color.slice(0, 7).toLowerCase())
      .find((c) => colourName(c) !== baseName && Math.abs(hexToHsl(c)[2] - lb) > 0.2);
    if (second) colours = `${baseName} and ${colourName(second)}`;
  }
  let motif = "Abstract";
  if (t.splashes >= 0.15 && t.splashes >= t.shards * 1.5) motif = "Ink Splash";
  else if (t.shards >= 0.1) motif = "Shards";
  else if (t.dots >= 30) motif = "Halftone";
  else if (t.lines >= 20) motif = "Linework";
  else if (t.splashes >= 0.05) motif = "Splash";
  const texture = t.specks >= 150 && motif !== "Ink Splash" && motif !== "Splash" ? "Grunge " : "";
  return `${colours} ${texture}${motif}`;
}

/** The name, made unique among names already used ("… 2", "… 3"). */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.trim().toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) if (!used.has(`${name} ${i}`.toLowerCase())) return `${name} ${i}`;
}

/** Where a piece sits on the garment, from its box as fractions of the page. */
function placeOf(box: { x: number; y: number; w: number; h: number }): { side: string; yoke: boolean; wide: boolean; tall: boolean } {
  const x1 = box.x + box.w;
  const y1 = box.y + box.h;
  const wide = box.w >= 0.8;
  const tall = box.h >= 0.8;
  const side = wide ? "" : x1 <= 0.55 ? "left" : box.x >= 0.45 ? "right" : box.x >= 0.2 && x1 <= 0.8 ? "centre" : "";
  const vert = tall ? "" : y1 <= 0.62 ? "top" : box.y >= 0.4 ? "lower" : "";
  return { side: [vert === "lower" && !wide ? "lower" : vert === "top" && !wide ? "top" : "", side].filter(Boolean).join(" "), yoke: wide && vert === "top", wide, tall };
}

/**
 * A short name for one piece of an upload, by what it is and where it sits: colour, place and kind ("Gold yoke",
 * "Black left panel", "Red right blade", "Charcoal texture"), short enough to read in the Layers panel. `box` is
 * where the piece is on the page (fractions); without it the place is worked out from the drawing, when the drawing
 * is the whole page.
 */
export function pieceName(art: { vw: number; vh: number; groups: Shape[] }, box?: { x: number; y: number; w: number; h: number }): string {
  // Measured against the piece's own outline, not the page it sits on (a template layer spans the whole part).
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  let subs = 0;
  let segs = 0;
  let curves = 0;
  let area = 0;
  for (const g of art.groups)
    for (const sub of parseD(g.d)) {
      const b = subBox(sub);
      [x0, y0, x1, y1] = [Math.min(x0, b.x0), Math.min(y0, b.y0), Math.max(x1, b.x1), Math.max(y1, b.y1)];
      subs++;
      segs += sub.segs.length;
      curves += sub.segs.filter((q) => q.t === "C").length;
      area += Math.abs(subArea(sub));
    }
  if (!Number.isFinite(x0)) return "Empty shape";
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  const own = { ...art, vw: bw, vh: bh };
  const t = styleTraits(own);
  const colour = colourName(t.base);
  const place = placeOf(box ?? { x: x0 / art.vw, y: y0 / art.vh, w: bw / art.vw, h: bh / art.vh });
  const fill = area / (bw * bh);
  const curvy = segs ? curves / segs : 0;
  const stroked = art.groups.every((g) => g.stroke);
  let noun: string;
  if (stroked || (t.lines >= 8 && t.lines >= t.specks / 4)) noun = "lines";
  else if (t.dots >= 12) noun = place.wide && place.tall ? "pattern" : "dots";
  else if (t.specks >= 40 && t.specks >= subs * 0.6) noun = place.wide && place.tall ? "texture" : "specks";
  else if (t.splashes >= 0.05 && t.splashes >= t.shards) noun = "splash";
  else if (subs === 1 && fill >= 0.85) noun = "panel";
  else if (subs <= 3 && fill < 0.35 && curvy >= 0.4) noun = subs > 1 ? "blades" : "blade";
  else if (t.shards >= 0.05 && curvy < 0.4) noun = subs > 1 ? "shards" : "shard";
  else if (subs >= 20) noun = "detail";
  else noun = subs > 1 ? "shapes" : "shape";
  // A full-width piece across the top is the yoke.
  if (place.yoke && (noun === "panel" || noun === "shape" || noun === "shapes")) return `${colour} yoke`;
  const where = place.yoke ? "yoke" : place.side;
  return [colour, where, noun].filter(Boolean).join(" ");
}

/** Names for several pieces, numbered only where two would otherwise match ("Orange splash", "Orange splash 2"). */
export function pieceNames(arts: { vw: number; vh: number; groups: Shape[] }[], boxes?: ({ x: number; y: number; w: number; h: number } | undefined)[]): string[] {
  const used: string[] = [];
  return arts.map((a, i) => {
    const n = uniqueName(pieceName(a, boxes?.[i]), used);
    used.push(n);
    return n;
  });
}
