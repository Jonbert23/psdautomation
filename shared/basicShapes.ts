import type { ShapeDef } from "./elements";
import { MADE_FOR, type MadeForId } from "./madeFor";
import { applyAuto, ellipsePath, makeAuto, pathBounds, penToD, reverseSub, type PenPath, type PenPoint, type PenSub } from "./penPath";

/**
 * SHUZEE's basic shape library: 100+ vector shapes for building jersey designs (basic shapes, stars and bursts,
 * arrows, chevrons and stripes, badges and shields, banners, frames and corners, panels and edges), like
 * Photoshop's custom shapes. Each is built from exact geometry (true arcs, regular polygons, even waves), so its
 * lines are smooth and even, fitted tightly to its box, and editable point by point with the Pen tools.
 * One-sided pieces (a corner bracket, a side panel) are drawn for one side; templates flip a copy for the other.
 */

/* ---------- builders (any units; every shape is fitted to its box at the end) ---------- */

const TAU = Math.PI * 2;
export const pt = (x: number, y: number): PenPoint => ({ x, y });
export const polar = (cx: number, cy: number, r: number, a: number) => pt(cx + r * Math.cos(a), cy + r * Math.sin(a));

/** A closed sub-path of corner points. */
export function poly(points: PenPoint[]): PenSub {
  return { closed: true, points };
}

/** A regular polygon, a point at the top (angles go clockwise on screen). */
export function regular(n: number, r = 50, rot = -Math.PI / 2, cx = 50, cy = 50): PenSub {
  return poly(Array.from({ length: n }, (_, i) => polar(cx, cy, r, rot + (i * TAU) / n)));
}

/** A star of n points between radii R and r. */
export function star(n: number, R: number, r: number, rot = -Math.PI / 2, cx = 50, cy = 50): PenSub {
  return poly(Array.from({ length: n * 2 }, (_, i) => polar(cx, cy, i % 2 ? r : R, rot + (i * Math.PI) / n)));
}

/** Builds one outline from lines and true circular/elliptical arcs. */
export class Outline {
  pts: PenPoint[] = [];
  constructor(x: number, y: number) {
    this.pts.push(pt(x, y));
  }
  line(x: number, y: number): this {
    this.pts.push(pt(x, y));
    return this;
  }
  curve(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): this {
    this.pts[this.pts.length - 1].out = pt(c1x, c1y);
    this.pts.push({ x, y, in: pt(c2x, c2y) });
    return this;
  }
  /** An arc of the ellipse (cx, cy, rx, ry) from angle a0 to a1 (radians; positive = clockwise on screen). */
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): this {
    const start = pt(cx + rx * Math.cos(a0), cy + ry * Math.sin(a0));
    const last = this.pts[this.pts.length - 1];
    if (Math.hypot(last.x - start.x, last.y - start.y) > 1e-6) this.pts.push(start);
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9));
    const step = (a1 - a0) / n;
    const k = (4 / 3) * Math.tan(step / 4);
    for (let i = 0; i < n; i++) {
      const t0 = a0 + i * step;
      const t1 = t0 + step;
      const from = this.pts[this.pts.length - 1];
      from.out = pt(from.x - k * rx * Math.sin(t0), from.y + k * ry * Math.cos(t0));
      const to = pt(cx + rx * Math.cos(t1), cy + ry * Math.sin(t1));
      to.in = pt(to.x + k * rx * Math.sin(t1), to.y - k * ry * Math.cos(t1));
      this.pts.push(to);
    }
    return this;
  }
  close(): PenSub {
    const first = this.pts[0];
    const last = this.pts[this.pts.length - 1];
    if (this.pts.length > 1 && Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) {
      if (last.in) first.in = last.in;
      this.pts.pop();
    }
    return { closed: true, points: this.pts };
  }
}
export const from = (x: number, y: number) => new Outline(x, y);

export function roundRect(x: number, y: number, w: number, h: number, r: number): PenSub {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0) return poly([pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)]);
  return from(x + r, y)
    .line(x + w - r, y)
    .arc(x + w - r, y + r, r, r, -Math.PI / 2, 0)
    .line(x + w, y + h - r)
    .arc(x + w - r, y + h - r, r, r, 0, Math.PI / 2)
    .line(x + r, y + h)
    .arc(x + r, y + h - r, r, r, Math.PI / 2, Math.PI)
    .line(x, y + r)
    .arc(x + r, y + r, r, r, Math.PI, Math.PI * 1.5)
    .close();
}

