import { boxH, boxW, parseD, subBox, type Box } from "./geom";
import type { ElementCandidate } from "./extract";

/**
 * Logos and text in an imported design (team crests, sponsor marks, names, numbers, stock-site labels). The owner's
 * rule (2026-12-15): they are never offered as elements and never kept in the template; templates get the app's own
 * editable lettering instead. Found by the file's own names first, then by shape: a row of letter-like pieces, or a
 * small, detailed emblem on the chest.
 */

export type Marking = "text" | "logo";

/** Names design tools and designers give to lettering and marks. */
const NAMED = /\b(sponsor|logo|crest|badge|emblem|brand|watermark|text|type|font|lettering|title|name|number|nummer|numero|player|team ?name)s?\b/i;

/** The outlines of an element's drawing, each as a box in the element's own units, holes left out. */
function outlines(el: ElementCandidate, platesHide = false): { boxes: Box[]; vw: number; vh: number; nested: number } {
  const ds = el.path ? [el.path] : el.art.groups.map((g) => g.d);
  const vw = el.path ? 100 : el.art.vw;
  const vh = el.path ? 100 : el.art.vh;
  const all: Box[] = [];
  for (const d of ds) for (const s of parseD(d)) all.push(subBox(s));
  const real = all.filter((a) => boxW(a) > 0 && boxH(a) > 0);
  const inside = (a: Box, b: Box) => a !== b && a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
  // A plate or outline under a word holds several outlines: it is a backing, not a letter, and hides nothing.
  const plates = new Set(platesHide ? [] : real.filter((b) => real.filter((a) => inside(a, b)).length >= 3));
  const rest = real.filter((b) => !plates.has(b));
  // A hole (the inside of an O or a 4) sits inside another outline's box: it is not a letter of its own.
  const boxes = rest.filter((a) => !rest.some((b) => inside(a, b)));
  return { boxes, vw, vh, nested: rest.length - boxes.length };
}

/**
 * Letters: three or more outlines of about one height sharing a baseline, side by side with small gaps (a word,
 * "SPONSOR"). Measured in panel units so stretched art reads true.
 */
function looksLikeText(el: ElementCandidate): boolean {
  // Read once with backing plates lifted off and once as drawn (a cut-up letter also holds several outlines).
  return textIn(el, outlines(el)) || textIn(el, outlines(el, true));
}

function textIn(el: ElementCandidate, { boxes, vw, vh }: { boxes: Box[]; vw: number; vh: number }): boolean {
  // Lettering is a line or block on the body, never most of the panel.
  if (el.box.w > 0.85 || el.box.h > 0.4) return false;
  if (boxes.length < 2 || boxes.length > 80) return false;
  // Panel units: the element's drawing maps onto its box.
  const sx = el.box.w / vw;
  const sy = (el.box.h / vh) * 1.25;
  const glyphs = boxes.map((b) => ({ x0: b.x0 * sx, x1: b.x1 * sx, y0: b.y0 * sy, y1: b.y1 * sy })).filter((b) => b.y1 - b.y0 > 0.004);
  if (glyphs.length < 2) return false;
  // Rows: glyphs whose vertical middles sit within half a glyph height of each other.
  const rows: (typeof glyphs)[] = [];
  for (const g of [...glyphs].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const mid = (g.y0 + g.y1) / 2;
    const row = rows.find((r) => Math.abs((r[0].y0 + r[0].y1) / 2 - mid) < (r[0].y1 - r[0].y0) * 0.5);
    if (row) row.push(g);
    else rows.push([g]);
  }
  let letters = 0;
  let span = 0;
  for (const row of rows) {
    if (row.length < 2) continue;
    const hs = row.map((g) => g.y1 - g.y0).sort((a, b) => a - b);
    const h = hs[Math.floor(hs.length / 2)];
    const even = row.filter((g) => Math.abs(g.y1 - g.y0 - h) <= h * 0.3);
    if (even.length < 2) continue;
    // Letter shapes: not long blades or flat bars.
    const shaped = even.filter((g) => {
      const r = (g.y1 - g.y0) / Math.max(1e-9, g.x1 - g.x0);
      return r > 0.4 && r < 6;
    });
    if (shaped.length < Math.min(2, even.length) || shaped.length < even.length * 0.7) continue;
    // Side by side with gaps under a letter's height, along one line.
    const xs = [...shaped].sort((a, b) => a.x0 - b.x0);
    let close = 0;
    for (let i = 1; i < xs.length; i++) if (xs[i].x0 - xs[i - 1].x1 < h * 0.9 && xs[i].x0 - xs[i - 1].x1 > -h * 0.2) close++;
    if (close < xs.length - 1 - Math.floor(xs.length / 4)) continue;
    span = Math.max(span, xs[xs.length - 1].x1 - xs[0].x0);
    // A word has three letters or more, and not dozens (a row of teeth or tribal triangles).
    if (shaped.length < 3 || shaped.length > 16) continue;
    // Letters stand on one baseline or hang from one cap line.
    const bottoms = xs.filter((g) => Math.abs(g.y1 - xs[0].y1) < h * 0.12).length;
    const tops = xs.filter((g) => Math.abs(g.y0 - xs[0].y0) < h * 0.12).length;
    if (Math.max(bottoms, tops) < xs.length * 0.7) continue;
    letters += shaped.length;
  }
  // Mostly letters (a word on its own), or a block with a real word in it (a crest with its sponsor line).
  return letters >= 3 && (letters >= glyphs.length * 0.6 || (letters >= 5 && span >= el.box.w * 0.4));
}

