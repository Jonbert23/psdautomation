import type { PatternTile } from "../design";
import { boxH, boxOf, boxValid, boxW, emptyBox, mapD, parseD, splitPieces, subArea, subBox, windClockwise, type Box } from "./geom";
import { markingOf, markingsOf } from "./markings";
import { hex, type VectorDoc, type VGroup, type VNode } from "./types";

/**
 * Turns a read design file into what the admin reviews: the whole design (for a template), the elements in it and
 * the patterns in it. Everything is plain data, so it can be made in a worker and sent to the renderer.
 */

/** One colour run of artwork; the same shape as a vector layer's groups. */
export interface ArtGroup {
  color: string;
  d: string;
  /** 0..1, when not fully opaque. */
  opacity?: number;
  /** Filled with the even-odd rule. */
  evenOdd?: boolean;
  /** An outline of this width (drawing units) instead of a fill. */
  stroke?: number;
  /** Outlines it is clipped to (all of them, so nested clips intersect). */
  clips?: string[];
  /** Copies: the outline is drawn once more at each of these offsets (repeated motifs stored once). */
  at?: [number, number][];
}

export interface Art {
  vw: number;
  vh: number;
  groups: ArtGroup[];
}

export interface FracBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ElementCandidate {
  id: string;
  name: string;
  /** Where it was in the file, for the review list ("BACKGROUND › Group 4"). */
  source: string;
  art: Art;
  /** Its place in the design, as fractions of the artboard. */
  box: FracBox;
  paths: number;
  colors: string[];
  /** Copies of the same shape found elsewhere in the file. */
  copies: number;
  /** Set on a combination of same-coloured elements made in the review: the ids of the elements in it. */
  members?: string[];
  /** Looks like a background (a big one-colour texture across the panel); the admin decides. */
  suggest?: "background";
  /** Hidden in the source file. */
  hidden?: boolean;
  /** Looks like lettering or a logo: left out of the library and the template unless the admin keeps it. */
  marking?: "text" | "logo";
  /** Set when it is one flat colour with no outlines: an outline in a 0–100 square, saved as a recolourable shape. */
  path?: string;
}

export interface DesignPart {
  owner: string | null;
  groups: ArtGroup[];
  /** Its bounds, as fractions of the artboard. */
  box: FracBox;
}

export interface PatternCandidate {
  id: string;
  name: string;
  source: "swatch" | "repeat";
  tile: PatternTile;
  /** Direction of the repeat's rows, degrees clockwise (the library pattern's angle). */
  angle: number;
  /** The colour it was drawn in. */
  color: string;
  /** How many times it repeats in the file (repeats) or 0 (swatches). */
  repeats: number;
}

export interface Extraction {
  format: VectorDoc["format"];
  creator?: string;
  width: number;
  height: number;
  layers: { name: string; paths: number; hidden: number }[];
  /** The visible design, for the template and the preview. */
  design: Art;
  /**
   * The same design cut into runs of paths in drawing order, each owned by one element (its id) or by none (null:
   * specks, repeats, the background colour). Their groups, in order, are the design's groups.
   */
  parts: DesignPart[];
  /** Main, accent, second accent and text colours, from the design. */
  colors: [string, string, string, string];
  elements: ElementCandidate[];
  patterns: PatternCandidate[];
  notes: string[];
}

/* ───────── flattening ───────── */

interface Item {
  d: string;
  color: string;
  opacity: number;
  evenOdd: boolean;
  stroke?: number;
  clips: string[];
  hidden: boolean;
  box: Box;
}