export const ellipse = (cx: number, cy: number, rx: number, ry: number): PenSub => ellipsePath(cx, cy, rx, ry)[0];

/** A polygon (clockwise on screen) with every corner rounded by a true arc of radius r. */
export function roundedPoly(points: PenPoint[], r: number): PenSub {
  const n = points.length;
  let o: Outline | null = null;
  for (let i = 0; i < n; i++) {
    const v = points[i];
    const p = points[(i + n - 1) % n];
    const q = points[(i + 1) % n];
    const u1 = norm(p.x - v.x, p.y - v.y);
    const u2 = norm(q.x - v.x, q.y - v.y);
    const theta = Math.acos(Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y)));
    const d = r / Math.tan(theta / 2);
    const bis = norm(u1.x + u2.x, u1.y + u2.y);
    const h = r / Math.sin(theta / 2);
    const c = pt(v.x + bis.x * h, v.y + bis.y * h);
    const t1 = pt(v.x + u1.x * d, v.y + u1.y * d);
    const t2 = pt(v.x + u2.x * d, v.y + u2.y * d);
    const a1 = Math.atan2(t1.y - c.y, t1.x - c.x);
    let a2 = Math.atan2(t2.y - c.y, t2.x - c.x);
    while (a2 - a1 > Math.PI) a2 -= TAU;
    while (a2 - a1 < -Math.PI) a2 += TAU;
    if (!o) o = from(t1.x, t1.y);
    else o.line(t1.x, t1.y);
    o.arc(c.x, c.y, r, r, a1, a2);
  }
  return o!.close();
}
function norm(x: number, y: number): PenPoint {
  const l = Math.hypot(x, y) || 1;
  return pt(x / l, y / l);
}

/** A curved band: the part of a ring (centre cx, cy; radii R and r) within `half` radians either side of straight up. */
export function ringSegment(cx: number, cy: number, R: number, r: number, half: number): PenSub {
  const a0 = -Math.PI / 2 - half;
  const a1 = -Math.PI / 2 + half;
  const s = polar(cx, cy, R, a0);
  return from(s.x, s.y).arc(cx, cy, R, R, a0, a1).arc(cx, cy, r, r, a1, a0).close();
}

/** A hole: the inner outline runs the other way, so the shape is filled only between them. */
export const hole = (outer: PenSub, inner: PenSub): PenPath => [outer, reverseSub(inner)];

/** A closed band whose top edge is a smooth curve through `top` (left to right), down to the bottom at `bottom`. */
function curvedTop(top: PenPoint[], bottom: number): PenSub {
  const pts = top.map((q, i) => (i === 0 || i === top.length - 1 ? pt(q.x, q.y) : makeAuto(q)));
  const last = top[top.length - 1];
  return applyAuto([{ closed: true, points: [...pts, pt(last.x, bottom), pt(top[0].x, bottom)] }])[0];
}

/** Points of a sine wave across [x0, x1] at height y, amplitude a, `waves` full waves. */
export function sine(x0: number, x1: number, y: number, a: number, waves: number, steps = waves * 4): PenPoint[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return pt(x0 + (x1 - x0) * t, y - a * Math.sin(t * waves * TAU));
  });
}

/** A smooth closed band between two smooth curves (top left→right, bottom right→left). */
export function smoothBand(top: PenPoint[], bottom: PenPoint[]): PenSub {
  const mark = (list: PenPoint[]) => list.map((q, i) => (i === 0 || i === list.length - 1 ? pt(q.x, q.y) : makeAuto(q)));
  return applyAuto([{ closed: true, points: [...mark(top), ...mark(bottom)] }])[0];
}

/* ---------- the library ---------- */

interface Spec {
  id: string;
  label: string;
  group: string;
  path: PenPath;
}

const ALL: MadeForId[] = MADE_FOR.map((c) => c.id);

const specs: Spec[] = [];
const add = (group: string, id: string, label: string, path: PenPath | PenSub) => specs.push({ id, label, group, path: Array.isArray(path) ? path : [path] });

