import { describe, expect, it } from "vitest";
import type { ShapeLayer } from "../shared/design";
import { layerPath, newPenLayer, pathPatch, boxPath, isPathEditable } from "../shared/penLayer";
import { parseD, type PenPath } from "../shared/penPath";
import { hitLayer } from "../shared/render";

const panel = { w: 600, h: 800 };
const ref = { w: 300, h: 400 };
const flat = (p: PenPath) => p.flatMap((s) => s.points.flatMap((q) => [q.x, q.y, q.in?.x ?? NaN, q.in?.y ?? NaN, q.out?.x ?? NaN, q.out?.y ?? NaN]));
const close = (a: number[], b: number[]) => a.forEach((v, i) => (Number.isNaN(v) ? expect(Number.isNaN(b[i])).toBe(true) : expect(b[i]).toBeCloseTo(v, 2)));

const drawn: PenPath = [
  {
    closed: true,
    points: [
      { x: 100, y: 120 },
      { x: 300, y: 100, in: { x: 220, y: 60 }, out: { x: 360, y: 130 }, smooth: true },
      { x: 280, y: 400 },
    ],
  },
];

describe("pen layers", () => {
  it("puts a drawn path back exactly where it was drawn", () => {
    const layer = newPenLayer(drawn, panel, ref, { fill: "#c2410c", line: "#1c1917" });
    expect(layer.shape).toBe("path");
    expect(layer.fill).toBe("#c2410c");
    close(flat(drawn), flat(layerPath(layer, panel, ref)));
  });

  it("keeps rotation, folds flips in, and works for layers that keep their proportions", () => {
    for (const extra of [{ rotation: 30 }, { rotation: -75, flipX: true }, { rotation: 10, flipY: true, sizing: "keep" as const }]) {
      const start = { ...newPenLayer(drawn, panel, ref, { fill: "#000000", line: "#000000" }), ...extra } as ShapeLayer;
      const seen = layerPath(start, panel, ref);
      const moved = seen.map((s) => ({ ...s, points: s.points.map((q, i) => (i === 2 ? { ...q, x: q.x + 40, y: q.y - 25 } : q)) }));
      const next = { ...start, ...pathPatch(moved, start, panel, ref) } as ShapeLayer;
      expect(next.rotation).toBe(start.rotation);
      expect(next.flipX).toBe(false);
      close(flat(moved), flat(layerPath(next, panel, ref)));
    }
  });

  it("reads rectangles, rounded rectangles, ellipses and library paths as anchors", () => {
    const rect = { kind: "shape", shape: "rect", radius: 0, x: 0, y: 0, w: 0.5, h: 0.5, rotation: 0, opacity: 1, sizing: "stretch", fill: "#000000", strokeWidth: 0, strokeColor: "#000000", id: "r", name: "r" } as ShapeLayer;
    expect(boxPath(rect, { w: 100, h: 100 })[0].points).toHaveLength(4);
    expect(boxPath({ ...rect, radius: 0.2 }, { w: 100, h: 50 })[0].points).toHaveLength(8);
    expect(boxPath({ ...rect, shape: "ellipse" }, { w: 100, h: 50 })[0].points).toHaveLength(4);
    const lib = { ...rect, shape: "path" as const, path: "M0 0L100 0L50 100Z" };
    expect(boxPath(lib, { w: 10, h: 10 })).toEqual(parseD(lib.path));
    expect(isPathEditable(lib)).toBe(true);
  });

  it("an open line is picked only along its line, and keeps its weight when long and thin", () => {
    const line = newPenLayer([{ closed: false, points: [{ x: 100, y: 400 }, { x: 500, y: 400 }] }], panel, ref, { fill: "#c2410c", line: "#1c1917" });
    expect(line.fill.endsWith("00")).toBe(true);
    expect(line.strokeUnit).toBe("part");
    expect(line.h * panel.h).toBeGreaterThan(0);
    expect(hitLayer(line, { x: 300, y: 400 }, panel, ref, 2)).toBe(true);
    expect(hitLayer(line, { x: 300, y: 430 }, panel, ref, 2)).toBe(false);
  });
});