function flatten(nodes: VNode[], out: Item[], opacity = 1, clips: string[] = [], hidden = false): Item[] {
  for (const n of nodes) {
    const h = hidden || !!n.hidden;
    if (n.kind === "group") {
      flatten(n.children, out, opacity * (n.opacity ?? 1), n.clip ? [...clips, n.clip] : clips, h);
      continue;
    }
    const box = boxOf(n.d);
    if (!boxValid(box)) continue;
    const base = { d: n.d, opacity: opacity * n.opacity, clips, hidden: h, box };
    if (n.fill) out.push({ ...base, color: hex(n.fill), evenOdd: n.evenOdd });
    if (n.stroke && n.stroke.width > 0) out.push({ ...base, color: hex(n.stroke.color), evenOdd: false, stroke: n.stroke.width });
  }
  return out;
}

/* ───────── copies ───────── */

const NUMS = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const numCache = new Map<string, Float64Array>();
function numbersOf(d: string): Float64Array {
  let v = numCache.get(d);
  if (!v) {
    v = Float64Array.from((d.match(NUMS) ?? []).map(Number));
    if (numCache.size > 4000) numCache.clear();
    numCache.set(d, v);
  }
  return v;
}

/** The offset that moves `a` onto `b` when `b` is a copy of `a` (same outline, every point within `tol`), else null. */
export function copyOffset(a: string, b: string, tol = 0.6): [number, number] | null {
  if (a === b) return [0, 0];
  if (Math.abs(a.length - b.length) > Math.max(8, a.length * 0.03)) return null;
  if (a.replace(/[^MLCZ]/gi, "") !== b.replace(/[^MLCZ]/gi, "")) return null;
  const x = numbersOf(a);
  const y = numbersOf(b);
  if (x.length !== y.length || x.length < 2) return null;
  const dx = y[0] - x[0];
  const dy = y[1] - x[1];
  for (let i = 0; i + 1 < x.length; i += 2) if (Math.abs(y[i] - x[i] - dx) > tol || Math.abs(y[i + 1] - x[i + 1] - dy) > tol) return null;
  return [dx, dy];
}

const countPaths = (n: VNode): number => (n.kind === "path" ? 1 : n.children.reduce((a, c) => a + countPaths(c), 0));

/* ───────── art ───────── */

/**
 * Items as art in a frame: moved to the frame's corner, and consecutive items of one style joined into one outline,
 * which keeps a 10 000-path file to a few hundred groups. Fills are turned to wind the same way first, so joined
 * shapes that overlap stay filled under the non-zero rule.
 */
/** Outlines at least this long (characters) are stored once with offsets when copied; small ones just join a run. */
const INSTANCE_MIN = 1500;

export function toArt(items: Item[], frame: Box): Art {
  const dx = -frame.x0;
  const dy = -frame.y0;
  const move = (d: string) => (dx || dy ? mapD(d, (x, y) => [x + dx, y + dy]) : d);
  const clipIds = new Map<string, number>();
  const clipKey = (c: string[]) => c.map((s) => clipIds.get(s) ?? (clipIds.set(s, clipIds.size), clipIds.size - 1)).join(",");
  const moved = new Map<string, string>();
  const groups: ArtGroup[] = [];
  let key = "";
  let head: Item | null = null;
  let parts: string[] = [];
  /** Offsets of copies of the run's first outline, while the run is a repeated motif. */
  let at: [number, number][] | null = null;
  /** The outline joined last, to spot a copy that follows it. */
  let last: Item | null = null;
  const flush = () => {
    if (!head || !parts.length) return;
    const g: ArtGroup = { color: head.color, d: parts.join("") };
    if (head.opacity < 0.999) g.opacity = Math.round(head.opacity * 1000) / 1000;
    if (head.evenOdd) g.evenOdd = true;
    if (head.stroke) g.stroke = head.stroke;
    if (head.clips.length) g.clips = head.clips.map((c) => moved.get(c) ?? (moved.set(c, move(c)), moved.get(c)!));
    if (at && at.length > 1) g.at = at.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    groups.push(g);
    parts = [];
    at = null;
  };
  const shape = (it: Item) => move(it.stroke || it.evenOdd ? it.d : windClockwise(it.d));
  for (const it of items) {
    const k = `${it.color}|${it.opacity.toFixed(3)}|${it.stroke ?? 0}|${clipKey(it.clips)}`;
    if (k === key && head) {
      // A copy of the run's first outline: keep only where it goes.
      const off = (at || parts.length === 1) && it.d.length >= INSTANCE_MIN ? copyOffset(head.d, it.d) : null;
      if (off) {
        at ??= [[0, 0]];
        at.push(off);
        continue;
      }
      // A copy of the outline just joined: that one starts a motif run of its own.
      const prev: Item | null = !at && parts.length > 1 && it.d.length >= INSTANCE_MIN ? last : null;
      const offPrev: [number, number] | null = prev && !prev.evenOdd === !it.evenOdd ? copyOffset(prev.d, it.d) : null;
      if (prev && offPrev) {
        parts.pop();
        flush();
        head = prev;
        parts = [shape(prev)];
        at = [[0, 0], offPrev];
        continue;
      }
      // Even-odd fills and motif runs are kept apart: joined, overlaps would punch holes or lose the copies.
      if (!at && !it.evenOdd && !head.evenOdd) {
        parts.push(shape(it));
        last = it;
        continue;
      }
    }
    flush();
    key = k;
    head = it;
    last = it;
    parts = [shape(it)];
  }
  flush();
  return { vw: boxW(frame), vh: boxH(frame), groups };
}