/* Basic shapes */
{
  const g = "Basic shapes";
  add(g, "circle", "Circle", ellipse(50, 50, 50, 50));
  add(g, "oval", "Oval", ellipse(75, 50, 75, 50));
  add(g, "square", "Square", roundRect(0, 0, 100, 100, 0));
  add(g, "square-round-s", "Rounded square, soft", roundRect(0, 0, 100, 100, 10));
  add(g, "square-round-m", "Rounded square", roundRect(0, 0, 100, 100, 22));
  add(g, "square-round-l", "Rounded square, round", roundRect(0, 0, 100, 100, 38));
  add(g, "rect", "Rectangle", roundRect(0, 0, 200, 100, 0));
  add(g, "rect-round", "Rounded rectangle", roundRect(0, 0, 200, 100, 18));
  add(g, "pill", "Pill", roundRect(0, 0, 300, 100, 50));
  add(g, "triangle", "Triangle", regular(3));
  add(g, "triangle-right", "Right triangle", poly([pt(0, 0), pt(100, 100), pt(0, 100)]));
  add(g, "triangle-tall", "Tall triangle", poly([pt(50, 0), pt(100, 200), pt(0, 200)]));
  add(g, "triangle-round", "Rounded triangle", roundedPoly(regular(3).points, 12));
  add(g, "diamond", "Diamond", poly([pt(50, 0), pt(100, 70), pt(50, 140), pt(0, 70)]));
  add(g, "rhombus", "Rhombus", poly([pt(50, 0), pt(100, 50), pt(50, 100), pt(0, 50)]));
  add(g, "pentagon", "Pentagon", regular(5));
  add(g, "hexagon", "Hexagon", regular(6));
  add(g, "hexagon-flat", "Hexagon, flat top", regular(6, 50, 0));
  add(g, "heptagon", "Heptagon", regular(7));
  add(g, "octagon", "Octagon", regular(8, 50, -Math.PI / 2 + Math.PI / 8));
  add(g, "decagon", "Decagon", regular(10));
  add(g, "dodecagon", "Dodecagon", regular(12));
  add(g, "parallelogram", "Parallelogram", poly([pt(40, 0), pt(200, 0), pt(160, 100), pt(0, 100)]));
  add(g, "trapezoid", "Trapezoid", poly([pt(40, 0), pt(160, 0), pt(200, 100), pt(0, 100)]));
  add(g, "semicircle", "Semicircle", from(0, 50).arc(50, 50, 50, 50, Math.PI, TAU).close());
  add(g, "quarter-circle", "Quarter circle", from(0, 100).line(0, 0).arc(0, 100, 100, 100, -Math.PI / 2, 0).close());
  add(g, "ring", "Ring", hole(ellipse(50, 50, 50, 50), ellipse(50, 50, 36, 36)));
  add(g, "ring-thin", "Thin ring", hole(ellipse(50, 50, 50, 50), ellipse(50, 50, 44, 44)));
  add(g, "arch", "Arch", from(0, 50).arc(50, 50, 50, 50, Math.PI, TAU).line(86, 50).arc(50, 50, 36, 36, 0, -Math.PI).close());
  add(g, "crescent", "Crescent", from(50, 0).arc(50, 50, 50, 50, -Math.PI / 2, -Math.PI * 1.5).arc(50, 50, 22, 50, Math.PI / 2, Math.PI * 1.5).close());
  add(g, "plus", "Plus", poly([pt(35, 0), pt(65, 0), pt(65, 35), pt(100, 35), pt(100, 65), pt(65, 65), pt(65, 100), pt(35, 100), pt(35, 65), pt(0, 65), pt(0, 35), pt(35, 35)]));
  add(g, "cross-x", "X cross", (() => {
    const s = 14;
    return poly([pt(s, 0), pt(50, 50 - s), pt(100 - s, 0), pt(100, s), pt(50 + s, 50), pt(100, 100 - s), pt(100 - s, 100), pt(50, 50 + s), pt(s, 100), pt(0, 100 - s), pt(50 - s, 50), pt(0, s)]);
  })());
  add(g, "kite", "Kite", poly([pt(50, 0), pt(100, 45), pt(50, 160), pt(0, 45)]));
  add(g, "drop", "Drop", from(50, 0).curve(50, 0, 100, 60, 100, 90).arc(50, 90, 50, 50, 0, Math.PI).curve(0, 60, 50, 0, 50, 0).close());
}

