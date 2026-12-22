import { createId } from "./ids";
import type { DesignLayer, ShapeLayer } from "./design";
import { ellipsePath, mapPath, parseD, pathBounds, penToD, rectPath, type PenPath, type PenPoint, type Pt } from "./penPath";
import { layerBox } from "./render";

/**
 * Between a shape layer and the Pen tool's working path. The tool edits anchors in panel pixels (on the part as it is
 * shown); the layer keeps them in its own 0–100 box, so the path scales with the part like any other shape.
 */

type Size = { w: number; h: number };

/** Can the Pen and Direct Selection tools edit this layer's outline? */
export function isPathEditable(layer: DesignLayer | null | undefined): layer is ShapeLayer {
  return !!layer && layer.kind === "shape" && (layer.shape !== "path" || !!layer.path || !!layer.pen);
}

/** A rounded rectangle as eight anchors (corner arcs as Illustrator draws them). */
function roundRectPath(w: number, h: number, r: number): PenPath {
  if (r <= 0) return rectPath(0, 0, w, h);
  const k = r * 0.5522847498;
  const pts: PenPoint[] = [
    { x: r, y: 0, in: { x: r - k, y: 0 } },
    { x: w - r, y: 0, out: { x: w - r + k, y: 0 } },
    { x: w, y: r, in: { x: w, y: r - k } },
    { x: w, y: h - r, out: { x: w, y: h - r + k } },
    { x: w - r, y: h, in: { x: w - r + k, y: h } },
    { x: r, y: h, out: { x: r - k, y: h } },
    { x: 0, y: h - r, in: { x: 0, y: h - r + k } },
    { x: 0, y: r, out: { x: 0, y: r - k } },
  ];
  return [{ closed: true, points: pts }];
}

/** The layer's outline in its 0–100 box. */
export function boxPath(layer: ShapeLayer, box: Size): PenPath {
  // The anchors are used only while they still match the outline (something else may have rewritten `path`).
  if (layer.pen?.length && (!layer.path || layer.path === penToD(layer.pen))) return layer.pen;
  if (layer.shape === "path" && layer.path) return parseD(layer.path);
  if (layer.shape === "ellipse") return ellipsePath(50, 50, 50, 50);
  // A rounded corner is a share of the shorter side: measure it in pixels, then bring it back to the 0–100 box.
  const r = Math.max(0, Math.min(layer.radius, 0.5)) * Math.min(box.w, box.h);
  if (r > 0 && box.w > 0 && box.h > 0) return mapPath(roundRectPath(box.w, box.h, r), (q) => ({ x: (q.x / box.w) * 100, y: (q.y / box.h) * 100 }));
  return rectPath(0, 0, 100, 100);
}

/** The layer's outline in panel pixels: its box, flips and rotation applied. */
export function layerPath(layer: ShapeLayer, panel: Size, ref: Size): PenPath {
  const box = layerBox(layer, panel, ref);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const a = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return mapPath(boxPath(layer, box), (q) => {
    let lx = (q.x / 100) * box.w - box.w / 2;
    let ly = (q.y / 100) * box.h - box.h / 2;
    if (layer.flipX) lx = -lx;
    if (layer.flipY) ly = -ly;
    return { x: cx + lx * cos - ly * sin, y: cy + lx * sin + ly * cos };
  });
}

/** Smallest box a path keeps, in panel pixels (a straight line still has a box to draw in). */
const MIN_SIDE = 1;

/**
 * The layer fields for a path drawn in panel pixels: a box just around it (turned like the layer, so a rotated
 * shape stays rotated) and the path in that box. Flips are folded into the anchors.
 */
export function pathPatch(path: PenPath, layer: Pick<ShapeLayer, "rotation" | "sizing" | "x" | "y" | "w" | "h">, panel: Size, ref: Size): Partial<ShapeLayer> | null {
  const a = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  // Turn the path back about the old box centre, measure it there, then turn its new centre forward again.
  const old = layerBox({ ...(layer as ShapeLayer) }, panel, ref);
  const ocx = old.x + old.w / 2;
  const ocy = old.y + old.h / 2;
  const unturned = mapPath(path, (q) => {
    const dx = q.x - ocx;
    const dy = q.y - ocy;
    return { x: ocx + dx * cos + dy * sin, y: ocy - dx * sin + dy * cos };
  });
  const b = pathBounds(unturned);
  if (!b) return null;
  let { x: bx, y: by, w: bw, h: bh } = b;
  if (bw < MIN_SIDE) {
    bx -= (MIN_SIDE - bw) / 2;
    bw = MIN_SIDE;
  }
  if (bh < MIN_SIDE) {
    by -= (MIN_SIDE - bh) / 2;
    bh = MIN_SIDE;
  }
  const ux = bx + bw / 2 - ocx;
  const uy = by + bh / 2 - ocy;
  const cx = ocx + ux * cos - uy * sin;
  const cy = ocy + ux * sin + uy * cos;
  const pen = mapPath(unturned, (q) => ({ x: Math.round(((q.x - bx) / bw) * 100 * 1000) / 1000, y: Math.round(((q.y - by) / bh) * 100 * 1000) / 1000 }));
  let w: number;
  let h: number;
  if (layer.sizing === "keep") {
    const s = Math.min(panel.w / ref.w, panel.h / ref.h);
    w = bw / (ref.w * s);
    h = bh / (ref.h * s);
  } else {
    w = bw / panel.w;
    h = bh / panel.h;
  }
  return { shape: "path", pen, path: penToD(pen), x: cx / panel.w - w / 2, y: cy / panel.h - h / 2, w, h, flipX: false, flipY: false };
}

/** A new path layer from a path drawn in panel pixels. Open paths are a line; closed ones are filled. */
export function newPenLayer(path: PenPath, panel: Size, ref: Size, colours: { fill: string; line: string }): ShapeLayer {
  const closed = path.some((s) => s.closed);
  const base: ShapeLayer = {
    id: createId("lyr"),
    kind: "shape",
    name: closed ? "Pen shape" : "Pen line",
    x: 0,
    y: 0,
    w: 0.1,
    h: 0.1,
    rotation: 0,
    opacity: 1,
    sizing: "stretch",
    shape: "path",
    fill: closed ? colours.fill : `${colours.line.slice(0, 7)}00`,
    radius: 0,
    strokeWidth: closed ? 0 : 0.004,
    strokeColor: colours.line,
    strokeUnit: "part",
  };
  return { ...base, ...(pathPatch(path, base, panel, ref) ?? {}) };
}

/** Panel point → a point the path math can use (a plain copy). */
export const pt = (x: number, y: number): Pt => ({ x, y });