/* ───────── elements ───────── */

const area = (b: Box) => boxW(b) * boxH(b);
const union = (items: Item[]): Box => {
  const b = emptyBox();
  for (const it of items) {
    b.x0 = Math.min(b.x0, it.box.x0);
    b.y0 = Math.min(b.y0, it.box.y0);
    b.x1 = Math.max(b.x1, it.box.x1);
    b.y1 = Math.max(b.y1, it.box.y1);
  }
  return b;
};
const clipTo = (b: Box, page: Box): Box => ({ x0: Math.max(b.x0, page.x0), y0: Math.max(b.y0, page.y0), x1: Math.min(b.x1, page.x1), y1: Math.min(b.y1, page.y1) });

/** At most this many elements are offered (largest first); the rest are counted in the notes. */
export const MAX_ELEMENTS = 150;
/** Above this many elements, the review starts with the ones drawn in the same colours combined. */
export const MERGE_ABOVE = 10;

/** The part of two "Layer › Group › …" trails they share. */
export function commonTrail(a: string, b: string): string {
  const x = a.split(" › ");
  const y = b.split(" › ");
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return x.slice(0, i).join(" › ");
}

/**
 * A background texture (grunge, marble, brush strokes): one colour, spread over at least half the panel, in many
 * separate pieces. Structural artwork like a tribal frame can look the same, so this is only a first guess.
 */
export function looksLikeBackground(colors: string[], box: FracBox, paths: string[]): boolean {
  if (colors.length !== 1) return false;
  const x0 = Math.max(0, box.x);
  const y0 = Math.max(0, box.y);
  const cover = Math.max(0, Math.min(1, box.x + box.w) - x0) * Math.max(0, Math.min(1, box.y + box.h) - y0);
  if (cover < 0.5) return false;
  let pieces = 0;
  for (const d of paths) pieces += d.split("M").length - 1;
  return pieces >= 100;
}

/** One outline that fills its own bounds: a rectangle, however it was drawn. */
function isPlainRect(d: string): boolean {
  const subs = parseD(d);
  if (subs.length !== 1) return false;
  const b = subBox(subs[0]);
  return Math.abs(subArea(subs[0])) >= boxW(b) * boxH(b) * 0.98;
}

/** The element of a split compound path's biggest piece that is one. */
function ownerOfPieces(pieces: string[] | undefined, it: Item, owners: Map<string, string>): string | null {
  if (!pieces) return null;
  let best: string | null = null;
  let bestArea = -1;
  for (const d of pieces) {
    const o = owners.get(itemKey({ ...it, d }));
    if (!o) continue;
    const b = boxOf(d);
    const a = boxW(b) * boxH(b);
    if (a > bestArea) {
      bestArea = a;
      best = o;
    }
  }
  return best;
}