/* Stars & bursts */
{
  const g = "Stars & bursts";
  add(g, "star-4", "Star, 4 points", star(4, 50, 20));
  add(g, "star-4-thin", "Sparkle, straight", star(4, 50, 10));
  add(g, "star-5", "Star", star(5, 50, 20));
  add(g, "star-5-fat", "Star, bold", star(5, 50, 28));
  add(g, "star-6", "Star, 6 points", star(6, 50, 26));
  add(g, "star-7", "Star, 7 points", star(7, 50, 28));
  add(g, "star-8", "Star, 8 points", star(8, 50, 30));
  add(g, "star-10", "Star, 10 points", star(10, 50, 34));
  add(g, "star-12", "Star, 12 points", star(12, 50, 38));
  add(g, "burst-16", "Burst", star(16, 50, 40));
  add(g, "burst-24", "Burst, fine", star(24, 50, 43));
  add(g, "seal", "Seal", (() => {
    // A scalloped circle: 20 even half-round bumps.
    const n = 20;
    const start = polar(50, 50, 45, -Math.PI / 2);
    const o = from(start.x, start.y);
    for (let i = 0; i < n; i++) {
      const mid = -Math.PI / 2 + ((i + 0.5) * TAU) / n;
      const c = polar(50, 50, 45 * Math.cos(Math.PI / n), mid);
      const r = 45 * Math.sin(Math.PI / n);
      o.arc(c.x, c.y, r, r, mid - Math.PI / 2, mid + Math.PI / 2);
    }
    return o.close();
  })());
  add(g, "sparkle", "Sparkle", (() => {
    // Four points joined by inward curves.
    const o = from(50, 0);
    const tips = [pt(100, 50), pt(50, 100), pt(0, 50), pt(50, 0)];
    let prev = pt(50, 0);
    for (const t of tips) {
      o.curve(prev.x + (50 - prev.x) * 0.55, prev.y + (50 - prev.y) * 0.55, t.x + (50 - t.x) * 0.55, t.y + (50 - t.y) * 0.55, t.x, t.y);
      prev = t;
    }
    return o.close();
  })());
  add(g, "sunburst", "Sunburst rays", Array.from({ length: 16 }, (_, i) => {
    const a = (i * TAU) / 16 - Math.PI / 2;
    const w = Math.PI / 40;
    return poly([polar(50, 50, 10, a - w * 0.4), polar(50, 50, 50, a - w), polar(50, 50, 50, a + w), polar(50, 50, 10, a + w * 0.4)]);
  }));
  add(g, "asterisk", "Asterisk", Array.from({ length: 3 }, (_, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const t = 8;
    return poly([pt(50 + ux * 50 - uy * t, 50 + uy * 50 + ux * t), pt(50 + ux * 50 + uy * t, 50 + uy * 50 - ux * t), pt(50 - ux * 50 + uy * t, 50 - uy * 50 - ux * t), pt(50 - ux * 50 - uy * t, 50 - uy * 50 + ux * t)]);
  }));
}

