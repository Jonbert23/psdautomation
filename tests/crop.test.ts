// The photo crop box: suggested box, staying inside the picture, dragging each handle, and arrow-key moves.
import { describe, expect, it } from "vitest";
import { clampRect, dragCrop, fullCrop, isFull, MIN_CROP, minSide, nudgeCrop, nudgeStep, suggestedCrop } from "../shared/crop";

const W = 1000;
const H = 800;

describe("crop box", () => {
  it("suggests a centred torso-like box, 45% wide and 70% tall", () => {
    expect(suggestedCrop(W, H)).toEqual({ x: 275, y: 120, w: 450, h: 560 });
    // Tiny pictures still get a box that fits.
    const r = suggestedCrop(50, 40);
    expect(r).toEqual({ x: 5, y: 0, w: 40, h: 40 });
    expect(minSide(50, 40)).toBe(40);
  });
  it("keeps the box inside the picture and at least the minimum size", () => {
    expect(clampRect({ x: -20, y: 900, w: 10, h: 5000 }, W, H)).toEqual({ x: 0, y: 0, w: MIN_CROP, h: H });
    expect(clampRect({ x: 980, y: 10.4, w: 100.6, h: 100 }, W, H)).toEqual({ x: 899, y: 10, w: 101, h: 100 });
  });
  it("moves without changing size, stopping at the edges", () => {
    const start = { x: 100, y: 100, w: 200, h: 300 };
    expect(dragCrop(start, "move", 50, -30, W, H)).toEqual({ x: 150, y: 70, w: 200, h: 300 });
    expect(dragCrop(start, "move", 5000, 5000, W, H)).toEqual({ x: 800, y: 500, w: 200, h: 300 });
  });
  it("resizes from every edge and corner, keeping the opposite side still", () => {
    const s = { x: 100, y: 100, w: 200, h: 300 };
    expect(dragCrop(s, "e", 40, 99, W, H)).toEqual({ x: 100, y: 100, w: 240, h: 300 });
    expect(dragCrop(s, "w", 40, 0, W, H)).toEqual({ x: 140, y: 100, w: 160, h: 300 });
    expect(dragCrop(s, "n", 0, -150, W, H)).toEqual({ x: 100, y: 0, w: 200, h: 400 });
    expect(dragCrop(s, "s", 0, 20, W, H)).toEqual({ x: 100, y: 100, w: 200, h: 320 });
    expect(dragCrop(s, "nw", -10, -10, W, H)).toEqual({ x: 90, y: 90, w: 210, h: 310 });
    expect(dragCrop(s, "se", 1000, 1000, W, H)).toEqual({ x: 100, y: 100, w: 900, h: 700 });
    expect(dragCrop(s, "ne", 10, 10, W, H)).toEqual({ x: 100, y: 110, w: 210, h: 290 });
    expect(dragCrop(s, "sw", 10, 10, W, H)).toEqual({ x: 110, y: 100, w: 190, h: 310 });
  });
  it("never lets an edge pass the other one", () => {
    const s = { x: 100, y: 100, w: 200, h: 300 };
    expect(dragCrop(s, "w", 900, 0, W, H)).toEqual({ x: 300 - MIN_CROP, y: 100, w: MIN_CROP, h: 300 });
    expect(dragCrop(s, "s", 0, -900, W, H)).toEqual({ x: 100, y: 100, w: 200, h: MIN_CROP });
  });
  it("moves with arrow keys and resizes with Shift", () => {
    const s = { x: 100, y: 100, w: 200, h: 300 };
    const step = nudgeStep(W, H);
    expect(step).toBe(10);
    expect(nudgeCrop(s, "ArrowRight", false, step, W, H)).toEqual({ x: 110, y: 100, w: 200, h: 300 });
    expect(nudgeCrop(s, "ArrowUp", false, step, W, H)).toEqual({ x: 100, y: 90, w: 200, h: 300 });
    expect(nudgeCrop(s, "ArrowRight", true, step, W, H)).toEqual({ x: 100, y: 100, w: 210, h: 300 });
    expect(nudgeCrop(s, "ArrowUp", true, step, W, H)).toEqual({ x: 100, y: 100, w: 200, h: 290 });
    expect(nudgeCrop(s, "Enter", false, step, W, H)).toBeNull();
    expect(nudgeStep(40, 30)).toBe(1);
  });
  it("knows the whole picture", () => {
    expect(isFull(fullCrop(W, H), W, H)).toBe(true);
    expect(isFull(suggestedCrop(W, H), W, H)).toBe(false);
  });
});