/** The same path, however many times it is flattened: its colour, outline and whether it is a stroke. */
const itemKey = (i: Item): string => `${i.color}|${i.stroke ?? ""}|${i.d}`;

/** Whether a group of paths, taken whole, is a logo or lettering. */
function wholeMark(name: string, source: string, items: Item[], page: Box): boolean {
  const b = union(items);
  const el: ElementCandidate = {
    id: "probe",
    name,
    source,
    art: toArt(items, b),
    box: { x: (b.x0 - page.x0) / boxW(page), y: (b.y0 - page.y0) / boxH(page), w: boxW(b) / boxW(page), h: boxH(b) / boxH(page) },
    paths: items.length,
    colors: [...new Set(items.map((i) => i.color))],
    copies: 1,
  };
  return markingOf(el) !== null;
}

/** The elements, and which element each path of the design (by `itemKey`) belongs to. */
function findElements(doc: VectorDoc, page: Box, notes: Set<string>): { elements: ElementCandidate[]; owners: Map<string, string>; splits: Map<string, string[]> } {
  const pageArea = area(page);
  const minSide = Math.max(page.x1, page.y1) * 0.02;
  /** `keys`: the design's paths this entry came from (a split compound path counts for each of its pieces). */
  const found: { name: string; source: string; items: Item[]; keys: string[] }[] = [];
  /** Compound paths offered as separate pieces (by `itemKey`): the pieces, so the design can be cut the same way. */
  const splits = new Map<string, string[]>();
  let unnamed = 0;
  const label = (n: VNode, fallback: string) => n.name?.trim() || fallback;

  const visit = (g: VGroup, trail: string, top: boolean) => {
    for (const child of g.children) {
      const items = flatten([child], []);
      if (!items.length) continue;
      const b = union(items);
      const cover = area(clipTo(b, page)) / pageArea;
      const colours = new Set(items.map((i) => i.color));
      if (child.kind === "group") {
        const name = label(child, `Group ${++unnamed}`);
        // A big, many-coloured group is a section of the design: look inside it instead.
        if ((cover > 0.5 && colours.size > 2 && child.children.length > 1) || (top && child.children.length > 1 && cover > 0.9)) {
          visit(child, trail ? `${trail} › ${name}` : name, false);
          continue;
        }
        // A group holding a single path counts as that path (CorelDRAW wraps every object).
        if (countPaths(child) > 1) {
          const byColour = new Map<string, Item[]>();
          for (const it of items) byColour.set(it.color, [...(byColour.get(it.color) ?? []), it]);
          // One colour per element: a group of several colours is offered colour by colour (the admin can merge
          // them back on the canvas). Logos and lettering stay whole, so they are recognised and left out as one.
          if (byColour.size === 1 || wholeMark(name, trail, items, page)) found.push({ name, source: trail, items, keys: items.map(itemKey) });
          else for (const list of byColour.values()) found.push({ name, source: trail ? `${trail} › ${name}` : name, items: list, keys: list.map(itemKey) });
          continue;
        }
      }
      // One path. Big compound shapes are split into their pieces; small specks are left to the pattern finder.
      for (const it of items) {
        // A plain rectangle under the whole panel is its background colour (the template keeps it), not an element.
        if (cover > 0.9 && isPlainRect(it.d)) continue;
        if (cover > 0.3 && !it.stroke) {
          const pieces = splitPieces(it.d, it.evenOdd);
          if (pieces.length > 1) {
            if (it.opacity >= 0.999) splits.set(itemKey(it), pieces);
            for (const d of pieces) {
              const pb = boxOf(d);
              if (Math.max(boxW(pb), boxH(pb)) >= minSide * 2.5) found.push({ name: label(child, `Shape ${++unnamed}`), source: trail, items: [{ ...it, d, box: pb }], keys: [it.opacity >= 0.999 ? itemKey({ ...it, d }) : itemKey(it)] });
            }
            continue;
          }
        }
        if (Math.max(boxW(it.box), boxH(it.box)) >= minSide) found.push({ name: label(child, `Shape ${++unnamed}`), source: trail, items: [it], keys: [itemKey(it)] });
      }
    }
  };
  for (const layer of doc.layers) visit(layer, layer.name ?? "", true);

  // Copies of one shape (same outlines and colours, anywhere) are offered once.
  const kept: ((typeof found)[number] & { copies: number })[] = [];
  const buckets = new Map<string, typeof kept>();
  for (const f of found) {
    const b = union(f.items);
    const bucket = `${f.items.length}|${f.items.map((i) => i.color).join(",")}|${Math.round(boxW(b))}|${Math.round(boxH(b))}`;
    const list = buckets.get(bucket) ?? [];
    const twin = list.find((k) => k.items.every((it, j) => copyOffset(it.d, f.items[j].d, Math.max(0.6, Math.max(boxW(b), boxH(b)) / 500)) !== null));
    if (twin) {
      twin.copies++;
      twin.keys.push(...f.keys);
      continue;
    }
    const entry = { ...f, copies: 1 };
    list.push(entry);
    buckets.set(bucket, list);
    kept.push(entry);
  }
  const list = kept.sort((a, b) => area(union(b.items)) - area(union(a.items)));
  if (list.length > MAX_ELEMENTS) notes.add(`Showing the ${MAX_ELEMENTS} largest of ${list.length} elements; the smaller ones are mostly specks.`);

  const owners = new Map<string, string>();
  const elements = list.slice(0, MAX_ELEMENTS).map((f, i) => {
    for (const k of f.keys) if (!owners.has(k)) owners.set(k, `el-${i + 1}`);
    const b = union(f.items);
    const art = toArt(f.items, b);
    const colors = [...new Set(f.items.map((x) => x.color))];
    const flat = colors.length === 1 && f.items.every((x) => !x.stroke && !x.evenOdd && x.opacity >= 0.999 && !x.clips.length);
    const el: ElementCandidate = {
      id: `el-${i + 1}`,
      name: f.name,
      source: f.source,
      art,
      box: { x: (b.x0 - page.x0) / boxW(page), y: (b.y0 - page.y0) / boxH(page), w: boxW(b) / boxW(page), h: boxH(b) / boxH(page) },
      paths: f.items.length,
      colors,
      copies: f.copies,
    };
    if (f.items.some((x) => x.hidden)) el.hidden = true;
    if (looksLikeBackground(el.colors, el.box, f.items.map((x) => x.d))) el.suggest = "background";
    if (flat && art.vw > 0 && art.vh > 0 && art.groups.every((g) => !g.at)) {
      // One flat colour: kept as a shape outline (0–100 square) only; the art is rebuilt from it when needed.
      el.path = art.groups.map((g) => mapD(g.d, (x, y) => [(x / art.vw) * 100, (y / art.vh) * 100])).join("");
      el.art = { vw: art.vw, vh: art.vh, groups: [] };
    }
    return el;
  });
  return { elements, owners, splits };
}

