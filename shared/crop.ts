/**
 * Crop-box maths for the Generate panel's photo crop: all in the original picture's pixels, pure, so the dialog
 * only turns pointer and key events into calls here.
 */

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Which part of the box is being dragged: an edge, a corner, or the inside (move). */
export type CropHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw" | "move";

export const CROP_HANDLES: Exclude<CropHandle, "move">[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
/** Smallest box side, in picture pixels (smaller when the picture itself is smaller). */
export const MIN_CROP = 64;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The smallest side allowed for this picture. */
export function minSide(imgW: number, imgH: number, min = MIN_CROP): number {
  return Math.max(1, Math.min(min, imgW, imgH));
}

/** The box kept inside the picture, at least `min` on each side, in whole pixels. */
export function clampRect(r: CropRect, imgW: number, imgH: number, min = MIN_CROP): CropRect {
  const m = minSide(imgW, imgH, min);
  const w = Math.round(clamp(r.w, m, imgW));
  const h = Math.round(clamp(r.h, m, imgH));
  const x = Math.round(clamp(r.x, 0, imgW - w));
  const y = Math.round(clamp(r.y, 0, imgH - h));
  return { x, y, w, h };
}

/** The first box offered: a centred, torso-like portrait box, 45% of the width and 70% of the height. */
export function suggestedCrop(imgW: number, imgH: number, min = MIN_CROP): CropRect {
  const m = minSide(imgW, imgH, min);
  const w = Math.round(clamp(imgW * 0.45, m, imgW));
  const h = Math.round(clamp(imgH * 0.7, m, imgH));
  return clampRect({ x: (imgW - w) / 2, y: (imgH - h) / 2, w, h }, imgW, imgH, min);
}

/** The whole picture as a box. */
export function fullCrop(imgW: number, imgH: number): CropRect {
  return { x: 0, y: 0, w: Math.round(imgW), h: Math.round(imgH) };
}

/**
 * The box after dragging `handle` by (dx, dy) picture pixels from where the drag started. Edges stop at the
 * picture's edge and never pass the opposite edge minus the minimum size; moving keeps the size.
 */
export function dragCrop(start: CropRect, handle: CropHandle, dx: number, dy: number, imgW: number, imgH: number, min = MIN_CROP): CropRect {
  const m = minSide(imgW, imgH, min);
  if (handle === "move") {
    return clampRect({ ...start, x: start.x + dx, y: start.y + dy }, imgW, imgH, min);
  }
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;
  if (handle.includes("w")) left = clamp(start.x + dx, 0, right - m);
  if (handle.includes("e")) right = clamp(right + dx, left + m, imgW);
  if (handle.includes("n")) top = clamp(start.y + dy, 0, bottom - m);
  if (handle.includes("s")) bottom = clamp(bottom + dy, top + m, imgH);
  return clampRect({ x: left, y: top, w: right - left, h: bottom - top }, imgW, imgH, min);
}

/**
 * The box after an arrow key: moves it by `step` picture pixels, or with `resize` (Shift) grows or shrinks it
 * from its bottom-right corner (Right/Down grow, Left/Up shrink). Other keys return null.
 */
export function nudgeCrop(r: CropRect, key: string, resize: boolean, step: number, imgW: number, imgH: number, min = MIN_CROP): CropRect | null {
  const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  const v = d[key];
  if (!v) return null;
  return dragCrop(r, resize ? "se" : "move", v[0], v[1], imgW, imgH, min);
}

/** One key press moves the box by 1% of the picture's longer side (at least 1 px). */
export function nudgeStep(imgW: number, imgH: number): number {
  return Math.max(1, Math.round(Math.max(imgW, imgH) / 100));
}

/** Whether a box covers the whole picture (so there is nothing to crop). */
export function isFull(r: CropRect, imgW: number, imgH: number): boolean {
  return r.x <= 0 && r.y <= 0 && r.w >= Math.round(imgW) && r.h >= Math.round(imgH);
}

/** A crop with a short side under this (in photo pixels) traces roughly: the panel warns before credits are spent. */
export const SMALL_CROP = 300;
export function isSmallCrop(r: CropRect): boolean {
  return Math.min(r.w, r.h) < SMALL_CROP;
}

/**
 * The first box for the n-th torso panel (0 = front, 1 = back). A wide photo (at least 1.3 × as wide as tall) is
 * taken to show the front and back side by side: the front gets the left half's torso box, the back the right's.
 */
export function suggestedTorsoCrop(index: number, imgW: number, imgH: number, min = MIN_CROP): CropRect {
  if (imgW < imgH * 1.3) return suggestedCrop(imgW, imgH, min);
  const half = imgW / 2;
  const r = suggestedCrop(half, imgH, min);
  return clampRect({ ...r, x: r.x + (index % 2) * half }, imgW, imgH, min);
}