/* Arrows */
{
  const g = "Arrows";
  add(g, "arrow", "Arrow", poly([pt(0, 30), pt(120, 30), pt(120, 0), pt(200, 50), pt(120, 100), pt(120, 70), pt(0, 70)]));
  add(g, "arrow-thin", "Arrow, thin", poly([pt(0, 42), pt(160, 42), pt(160, 20), pt(200, 50), pt(160, 80), pt(160, 58), pt(0, 58)]));
  add(g, "arrow-double", "Double arrow", poly([pt(0, 50), pt(60, 0), pt(60, 30), pt(140, 30), pt(140, 0), pt(200, 50), pt(140, 100), pt(140, 70), pt(60, 70), pt(60, 100)]));
  add(g, "arrow-notched", "Notched arrow", poly([pt(0, 25), pt(120, 25), pt(120, 0), pt(200, 50), pt(120, 100), pt(120, 75), pt(0, 75), pt(25, 50)]));
  add(g, "arrow-head", "Arrowhead", poly([pt(0, 0), pt(100, 50), pt(0, 100), pt(25, 50)]));
  add(g, "arrow-chevron", "Chevron arrow", poly([pt(0, 0), pt(40, 0), pt(100, 50), pt(40, 100), pt(0, 100), pt(60, 50)]));
  add(g, "arrow-chevron-2", "Double chevron arrow", [poly([pt(0, 0), pt(35, 0), pt(85, 50), pt(35, 100), pt(0, 100), pt(50, 50)]), poly([pt(60, 0), pt(95, 0), pt(145, 50), pt(95, 100), pt(60, 100), pt(110, 50)])]);
  add(g, "arrow-up", "Arrow, wide", poly([pt(50, 0), pt(100, 55), pt(70, 55), pt(70, 100), pt(30, 100), pt(30, 55), pt(0, 55)]));
  add(g, "arrow-curved", "Curved arrow", (() => {
    // A quarter arc band ending in a head.
    const o = from(0, 100).arc(100, 100, 100, 100, Math.PI, Math.PI * 1.5).line(100, -20).line(140, 15).line(100, 50).line(100, 30).arc(100, 100, 70, 70, -Math.PI / 2, -Math.PI).line(0, 100);
    return o.close();
  })());
  add(g, "arrow-speed", "Speed arrow", poly([pt(30, 0), pt(150, 0), pt(200, 50), pt(150, 100), pt(30, 100), pt(80, 50)]));
  add(g, "pointer", "Pointer tag", poly([pt(0, 0), pt(150, 0), pt(200, 50), pt(150, 100), pt(0, 100)]));
  add(g, "arrow-triangle", "Triangle pointer", poly([pt(0, 0), pt(100, 0), pt(50, 60)]));
}

/* Chevrons & stripes */
{
  const g = "Chevrons & stripes";
  const chevron = (t: number, depth = 60) => poly([pt(0, 0), pt(100, depth), pt(200, 0), pt(200, t), pt(100, depth + t), pt(0, t)]);
  add(g, "chevron-thin", "Chevron, thin", chevron(14));
  add(g, "chevron", "Chevron", chevron(28));
  add(g, "chevron-thick", "Chevron, bold", chevron(50));
  add(g, "chevron-up", "Chevron, upward", poly([pt(0, 60), pt(100, 0), pt(200, 60), pt(200, 88), pt(100, 28), pt(0, 88)]));
  add(g, "chevron-2", "Double chevron", [chevron(20), poly([pt(0, 40), pt(100, 100), pt(200, 40), pt(200, 60), pt(100, 120), pt(0, 60)])]);
  add(g, "chevron-3", "Triple chevron", [0, 1, 2].map((i) => poly([pt(0, i * 36), pt(100, 60 + i * 36), pt(200, i * 36), pt(200, i * 36 + 18), pt(100, 78 + i * 36), pt(0, i * 36 + 18)])));
  add(g, "slash", "Slash", poly([pt(60, 0), pt(100, 0), pt(40, 200), pt(0, 200)]));
  add(g, "slash-2", "Double slash", [poly([pt(60, 0), pt(90, 0), pt(30, 200), pt(0, 200)]), poly([pt(110, 0), pt(140, 0), pt(80, 200), pt(50, 200)])]);
  add(g, "slash-3", "Triple slash", [0, 1, 2].map((i) => poly([pt(60 + i * 45, 0), pt(85 + i * 45, 0), pt(25 + i * 45, 200), pt(i * 45, 200)])));
  add(g, "stripe-taper", "Tapered stripe", poly([pt(0, 0), pt(300, 12), pt(300, 18), pt(0, 30)]));
  add(g, "stripe-taper-2", "Tapered stripes", [poly([pt(0, 0), pt(300, 10), pt(300, 14), pt(0, 22)]), poly([pt(0, 34), pt(300, 22), pt(300, 26), pt(0, 52)])]);
  add(g, "speed-lines", "Speed lines", [0, 1, 2].map((i) => poly([pt(i * 30, i * 30), pt(300, i * 30 + 6), pt(300, i * 30 + 12), pt(i * 30, i * 30 + 18)])));
  add(g, "zigzag-band", "Zigzag band", poly([...Array.from({ length: 9 }, (_, i) => pt(i * 40, i % 2 ? 40 : 0)), ...Array.from({ length: 9 }, (_, i) => pt((8 - i) * 40, (8 - i) % 2 ? 64 : 24))]));
  add(g, "wave-band", "Wave band", smoothBand(sine(0, 300, 20, 18, 2), sine(0, 300, 50, 18, 2).reverse()));
  add(g, "wave-line", "Wave line, thin", smoothBand(sine(0, 300, 20, 16, 3), sine(0, 300, 30, 16, 3).reverse()));
  add(g, "band-angled", "Angled band", poly([pt(0, 40), pt(300, 0), pt(300, 50), pt(0, 90)]));
  add(g, "racing-stripes", "Racing stripes", [poly([pt(0, 0), pt(40, 0), pt(40, 300), pt(0, 300)]), poly([pt(55, 0), pt(70, 0), pt(70, 300), pt(55, 300)]), poly([pt(85, 0), pt(125, 0), pt(125, 300), pt(85, 300)])]);
  add(g, "pinstripes", "Pinstripe pair", [poly([pt(0, 0), pt(300, 0), pt(300, 8), pt(0, 8)]), poly([pt(0, 20), pt(300, 20), pt(300, 28), pt(0, 28)])]);
  add(g, "hockey-band", "Band with lines", [poly([pt(0, 0), pt(300, 0), pt(300, 8), pt(0, 8)]), poly([pt(0, 18), pt(300, 18), pt(300, 62), pt(0, 62)]), poly([pt(0, 72), pt(300, 72), pt(300, 80), pt(0, 80)])]);
}

