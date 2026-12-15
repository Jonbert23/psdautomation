import { r2 } from "./types";

/**
 * Geometry on the readers' path data: absolute M/L/C/Z only, numbers in pairs (see PathBuilder and normalisePath).
 */

export type Pt = [number, number];
export type Seg = { t: "L"; p: Pt } | { t: "C"; c1: Pt; c2: Pt; p: Pt };
export interface Sub {
  start: Pt;
  segs: Seg[];
  closed: boolean;
}
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

export function parseD(d: string): Sub[] {
  const out: Sub[] = [];
  let cur: Sub | null = null;
  const re = /([MLCZ])([^MLCZ]*)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const n = (m[2].match(NUM) ?? []).map(Number);
    switch (m[1].toUpperCase()) {
      case "M":
        cur = { start: [n[0], n[1]], segs: [], closed: false };
        out.push(cur);
        break;
      case "L":
        if (cur) cur.segs.push({ t: "L", p: [n[0], n[1]] });
        break;
      case "C":
        if (cur) cur.segs.push({ t: "C", c1: [n[0], n[1]], c2: [n[2], n[3]], p: [n[4], n[5]] });
        break;
      case "Z":
        if (cur) cur.closed = true;
        break;
    }
  }
  return out;
}

export function formatD(subs: Sub[], f: (p: Pt) => Pt = (p) => p): string {
  const P = (p: Pt) => {
    const [x, y] = f(p);
    return `${r2(x)} ${r2(y)}`;
  };
  let s = "";
  for (const sub of subs) {
    s += "M" + P(sub.start);
    for (const g of sub.segs) s += g.t === "L" ? "L" + P(g.p) : `C${P(g.c1)} ${P(g.c2)} ${P(g.p)}`;
    if (sub.closed) s += "Z";
  }
  return s;
}

/** Every point of the path through `f` (fast: works on the text, no parsing into objects). */
export function mapD(d: string, f: (x: number, y: number) => Pt): string {
  return d.replace(/(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?) (-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi, (_, a, b) => {
    const [x, y] = f(Number(a), Number(b));
    return `${r2(x)} ${r2(y)}`;
  });
}

/** Bounds of the path's points and control points (a little loose on curves, never too small). */
export function boxOf(d: string, into?: Box): Box {
  const b = into ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const n = d.match(NUM);
  if (!n) return b;
  for (let i = 0; i + 1 < n.length; i += 2) {
    const x = +n[i];
    const y = +n[i + 1];
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  return b;
}

export const emptyBox = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
export const boxW = (b: Box) => Math.max(0, b.x1 - b.x0);
export const boxH = (b: Box) => Math.max(0, b.y1 - b.y0);
export const boxValid = (b: Box) => b.x1 >= b.x0 && b.y1 >= b.y0;

export function subBox(s: Sub): Box {
  const b = { x0: s.start[0], y0: s.start[1], x1: s.start[0], y1: s.start[1] };
  const add = (p: Pt) => {
    if (p[0] < b.x0) b.x0 = p[0];
    if (p[0] > b.x1) b.x1 = p[0];
    if (p[1] < b.y0) b.y0 = p[1];
    if (p[1] > b.y1) b.y1 = p[1];
  };
  for (const g of s.segs) {
    if (g.t === "C") {
      add(g.c1);
      add(g.c2);
    }
    add(g.p);
  }
  return b;
}

/** Signed area of the control polygon (sign = winding; y down, so positive is clockwise on screen). */
export function subArea(s: Sub): number {
  let a = 0;
  let [px, py] = s.start;
  const step = (q: Pt) => {
    a += px * q[1] - q[0] * py;
    [px, py] = q;
  };
  for (const g of s.segs) {
    if (g.t === "C") {
      step(g.c1);
      step(g.c2);
    }
    step(g.p);
  }
  step(s.start);
  return a / 2;
}

export function reverseSub(s: Sub): Sub {
  const pts: Pt[] = [s.start, ...s.segs.map((g) => g.p)];
  const segs: Seg[] = [];
  for (let i = s.segs.length - 1; i >= 0; i--) {
    const g = s.segs[i];
    const to = pts[i];
    segs.push(g.t === "L" ? { t: "L", p: to } : { t: "C", c1: g.c2, c2: g.c1, p: to });
  }
  return { start: pts[pts.length - 1], segs, closed: s.closed };
}

/**
 * The path turned so its biggest outline winds clockwise, holes keeping their relation to it. Paths normalised this
 * way can be joined into one outline and filled with the non-zero rule without overlaps punching holes.
 */
export function windClockwise(d: string): string {
  const subs = parseD(d);
  if (!subs.length) return d;
  let big = 0;
  let bigAbs = -1;
  for (const s of subs) {
    const a = subArea(s);
    if (Math.abs(a) > bigAbs) {
      bigAbs = Math.abs(a);
      big = a;
    }
  }
  return big < 0 ? formatD(subs.map(reverseSub)) : d;
}

/** True when `inner` lies inside `outer` (by bounds, with a little slack). */
export const boxInside = (inner: Box, outer: Box, slack = 0.5): boolean =>
  inner.x0 >= outer.x0 - slack && inner.y0 >= outer.y0 - slack && inner.x1 <= outer.x1 + slack && inner.y1 <= outer.y1 + slack;

/**
 * A compound path split into its separate pieces: each outline with the holes inside it. Holes are told apart by
 * winding opposite to their outline (non-zero) or by lying inside another outline (even-odd).
 */
export function splitPieces(d: string, evenOdd: boolean): string[] {
  const subs = parseD(d).filter((s) => s.segs.length > 0);
  if (subs.length <= 1) return subs.length ? [d] : [];
  const info = subs.map((s) => ({ s, box: subBox(s), area: subArea(s) }));
  // Biggest first, so an outline is placed before what sits inside it.
  info.sort((a, b) => boxW(b.box) * boxH(b.box) - boxW(a.box) * boxH(a.box));
  const pieces: { outer: (typeof info)[number]; holes: Sub[] }[] = [];
  for (const it of info) {
    // The smallest piece whose outline contains this one.
    let host: (typeof pieces)[number] | undefined;
    for (let i = pieces.length - 1; i >= 0; i--) {
      if (boxInside(it.box, pieces[i].outer.box)) {
        host = pieces[i];
        break;
      }
    }
    const isHole = host && (evenOdd ? true : Math.sign(it.area) !== Math.sign(host.outer.area));
    if (host && isHole) host.holes.push(it.s);
    else pieces.push({ outer: it, holes: [] });
  }
  return pieces.map((p) => formatD([p.outer.s, ...p.holes]));
}
