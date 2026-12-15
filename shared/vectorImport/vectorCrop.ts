import type { ShapeLayer, VectorLayer } from "../design";
import type { Rect } from "../imageMeta";
import { mapD } from "./geom";
import { artBounds } from "./tighten";

/**
 * Cropping a vector element, the same way a picture is cropped: a frame over the whole drawing, and the layer then
 * shows only what is inside the frame. The paths are kept whole (only moved), so the crop can be undone or widened
 * later by cropping again.
 *
 * All sizes here are in the layer box's own drawing size (`w` x `h`, the frame's base size before any stretching).
 */

const ELLIPSE = "M50 0C77.6 0 100 22.4 100 50C100 77.6 77.6 100 50 100C22.4 100 0 77.6 0 50C0 22.4 22.4 0 50 0Z";

/**
 * A plain shape as a one-colour drawing that looks the same (its outline, stretched to the box), so it can be
 * cropped like any other element. Null for a shape that would not look the same: one with a border, rounded
 * corners or a colour tied to a team colour.
 */
export function shapeAsVector(l: ShapeLayer): VectorLayer | null {
  if (l.strokeWidth > 0 || l.colorKey) return null;
  const raw = l.shape === "path" ? l.path : l.shape === "rect" && !l.radius ? "M0 0L100 0L100 100L0 100Z" : l.shape === "ellipse" ? ELLIPSE : null;
  if (!raw) return null;
  // Points written "x y", as the crop reads them.
  const d = raw.replace(/,/g, " ").replace(/(\d)-/g, "$1 -").replace(/\s+/g, " ");
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { shape, path, fill, colorKey, radius, strokeWidth, strokeColor, ...base } = l;
  return { ...base, kind: "vector", vw: 100, vh: 100, fit: "stretch", groups: [{ color: fill, d, original: fill, share: 1 }] };
}

/** How drawing units land in a w x h box, before mirroring: box = o + art * k. */
export function vectorMapping(layer: Pick<VectorLayer, "vw" | "vh" | "fit">, w: number, h: number) {
  if (layer.fit === "stretch") return { ox: 0, oy: 0, kx: w / layer.vw, ky: h / layer.vh };
  const s = layer.fit === "cover" ? Math.max(w / layer.vw, h / layer.vh) : Math.min(w / layer.vw, h / layer.vh);
  return { ox: (w - layer.vw * s) / 2, oy: (h - layer.vh * s) / 2, kx: s, ky: s };
}

/** Does the layer stop at its box (art past the box is hidden)? */
export const clipsToBox = (layer: Pick<VectorLayer, "fit" | "cropped">) => layer.fit === "stretch" || layer.fit === "cover" || !!layer.cropped;

/**
 * Where the crop frame starts and where the whole drawing is, as seen (mirroring included), in box units, plus the
 * drawing's own extent `art` (drawing units). Null when the layer draws nothing.
 */
export function vectorCropStart(layer: VectorLayer, w: number, h: number): { k: Rect; full: Rect; art: [number, number, number, number] } | null {
  const art = artBounds(layer);
  if (!art || !layer.vw || !layer.vh) return null;
  const m = vectorMapping(layer, w, h);
  // The whole drawing, unmirrored, then as seen.
  const fx0 = m.ox + art[0] * m.kx;
  const fy0 = m.oy + art[1] * m.ky;
  const fw = (art[2] - art[0]) * m.kx;
  const fh = (art[3] - art[1]) * m.ky;
  const full = { x: layer.flipX ? w - fx0 - fw : fx0, y: layer.flipY ? h - fy0 - fh : fy0, w: fw, h: fh };
  // The frame starts on what shows now: the drawing, cut to the box when the layer stops at its box.
  const cut = clipsToBox(layer);
  const x0 = cut ? Math.max(0, full.x) : full.x;
  const y0 = cut ? Math.max(0, full.y) : full.y;
  const x1 = cut ? Math.min(w, full.x + full.w) : full.x + full.w;
  const y1 = cut ? Math.min(h, full.y + full.h) : full.y + full.h;
  if (!(x1 > x0) || !(y1 > y0)) return null;
  return { k: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, full, art };
}

/**
 * The layer's drawing after cropping to frame `k` (as seen, box units). The box itself is moved to the frame by the
 * caller; the art keeps its scale, so nothing inside the frame moves.
 */
export function vectorCropPatch(layer: VectorLayer, w: number, h: number, k: Rect): Pick<VectorLayer, "vw" | "vh" | "groups" | "cropped"> {
  const m = vectorMapping(layer, w, h);
  // The frame unmirrored, in drawing units.
  const kx0 = layer.flipX ? w - k.x - k.w : k.x;
  const ky0 = layer.flipY ? h - k.y - k.h : k.y;
  const ax0 = (kx0 - m.ox) / m.kx;
  const ay0 = (ky0 - m.oy) / m.ky;
  const shift = (d: string) => mapD(d, (x, y) => [x - ax0, y - ay0]);
  return {
    vw: k.w / m.kx,
    vh: k.h / m.ky,
    groups: layer.groups.map((g) => ({ ...g, d: shift(g.d), ...(g.clips?.length ? { clips: g.clips.map(shift) } : {}) })),
    cropped: true,
  };
}

/**
 * The whole drawing as a picture for the crop frame (unmirrored; the frame mirrors it), at most `max` pixels across.
 * `paint` draws a layer into a canvas of the given size.
 */
export function vectorCropPicture(
  layer: VectorLayer,
  art: [number, number, number, number],
  paint: (ctx: CanvasRenderingContext2D, l: VectorLayer, size: { w: number; h: number }) => void,
  max = 1600,
): string {
  const aw = art[2] - art[0];
  const ah = art[3] - art[1];
  const s = max / Math.max(aw, ah);
  const size = { w: Math.max(1, Math.round(aw * s)), h: Math.max(1, Math.round(ah * s)) };
  const c = document.createElement("canvas");
  c.width = size.w;
  c.height = size.h;
  const shift = (d: string) => mapD(d, (x, y) => [x - art[0], y - art[1]]);
  const whole: VectorLayer = {
    ...layer,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    rotation: 0,
    opacity: 1,
    hidden: false,
    flipX: false,
    flipY: false,
    sizing: "stretch",
    fit: "stretch",
    cropped: false,
    vw: aw,
    vh: ah,
    groups: layer.groups.map((g) => ({ ...g, d: shift(g.d), ...(g.clips?.length ? { clips: g.clips.map(shift) } : {}) })),
  };
  paint(c.getContext("2d")!, whole, size);
  return c.toDataURL("image/png");
}