/* Badges & shields */
{
  const g = "Badges & shields";
  add(g, "shield", "Shield", from(0, 0).line(100, 0).line(100, 50).curve(100, 85, 70, 105, 50, 120).curve(30, 105, 0, 85, 0, 50).close());
  add(g, "shield-heater", "Shield, pointed", from(0, 0).line(100, 0).line(100, 40).curve(100, 80, 75, 105, 50, 125).curve(25, 105, 0, 80, 0, 40).close());
  add(g, "shield-round", "Shield, rounded", from(0, 15).arc(15, 15, 15, 15, Math.PI, Math.PI * 1.5).line(85, 0).arc(85, 15, 15, 15, -Math.PI / 2, 0).line(100, 60).curve(100, 95, 65, 112, 50, 120).curve(35, 112, 0, 95, 0, 60).close());
  add(g, "shield-notch", "Shield, notched top", from(0, 0).line(30, 0).line(50, 12).line(70, 0).line(100, 0).line(100, 55).curve(100, 90, 70, 108, 50, 120).curve(30, 108, 0, 90, 0, 55).close());
  add(g, "shield-flat", "Shield, flat base", poly([pt(0, 0), pt(100, 0), pt(100, 80), pt(50, 110), pt(0, 80)]));
  add(g, "crest", "Crest", from(0, 10).arc(16.67, 10, 16.67, 10, Math.PI, TAU).arc(50, 10, 16.67, 10, Math.PI, TAU).arc(83.33, 10, 16.67, 10, Math.PI, TAU).line(100, 60).curve(100, 95, 65, 112, 50, 125).curve(35, 112, 0, 95, 0, 60).close());
  add(g, "badge-circle", "Circle badge", [...hole(ellipse(50, 50, 50, 50), ellipse(50, 50, 44, 44)), ellipse(50, 50, 39, 39)]);
  add(g, "badge-hexagon", "Hexagon badge", [...hole(regular(6, 50, 0), regular(6, 44, 0)), regular(6, 39, 0)]);
  add(g, "badge-octagon", "Octagon badge", [...hole(regular(8, 50, Math.PI / 8 - Math.PI / 2), regular(8, 44, Math.PI / 8 - Math.PI / 2)), regular(8, 39, Math.PI / 8 - Math.PI / 2)]);
  add(g, "badge-diamond", "Diamond badge", [...hole(regular(4, 50), regular(4, 43)), regular(4, 36)]);
  add(g, "badge-star", "Star badge", [...hole(ellipse(50, 50, 50, 50), ellipse(50, 50, 44, 44)), star(5, 36, 15)]);
  add(g, "pennant", "Pennant", poly([pt(0, 0), pt(200, 40), pt(0, 80)]));
  add(g, "tag-round", "Rounded tag", from(30, 0).line(200, 0).line(200, 100).line(30, 100).line(0, 50).close());
  add(g, "plate", "Number plate", hole(roundRect(0, 0, 200, 120, 16), roundRect(8, 8, 184, 104, 10)));
}

