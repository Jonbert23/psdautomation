import { describe, expect, it } from "vitest";
import {
  bendSegment,
  bezierAt,
  constrain45,
  cubic,
  applyAuto,
  deletePoints,
  deleteSplit,
  fitFreehand,
  makeAuto,
  dist,
  ellipsePath,
  insertPoint,
  moveHandle,
  nearestOnSegment,
  parseD,
  pathBounds,
  penToD,
  rectPath,
  reverseSub,
  segments,
  type PenPath,
} from "../shared/penPath";

/** Points along every segment, to compare two paths' drawn shapes. */
function sample(p: PenPath, n = 24) {
  const out: { x: number; y: number }[] = [];
  for (const s of p) for (const [i, j] of segments(s)) for (let k = 0; k <= n; k++) out.push(bezierAt(cubic(s.points[i], s.points[j]), k / n));
  return out;
}
const near = (pts: { x: number; y: number }[], q: { x: number; y: number }) => Math.min(...pts.map((p) => dist(p, q)));

const wave: PenPath = [
  {
    closed: false,
    points: [
      { x: 0, y: 50, out: { x: 20, y: 0 } },
      { x: 50, y: 50, in: { x: 30, y: 100 }, out: { x: 70, y: 0 }, smooth: true },
      { x: 100, y: 50, in: { x: 80, y: 100 } },
    ],
  },
];