/* ───────── patterns ───────── */

const median = (v: number[]): number | undefined => {
  if (!v.length) return undefined;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

type V = [number, number];
const len = (v: V) => Math.hypot(v[0], v[1]);

/**
 * The lattice a motif's copies sit on, at any angle: the two commonest steps between neighbours. `fit` is the
 * share of copies with a neighbour one step away, so separate patches with their own phase still count.
 */
function latticeOf(centres: V[]): { v1: V; v2: V; fit: number } | null {
  const step = Math.max(1, Math.floor(centres.length / 700));
  const pts = centres.filter((_, i) => i % step === 0);
  if (pts.length < 4) return null;
  // Each point's four nearest neighbours, as steps pointing right (or down).
  const steps: V[] = [];
  for (const p of pts) {
    const near: [number, V][] = [];
    for (const q of pts) {
      if (q === p) continue;
      const v: V = [q[0] - p[0], q[1] - p[1]];
      const dist = len(v);
      if (!(dist > 0)) continue;
      if (near.length < 4 || dist < near[near.length - 1][0]) {
        near.push([dist, v]);
        near.sort((a, b) => a[0] - b[0]);
        if (near.length > 4) near.pop();
      }
    }
    for (const [, v] of near) steps.push(v[0] < 0 || (v[0] === 0 && v[1] < 0) ? [-v[0], -v[1]] : v);
  }
  // Cluster the steps; the biggest cluster is the first basis vector.
  const clusters: { sum: V; n: number }[] = [];
  for (const v of steps) {
    const c = clusters.find((k) => {
      const m: V = [k.sum[0] / k.n, k.sum[1] / k.n];
      return Math.hypot(m[0] - v[0], m[1] - v[1]) <= len(m) * 0.15;
    });
    if (c) {
      c.sum[0] += v[0];
      c.sum[1] += v[1];
      c.n++;
    } else clusters.push({ sum: [v[0], v[1]], n: 1 });
  }
  const mean = (k: { sum: V; n: number }): V => [k.sum[0] / k.n, k.sum[1] / k.n];
  clusters.sort((a, b) => b.n - a.n);
  if (!clusters.length) return null;
  const v1 = mean(clusters[0]);
  // The second: the shortest well-supported step in another direction.
  const others = clusters
    .slice(1)
    .filter((k) => k.n >= clusters[0].n * 0.25)
    .map(mean)
    .filter((v) => Math.abs(v[0] * v1[1] - v[1] * v1[0]) / (len(v) * len(v1)) > Math.sin((25 * Math.PI) / 180))
    .sort((a, b) => len(a) - len(b));
  const v2 = others[0];
  if (!v2) return null;
  const tol = Math.min(len(v1), len(v2)) * 0.2;
  let ok = 0;
  for (const p of pts) {
    const hit = pts.some((q) => {
      if (q === p) return false;
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      return [v1, v2].some((v) => Math.hypot(Math.abs(dx) - Math.abs(v[0]), Math.abs(dy) - Math.abs(v[1])) <= tol && Math.sign(dx * v[0] + dy * v[1]) !== 0);
    });
    if (hit) ok++;
  }
  return { v1, v2, fit: ok / pts.length };
}

/** A lattice as the renderer's repeat: rows along v1 (turned by `angle`), each row offset by `shift` of a cell. */
function latticeTile(v1: V, v2: V): { w: number; h: number; shift: number; angle: number } {
  const angle = Math.atan2(v1[1], v1[0]);
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  let a = v2[0] * c - v2[1] * s;
  let b = v2[0] * s + v2[1] * c;
  if (b < 0) {
    a = -a;
    b = -b;
  }
  const w = len(v1);
  let shift = (((a / w) % 1) + 1) % 1;
  for (const nice of [0, 1 / 3, 0.5, 2 / 3, 1]) if (Math.abs(shift - nice) < 0.04) shift = nice % 1;
  return { w, h: b, shift, angle: (angle * 180) / Math.PI };
}

/** Motifs repeated at least this many times count as a pattern. */
export const MIN_REPEATS = 20;

function findPatterns(doc: VectorDoc, page: Box): PatternCandidate[] {
  const out: PatternCandidate[] = [];

  // Swatches the designer saved in the file.
  for (const sw of doc.swatches) {
    // A filled rectangle under the whole tile is the swatch's background, not part of the motif.
    const items = flatten(sw.children, []).filter((i) => !i.stroke && !i.hidden && boxW(i.box) * boxH(i.box) < sw.width * sw.height * 0.9);
    if (!items.length) continue;
    const counts = new Map<string, number>();
    for (const i of items) counts.set(i.color, (counts.get(i.color) ?? 0) + 1);
    const color = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.push({
      id: `pat-${out.length + 1}`,
      name: sw.name,
      source: "swatch",
      tile: { d: items.map((i) => (i.evenOdd ? i.d : windClockwise(i.d))).join(""), w: sw.width, h: sw.height },
      angle: 0,
      color,
      repeats: 0,
    });
  }

  // Motifs repeated across the design: the same outline (at any size, so halftone fades count once).
  const maxSide = Math.max(boxW(page), boxH(page)) * 0.15;
  const pool: Item[] = [];
  for (const it of flatten(doc.layers, [])) {
    if (it.hidden || it.stroke) continue;
    const big = Math.max(boxW(it.box), boxH(it.box));
    if (big <= maxSide) {
      pool.push(it);
      continue;
    }
    // Big compound shapes are often made of many small repeats (tribal bands): look at their pieces.
    for (const d of splitPieces(it.d, it.evenOdd)) {
      const b = boxOf(d);
      if (Math.max(boxW(b), boxH(b)) <= maxSide) pool.push({ ...it, d, box: b });
    }
  }
  // Families by shape, not exact outline: traced copies wobble, and a halftone grades one dot through many sizes.
  const families = new Map<string, Item[]>();
  for (const it of pool) {
    const w = boxW(it.box);
    const h = boxH(it.box);
    if (!(w > 0 && h > 0) || Math.max(w, h) < Math.max(boxW(page), boxH(page)) * 0.002) continue;
    const subs = parseD(it.d);
    const fill = Math.abs(subs.reduce((t, x) => t + subArea(x), 0)) / (w * h);
    const k = `${it.color}|${subs.length}|${Math.round(Math.log2(w / h) / 0.25)}|${Math.round(fill / 0.12)}`;
    const f = families.get(k);
    if (f) f.push(it);
    else families.set(k, [it]);
  }
  const found: (PatternCandidate & { key: string })[] = [];
  for (const [key, fam] of families) {
    if (fam.length < MIN_REPEATS) continue;
    const sizes = fam.map((i) => Math.max(boxW(i.box), boxH(i.box)));
    const mid = median(sizes)!;
    const motif = fam[sizes.indexOf(mid)] ?? fam[0];
    const mw = boxW(motif.box);
    const mh = boxH(motif.box);
    const centres = fam.map((i) => [(i.box.x0 + i.box.x1) / 2, (i.box.y0 + i.box.y1) / 2] as V);
    const lat = latticeOf(centres);
    // Only a real repeat counts: most copies must have a neighbour one lattice step away.
    if (!lat || lat.fit < 0.6) continue;
    const g = latticeTile(lat.v1, lat.v2);
    // A cell far bigger than the motif is scattered pieces rather than a pattern.
    if (g.w * g.h > mw * mh * 30) continue;
    const cx = (motif.box.x0 + motif.box.x1) / 2;
    const cy = (motif.box.y0 + motif.box.y1) / 2;
    const ca = Math.cos((-g.angle * Math.PI) / 180);
    const sa = Math.sin((-g.angle * Math.PI) / 180);
    // The motif turned back by the row angle, in the middle of its cell.
    const d = mapD(motif.evenOdd ? motif.d : windClockwise(motif.d), (x, y) => {
      const ux = x - cx;
      const uy = y - cy;
      return [ux * ca - uy * sa + g.w / 2, ux * sa + uy * ca + g.h / 2];
    });
    found.push({ key, id: "", name: "", source: "repeat", tile: { d, w: g.w, h: g.h, ...(g.shift ? { shift: g.shift } : {}) }, angle: Math.round(g.angle * 10) / 10, color: motif.color, repeats: fam.length });
  }
  // Near-duplicates (one motif on the same grid found twice) are offered once, the best-supported first.
  found.sort((a, b) => b.repeats - a.repeats);
  const unique: typeof found = [];
  for (const f of found) {
    const shapeKey = f.key.split("|").slice(1).join("|");
    const twin = unique.find((u) => u.key.split("|").slice(1).join("|") === shapeKey && Math.abs(u.tile.w - f.tile.w) < u.tile.w * 0.15 && Math.abs(u.tile.h - f.tile.h) < u.tile.h * 0.15);
    if (!twin) unique.push(f);
  }
  for (const f of unique.slice(0, 12)) {
    const n = out.filter((p) => p.source === "repeat").length + 1;
    out.push({ id: `pat-${out.length + 1}`, name: `Repeat ${n}`, source: "repeat", tile: f.tile, angle: f.angle, color: f.color, repeats: f.repeats });
  }
  return out;
}

/* ───────── colours ───────── */

function luminance(c: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** The design's colours by how much of the artboard each covers, plus a text colour that reads on the main one. */
function paletteOf(items: Item[], page: Box): [string, string, string, string] {
  const weight = new Map<string, number>();
  for (const it of items) {
    if (it.hidden) continue;
    const w = area(clipTo(it.box, page)) * it.opacity * (it.stroke ? 0.05 : 1);
    if (w > 0) weight.set(it.color, (weight.get(it.color) ?? 0) + w);
  }
  const ranked = [...weight.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const main = ranked[0] ?? "#1c1917";
  // Accents: the next colours that differ enough from the main one to be seen.
  const others = ranked.slice(1).filter((c) => Math.abs(luminance(c) - luminance(main)) > 0.08 || c.slice(1, 3) !== main.slice(1, 3));
  const accent = others[0] ?? ranked[1] ?? "#78716c";
  const accent2 = others[1] ?? accent;
  const ink = luminance(main) < 0.55 ? "#ffffff" : "#111111";
  return [main, accent, accent2, ink];
}

/* ───────── all together ───────── */

export function extractDesign(doc: VectorDoc): Extraction {
  const page: Box = { x0: 0, y0: 0, x1: doc.width, y1: doc.height };
  const notes = new Set(doc.notes);
  const all = flatten(doc.layers, []);
  const visible = all.filter((i) => !i.hidden);
  if (all.length > visible.length) notes.add("Hidden objects are left out of the template; they can still be picked as elements.");
  if (!visible.length) throw new Error("No visible artwork was found in this file.");
  const { elements, owners, splits } = findElements(doc, page, notes);
  for (const [id, m] of markingsOf(elements)) {
    const el = elements.find((e) => e.id === id);
    if (el) el.marking = m;
  }
  // Runs of consecutive paths with the same owner, each drawn as its own art (in the artboard's frame).
  const parts: DesignPart[] = [];
  let run: Item[] = [];
  let owner: string | null = null;
  const flush = () => {
    if (!run.length) return;
    const b = union(run);
    parts.push({
      owner,
      groups: toArt(run, page).groups,
      box: { x: (b.x0 - page.x0) / boxW(page), y: (b.y0 - page.y0) / boxH(page), w: boxW(b) / boxW(page), h: boxH(b) / boxH(page) },
    });
    run = [];
  };
  for (const it of visible) {
    // A compound path offered as pieces stays whole here (cutting it can change how its fill rule fills it): it goes
    // with the element of its biggest piece.
    const o: string | null = owners.get(itemKey(it)) ?? ownerOfPieces(splits.get(itemKey(it)), it, owners);
    if (o !== owner) flush();
    owner = o;
    run.push(it);
  }
  flush();
  return {
    format: doc.format,
    creator: doc.creator,
    width: doc.width,
    height: doc.height,
    layers: doc.layers.map((l, i) => {
      const items = flatten([l], []);
      return { name: l.name ?? `Layer ${i + 1}`, paths: countPaths(l), hidden: items.filter((x) => x.hidden).length };
    }),
    // Shared with the parts (not a copy: structured cloning keeps one copy of each).
    design: { vw: boxW(page), vh: boxH(page), groups: parts.flatMap((p) => p.groups) },
    parts,
    colors: paletteOf(visible, page),
    elements,
    patterns: findPatterns(doc, page),
    notes: [...notes],
  };
}