/* Banners & ribbons */
{
  const g = "Banners & ribbons";
  add(g, "banner", "Banner", poly([pt(0, 0), pt(300, 0), pt(280, 40), pt(300, 80), pt(0, 80), pt(20, 40)]));
  add(g, "banner-folded", "Folded banner", [
    poly([pt(40, 0), pt(260, 0), pt(260, 70), pt(40, 70)]),
    poly([pt(0, 20), pt(60, 20), pt(60, 90), pt(0, 90), pt(15, 55)]),
    poly([pt(240, 20), pt(300, 20), pt(285, 55), pt(300, 90), pt(240, 90)]),
  ]);
  add(g, "banner-arc", "Curved banner", ringSegment(150, 320, 300, 240, 0.48));
  add(g, "banner-wave", "Wavy banner", smoothBand(sine(0, 300, 20, 14, 1), sine(0, 300, 80, 14, 1).reverse()));
  add(g, "swallowtail", "Swallowtail flag", poly([pt(0, 0), pt(200, 0), pt(160, 50), pt(200, 100), pt(0, 100)]));
  add(g, "ribbon-tail", "Ribbon tail", poly([pt(0, 0), pt(60, 0), pt(60, 140), pt(30, 115), pt(0, 140)]));
  add(g, "name-bar", "Name bar, angled", poly([pt(30, 0), pt(300, 0), pt(270, 60), pt(0, 60)]));
  add(g, "name-bar-round", "Name bar, rounded", roundRect(0, 0, 300, 60, 30));
  add(g, "name-bar-cut", "Name bar, cut corners", poly([pt(20, 0), pt(280, 0), pt(300, 20), pt(300, 40), pt(280, 60), pt(20, 60), pt(0, 40), pt(0, 20)]));
  add(g, "tab", "Tab", poly([pt(30, 0), pt(170, 0), pt(200, 60), pt(0, 60)]));
  add(g, "arc-band", "Arc band, thin", ringSegment(150, 320, 300, 282, 0.5));
  add(g, "label-point", "Label with point", poly([pt(0, 0), pt(240, 0), pt(240, 60), pt(140, 60), pt(120, 85), pt(100, 60), pt(0, 60)]));
}

/* Frames & corners */
{
  const g = "Frames & corners";
  add(g, "frame-rect", "Frame", hole(roundRect(0, 0, 160, 200, 0), roundRect(10, 10, 140, 180, 0)));
  add(g, "frame-round", "Rounded frame", hole(roundRect(0, 0, 160, 200, 24), roundRect(10, 10, 140, 180, 16)));
  add(g, "frame-circle", "Circle frame", hole(ellipse(50, 50, 50, 50), ellipse(50, 50, 40, 40)));
  add(g, "frame-hexagon", "Hexagon frame", hole(regular(6), regular(6, 40)));
  add(g, "frame-diamond", "Diamond frame", hole(regular(4), regular(4, 38)));
  add(g, "frame-octagon", "Octagon frame", hole(regular(8, 50, Math.PI / 8 - Math.PI / 2), regular(8, 41, Math.PI / 8 - Math.PI / 2)));
  add(g, "corner-l", "Corner bracket", poly([pt(0, 0), pt(100, 0), pt(100, 14), pt(14, 14), pt(14, 100), pt(0, 100)]));
  add(g, "corner-round", "Corner bracket, rounded", from(0, 100).line(0, 40).arc(40, 40, 40, 40, Math.PI, Math.PI * 1.5).line(100, 0).line(100, 14).line(40, 14).arc(40, 40, 26, 26, -Math.PI / 2, -Math.PI).line(14, 100).close());
  add(g, "corner-cut", "Corner triangle", poly([pt(0, 0), pt(100, 0), pt(0, 100)]));
  add(g, "corner-tech", "Tech corner", poly([pt(0, 30), pt(30, 0), pt(100, 0), pt(100, 10), pt(34, 10), pt(10, 34), pt(10, 100), pt(0, 100)]));
  add(g, "bracket-side", "Side bracket", poly([pt(0, 0), pt(40, 0), pt(40, 12), pt(12, 12), pt(12, 188), pt(40, 188), pt(40, 200), pt(0, 200)]));
  add(g, "corner-notch", "Corner notch", poly([pt(0, 0), pt(100, 0), pt(100, 30), pt(30, 30), pt(30, 100), pt(0, 100)]));
}