describe("pen paths", () => {
  it("writes lines and curves as SVG path data and reads them back", () => {
    const d = penToD(wave);
    expect(d).toBe("M0 50C20 0 30 100 50 50C70 0 80 100 100 50");
    const back = parseD(d);
    expect(back[0].points).toHaveLength(3);
    expect(back[0].points[1].smooth).toBe(true);
    expect(penToD(back)).toBe(d);
    expect(penToD(rectPath(0, 0, 10, 20))).toBe("M0 0L10 0L10 20L0 20Z");
  });

  it("reads every SVG command, relative ones too, and merges a closing point onto the first", () => {
    const p = parseD("m10 10 h20 v20 l-20 0 z M50 50 Q60 40 70 50 T90 50 S100 60 110 50 C120 40 130 40 140 50 A10 10 0 0 1 160 50");
    expect(p).toHaveLength(2);
    expect(p[0].closed).toBe(true);
    expect(p[0].points.map((q) => [q.x, q.y])).toEqual([[10, 10], [30, 10], [30, 30], [10, 30]]);
    const end = p[1].points[p[1].points.length - 1];
    expect(end.x).toBeCloseTo(160, 6);
    expect(end.y).toBeCloseTo(50, 6);
    // The arc's top passes through (150, 40).
    expect(near(sample(p), { x: 150, y: 40 })).toBeLessThan(0.05);
    const closedCurve = parseD("M0 0C10 -10 20 -10 30 0C20 10 10 10 0 0Z");
    expect(closedCurve[0].points).toHaveLength(2);
    expect(closedCurve[0].points[0].in).toEqual({ x: 10, y: 10 });
  });

  it("adds a point on a curve without changing the shape", () => {
    const before = sample(wave, 400);
    const { path, index } = insertPoint(wave, 0, 0, 0.3);
    expect(index).toBe(1);
    expect(path[0].points).toHaveLength(4);
    for (const q of sample(path)) expect(near(before, q)).toBeLessThan(0.6);
    // On a straight closing segment the new point is a corner in the middle.
    const sq = insertPoint(rectPath(0, 0, 10, 10), 0, 3, 0.5);
    expect(sq.index).toBe(4);
    expect(sq.path[0].points[4]).toEqual({ x: 0, y: 5 });
  });

  it("measures curves exactly, not by their handles", () => {
    const b = pathBounds(wave)!;
    expect(b.x).toBe(0);
    expect(b.w).toBe(100);
    expect(b.y).toBeGreaterThan(20);
    expect(b.y + b.h).toBeLessThan(80);
    const e = pathBounds(ellipsePath(50, 50, 40, 20))!;
    expect(e.x).toBeCloseTo(10, 5);
    expect(e.h).toBeCloseTo(40, 5);
  });

  it("finds the nearest place on a segment", () => {
    const hit = nearestOnSegment(wave[0].points[0], wave[0].points[1], bezierAt(cubic(wave[0].points[0], wave[0].points[1]), 0.42));
    expect(hit.d).toBeLessThan(1e-3);
    expect(hit.t).toBeCloseTo(0.42, 2);
  });

  it("keeps a smooth point's handles in line, and breaks them with Alt", () => {
    const q = wave[0].points[1];
    const moved = moveHandle(q, "out", { x: 50, y: 20 }, false);
    expect(moved.in!.x).toBeCloseTo(50, 6);
    expect(moved.in!.y).toBeCloseTo(50 + dist(q.in!, q), 6);
    const broken = moveHandle(q, "out", { x: 50, y: 20 }, true);
    expect(broken.in).toEqual(q.in);
    expect(broken.smooth).toBeUndefined();
  });

  it("bends a segment so the dragged place follows the pointer", () => {
    const line: PenPath = [{ closed: false, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] }];
    const bent = bendSegment(line, 0, 0, 0.5, 0, 30);
    expect(bezierAt(cubic(bent[0].points[0], bent[0].points[1]), 0.5).y).toBeCloseTo(30, 6);
  });

  it("snaps to 45° steps, reverses, and deletes points", () => {
    const c = constrain45({ x: 0, y: 0 }, { x: 10, y: 1 });
    expect(c.y).toBeCloseTo(0, 6);
    const r = reverseSub(wave[0]);
    expect(r.points[0]).toMatchObject({ x: 100, y: 50, out: { x: 80, y: 100 } });
    expect(deletePoints(wave, new Set(["0:1"]))[0].points).toHaveLength(2);
    expect(deletePoints(wave, new Set(["0:0", "0:1"]))).toHaveLength(0);
  });

  it("Curvature Pen points make a smooth S through three clicks", () => {
    const s = applyAuto([{ closed: false, points: [makeAuto({ x: 0, y: 0 }), makeAuto({ x: 0, y: 50 }), makeAuto({ x: 0, y: 100 })] }]);
    // Straight through a straight line of clicks…
    expect(s[0].points[1].in).toEqual({ x: 0, y: 50 - 50 / 3 });
    const S = applyAuto([{ closed: false, points: [makeAuto({ x: 50, y: 0 }), makeAuto({ x: 0, y: 25 }), makeAuto({ x: 50, y: 50 }), makeAuto({ x: 0, y: 75 })] }]);
    const mid = S[0].points[1];
    // …and at a bend the handles stay in one line (smooth), along the line from the point before to the one after.
    expect((mid.in!.y - mid.y) * (mid.out!.x - mid.x)).toBeCloseTo((mid.out!.y - mid.y) * (mid.in!.x - mid.x), 6);
    expect(mid.out!.y).toBeGreaterThan(mid.y);
    // An end bends into its neighbour rather than leaving straight.
    expect(S[0].points[0].out).toBeDefined();
    expect(S[0].points[0].out!.x).not.toBeCloseTo(50 + (0 - 50) / 3, 3);
  });

  it("Delete splits a path the way Photoshop's Direct Selection does", () => {
    const line: PenPath = [{ closed: false, points: [0, 1, 2, 3, 4].map((x) => ({ x: x * 10, y: 0 })) }];
    const two = deleteSplit(line, new Set(["0:2"]));
    expect(two.map((s) => s.points.map((q) => q.x))).toEqual([[0, 10], [30, 40]]);
    const ring = deleteSplit(rectPath(0, 0, 10, 10), new Set(["0:0"]));
    expect(ring).toHaveLength(1);
    expect(ring[0].closed).toBe(false);
    expect(ring[0].points.map((q) => [q.x, q.y])).toEqual([[10, 0], [10, 10], [0, 10]]);
  });

  it("fits a freehand stroke with few points, and closes a loop", () => {
    const wave = Array.from({ length: 200 }, (_, i) => ({ x: i, y: 20 * Math.sin(i / 20) }));
    const p = fitFreehand(wave, 2);
    expect(p[0].points.length).toBeLessThan(25);
    expect(p[0].closed).toBe(false);
    for (const q of wave.filter((_, i) => i % 10 === 0)) expect(near(sample(p, 40), q)).toBeLessThan(3);
    const loop = Array.from({ length: 120 }, (_, i) => ({ x: 50 + 40 * Math.cos((i / 119) * Math.PI * 2), y: 50 + 40 * Math.sin((i / 119) * Math.PI * 2) }));
    expect(fitFreehand(loop, 2)[0].closed).toBe(true);
  });
});