/** A crest or mark: small, compact and detailed, high on the body, clear of the panel's edges. */
function looksLikeLogo(el: ElementCandidate): boolean {
  const { x, y, w, h } = el.box;
  const H = h * 1.25;
  const aspect = H / Math.max(1e-9, w);
  const small = Math.max(w, H) < 0.32 && Math.max(w, H) > 0.04;
  const high = y + h / 2 < 0.42;
  const clear = x > 0.03 && x + w < 0.97 && y > 0.02;
  if (!small || !high || !clear || aspect < 0.55 || aspect > 1.8) return false;
  const { boxes, vw, vh, nested } = outlines(el);
  // Grunge and speckle: a mark is built from real pieces, not mostly dust.
  const side = Math.max(vw, vh);
  if (boxes.filter((b) => Math.max(boxW(b), boxH(b)) > side * 0.04).length < boxes.length * 0.4) return false;
  // Stripes and hatching are long thin strokes side by side; a mark's pieces are mostly compact.
  const compact = boxes.filter((b) => {
    const r = boxH(b) / Math.max(1e-9, boxW(b));
    return r > 0.33 && r < 3;
  });
  if (compact.length < boxes.length * 0.5) return false;
  // One colour: a mark has detail cut into it (holes, inner shapes); a set of stripes or blades does not.
  return el.colors.length >= 2 ? boxes.length >= 3 : boxes.length >= 6 && nested >= 2;
}

/** Two elements that mirror each other across the panel's centre line: an ornament pair, not a mark. */
function mirrored(a: ElementCandidate, b: ElementCandidate): boolean {
  const tol = 0.04;
  return (
    a !== b &&
    Math.abs(a.box.w - b.box.w) < tol &&
    Math.abs(a.box.h - b.box.h) < tol &&
    Math.abs(a.box.y - b.box.y) < tol &&
    Math.abs(a.box.x + a.box.w - (1 - b.box.x)) < tol &&
    // On opposite sides: two centred pieces (a word and its plate) are not a pair.
    Math.abs(a.box.x + a.box.w / 2 - (b.box.x + b.box.w / 2)) > Math.max(a.box.w, 0.1)
  );
}

/** `plate` is a plain box just around `mark`: holds it with a small margin and is barely bigger. */
function around(plate: ElementCandidate, mark: ElementCandidate): boolean {
  const p = plate.box;
  const m = mark.box;
  const pad = Math.max(0.015, Math.min(m.w, m.h) * 0.2);
  const holds = p.x <= m.x + 0.002 && p.y <= m.y + 0.002 && p.x + p.w >= m.x + m.w - 0.002 && p.y + p.h >= m.y + m.h - 0.002;
  const snug = p.w <= m.w + pad * 2 && p.h <= m.h + pad * 2;
  // Plain: a flat outline of a few straight or curved steps (a rectangle, a rounded or cut-corner box).
  const d = plate.path ?? (plate.art.groups.length === 1 && !plate.art.groups[0].stroke ? plate.art.groups[0].d : null);
  const steps = (d?.match(/[LC]/g) ?? []).length;
  const subs = (d?.match(/M/g) ?? []).length;
  // A notched or bevelled box, possibly with an inner outline line: two outlines of up to 16 steps each.
  return holds && snug && !!d && steps > 0 && steps <= 32 && subs <= 2;
}

/** The logos and lettering among a design's elements, by id. One with a mirror twin is an ornament pair. */
export function markingsOf(elements: ElementCandidate[]): Map<string, Marking> {
  const out = new Map<string, Marking>();
  for (const el of elements) {
    const m = markingOf(el);
    if (m && !NAMED.test(`${el.source} › ${el.name}`) && elements.some((o) => mirrored(el, o))) continue;
    if (m) out.set(el.id, m);
  }
  // The plate a mark sits on (a plain box just around it, one colour) is part of the mark.
  for (const el of elements) {
    if (out.has(el.id) || el.colors.length !== 1) continue;
    const under = elements.find((o) => out.has(o.id) && around(el, o));
    if (under) out.set(el.id, out.get(under.id)!);
  }
  return out;
}

/** Whether an element is lettering or a logo, and which. */
export function markingOf(el: ElementCandidate): Marking | null {
  const where = `${el.source} › ${el.name}`;
  if (NAMED.test(where)) return /sponsor|logo|crest|badge|emblem|brand|watermark/i.test(where) ? "logo" : "text";
  if (looksLikeText(el)) return "text";
  if (looksLikeLogo(el)) return "logo";
  return null;
}