/* Panels & edges: pieces that make up a jersey's layout */
{
  const g = "Panels & edges";
  add(g, "side-panel", "Side panel", poly([pt(0, 0), pt(40, 0), pt(60, 300), pt(0, 300)]));
  add(g, "side-panel-curve", "Side panel, curved", from(0, 0).line(30, 0).curve(70, 100, 70, 200, 50, 300).line(0, 300).close());
  add(g, "side-panel-arrow", "Side panel, pointed", poly([pt(0, 0), pt(30, 0), pt(60, 150), pt(30, 300), pt(0, 300)]));
  add(g, "yoke", "Shoulder yoke", from(0, 0).line(300, 0).line(300, 50).curve(220, 90, 80, 90, 0, 50).close());
  add(g, "yoke-v", "Shoulder yoke, V", poly([pt(0, 0), pt(300, 0), pt(300, 40), pt(150, 100), pt(0, 40)]));
  add(g, "hem-wave", "Hem, wave", curvedTop(sine(0, 300, 30, 16, 2), 80));
  add(g, "hem-zigzag", "Hem, zigzag", poly([...Array.from({ length: 11 }, (_, i) => pt(i * 30, i % 2 ? 10 : 40)), pt(300, 80), pt(0, 80)]));
  add(g, "hem-angled", "Hem, angled", poly([pt(0, 60), pt(300, 0), pt(300, 90), pt(0, 90)]));
  add(g, "hem-arc", "Hem, arc", from(0, 40).curve(100, 0, 200, 0, 300, 40).line(300, 90).line(0, 90).close());
  add(g, "sleeve-band", "Sleeve band", poly([pt(0, 0), pt(200, 0), pt(200, 30), pt(0, 30)]));
  add(g, "collar-v", "Collar V", poly([pt(0, 0), pt(30, 0), pt(100, 90), pt(170, 0), pt(200, 0), pt(100, 130)]));
  add(g, "split-diagonal", "Diagonal split", poly([pt(0, 0), pt(200, 0), pt(0, 300)]));
  add(g, "sash", "Sash", poly([pt(0, 0), pt(70, 0), pt(300, 300), pt(230, 300)]));
  add(g, "torn-edge", "Torn edge", (() => {
    // An even, deterministic ragged edge (no randomness, so the same each time).
    const top: PenPoint[] = [];
    for (let i = 0; i <= 24; i++) top.push(pt(i * 12.5, 20 + 10 * Math.sin(i * 1.7) + 6 * Math.sin(i * 4.1)));
    return poly([...top, pt(300, 80), pt(0, 80)]);
  })());
  add(g, "steps", "Fading bars", [0, 1, 2, 3, 4].map((i) => poly([pt(0, i * 24), pt(300, i * 24), pt(300, i * 24 + 16 - i * 3), pt(0, i * 24 + 16 - i * 3)])));
}

/* ---------- fitted to the box, as library entries ---------- */

/** Each shape fitted tightly into the 0–100 box, with its natural height ÷ width. */
export const BASIC_SHAPES: ShapeDef[] = specs.map((s) => {
  const b = pathBounds(s.path)!;
  const fit = s.path.map((sub) => ({
    ...sub,
    points: sub.points.map((q) => {
      const f = (p: { x: number; y: number }) => ({ x: ((p.x - b.x) / b.w) * 100, y: ((p.y - b.y) / b.h) * 100 });
      return { ...f(q), ...(q.in ? { in: f(q.in) } : {}), ...(q.out ? { out: f(q.out) } : {}) };
    }),
  }));
  return { id: `bs-${s.id}`, label: s.label, group: s.group, path: penToD(fit), square: true, ratio: Math.round((b.h / b.w) * 1000) / 1000, madeFor: ALL };
});

export const BASIC_SHAPE_GROUPS: string[] = [...new Set(BASIC_SHAPES.map((s) => s.group))];
