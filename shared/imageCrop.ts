import type { ImageLayer } from "./design";
import type { Rect } from "./imageMeta";

/** The part of an image layer's picture that shows: fractions (0-1) of the picture's own width and height. */
export interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP: ImageCrop = { x: 0, y: 0, w: 1, h: 1 };

/** Smallest crop, as a fraction of the picture: keeps a crop from collapsing to nothing. */
const MIN = 0.002;

/** A layer's crop, made safe: inside the picture and never empty. */
export function cropOf(layer: Pick<ImageLayer, "crop">): ImageCrop {
  const c = layer.crop;
  if (!c || !(c.w > 0) || !(c.h > 0)) return FULL_CROP;
  const x = Math.min(1 - MIN, Math.max(0, c.x));
  const y = Math.min(1 - MIN, Math.max(0, c.y));
  return { x, y, w: Math.max(MIN, Math.min(1 - x, c.w)), h: Math.max(MIN, Math.min(1 - y, c.h)) };
}

export function isFullCrop(c: ImageCrop): boolean {
  return c.x <= 1e-4 && c.y <= 1e-4 && c.w >= 1 - 1e-4 && c.h >= 1 - 1e-4;
}

/**
 * Where an image layer's picture lands in its w x h box, as it is seen (mirroring included):
 * `shown` is the cropped picture as drawn (it can run past the box with Fill, which then clips it), and
 * `full` is where the whole uncropped picture would be at the same scale.
 */
export function imagePlacement(
  layer: Pick<ImageLayer, "fit" | "crop" | "flipX" | "flipY">,
  w: number,
  h: number,
  natural: { w: number; h: number },
): { shown: Rect; full: Rect } {
  const c = cropOf(layer);
  const cw = c.w * natural.w;
  const ch = c.h * natural.h;
  let shown: Rect;
  if (layer.fit === "stretch" || !(cw > 0) || !(ch > 0)) shown = { x: 0, y: 0, w, h };
  else {
    const s = layer.fit === "cover" ? Math.max(w / cw, h / ch) : Math.min(w / cw, h / ch);
    shown = { x: (w - cw * s) / 2, y: (h - ch * s) / 2, w: cw * s, h: ch * s };
  }
  const fw = shown.w / c.w;
  const fh = shown.h / c.h;
  // A mirrored layer shows the picture's right edge on the left: the crop's position is read from the other side.
  const dx = layer.flipX ? 1 - c.x - c.w : c.x;
  const dy = layer.flipY ? 1 - c.y - c.h : c.y;
  return { shown, full: { x: shown.x - dx * fw, y: shown.y - dy * fh, w: fw, h: fh } };
}

/** The visible part of the picture in its box: what the crop frame starts on. */
export function visibleRect(shown: Rect, w: number, h: number): Rect {
  const x0 = Math.max(0, shown.x);
  const y0 = Math.max(0, shown.y);
  const x1 = Math.min(w, shown.x + shown.w);
  const y1 = Math.min(h, shown.y + shown.h);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/** The crop that shows exactly the frame `k` of the whole picture placed at `full` (both as seen). */
export function cropFromRect(full: Rect, k: Rect, flip: { flipX?: boolean; flipY?: boolean }): ImageCrop {
  const dx = (k.x - full.x) / full.w;
  const dy = (k.y - full.y) / full.h;
  const dw = k.w / full.w;
  const dh = k.h / full.h;
  return cropOf({ crop: { x: flip.flipX ? 1 - dx - dw : dx, y: flip.flipY ? 1 - dy - dh : dy, w: dw, h: dh } });
}

export type CropHandle = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se" | "move";

/**
 * The crop frame after dragging one of its handles (or the frame itself) by (dx, dy), all in the box's own
 * units. The frame always stays on the picture and at least `min` across; `keepRatio` holds a corner drag
 * to the frame's starting proportions.
 */
export function dragCrop(start: Rect, full: Rect, handle: CropHandle, dx: number, dy: number, min: number, keepRatio = false): Rect {
  const fx1 = full.x + full.w;
  const fy1 = full.y + full.h;
  if (handle === "move") {
    const x = Math.min(fx1 - start.w, Math.max(full.x, start.x + dx));
    const y = Math.min(fy1 - start.h, Math.max(full.y, start.y + dy));
    return { x, y, w: start.w, h: start.h };
  }
  let x0 = start.x;
  let y0 = start.y;
  let x1 = start.x + start.w;
  let y1 = start.y + start.h;
  if (handle.includes("w")) x0 = Math.min(x1 - min, Math.max(full.x, x0 + dx));
  if (handle.includes("e")) x1 = Math.max(x0 + min, Math.min(fx1, x1 + dx));
  if (handle.includes("n")) y0 = Math.min(y1 - min, Math.max(full.y, y0 + dy));
  if (handle.includes("s")) y1 = Math.max(y0 + min, Math.min(fy1, y1 + dy));
  if (keepRatio && handle.length === 2 && start.w > 0 && start.h > 0) {
    const ratio = start.w / start.h;
    let w = x1 - x0;
    let h = y1 - y0;
    // follow the side that moved most, then fit the other to it, shrinking both if that runs off the picture
    if (w / ratio > h) h = w / ratio;
    else w = h * ratio;
    const roomW = handle.includes("w") ? x1 - full.x : fx1 - x0;
    const roomH = handle.includes("n") ? y1 - full.y : fy1 - y0;
    const k = Math.min(1, roomW / w, roomH / h);
    w *= k;
    h *= k;
    if (handle.includes("w")) x0 = x1 - w;
    else x1 = x0 + w;
    if (handle.includes("n")) y0 = y1 - h;
    else y1 = y0 + h;
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
