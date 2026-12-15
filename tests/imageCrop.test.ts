import { describe, expect, it } from "vitest";
import { cropFromRect, cropOf, dragCrop, FULL_CROP, imagePlacement, isFullCrop, visibleRect } from "../shared/imageCrop";

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe("image crop", () => {
  it("treats a missing or broken crop as the whole picture", () => {
    expect(cropOf({})).toEqual(FULL_CROP);
    expect(cropOf({ crop: { x: 0.2, y: 0.2, w: 0, h: 0.5 } })).toEqual(FULL_CROP);
    const c = cropOf({ crop: { x: -0.1, y: 0.5, w: 2, h: 0.9 } });
    expect(c).toEqual({ x: 0, y: 0.5, w: 1, h: 0.5 });
  });

  it("places a contained picture in the middle of its box, and the whole picture around the crop", () => {
    // a 200 x 100 picture, its left half kept (100 x 100), in a 50 x 50 box
    const { shown, full } = imagePlacement({ fit: "contain", crop: { x: 0, y: 0, w: 0.5, h: 1 } }, 50, 50, { w: 200, h: 100 });
    expect(shown).toEqual({ x: 0, y: 0, w: 50, h: 50 });
    expect(full).toEqual({ x: 0, y: 0, w: 100, h: 50 });
  });

  it("reads the crop from the other side on a mirrored layer", () => {
    const { full } = imagePlacement({ fit: "contain", crop: { x: 0, y: 0, w: 0.5, h: 1 }, flipX: true }, 50, 50, { w: 200, h: 100 });
    // mirrored, the kept left half shows on the right of the whole picture: the picture starts 50 to the left
    expect(full).toEqual({ x: -50, y: 0, w: 100, h: 50 });
  });

  it("turns a frame back into the crop it came from (round trip, mirrored or not)", () => {
    for (const flip of [{}, { flipX: true }, { flipY: true }, { flipX: true, flipY: true }]) {
      const layer = { fit: "cover" as const, crop: { x: 0.1, y: 0.25, w: 0.6, h: 0.5 }, ...flip };
      const { shown, full } = imagePlacement(layer, 120, 80, { w: 400, h: 300 });
      const c = cropFromRect(full, shown, flip);
      close(c.x, 0.1);
      close(c.y, 0.25);
      close(c.w, 0.6);
      close(c.h, 0.5);
    }
  });

  it("starts the frame on what Fill actually shows (the box clips the picture)", () => {
    const { shown } = imagePlacement({ fit: "cover" }, 100, 100, { w: 200, h: 100 });
    expect(shown).toEqual({ x: -50, y: 0, w: 200, h: 100 });
    expect(visibleRect(shown, 100, 100)).toEqual({ x: 0, y: 0, w: 100, h: 100 });
  });

  it("keeps a dragged frame on the picture and at least the minimum size", () => {
    const full = { x: 0, y: 0, w: 100, h: 100 };
    const start = { x: 20, y: 20, w: 40, h: 40 };
    expect(dragCrop(start, full, "move", 100, -100, 4)).toEqual({ x: 60, y: 0, w: 40, h: 40 });
    expect(dragCrop(start, full, "w", -50, 0, 4)).toEqual({ x: 0, y: 20, w: 60, h: 40 });
    expect(dragCrop(start, full, "e", -100, 0, 4)).toEqual({ x: 20, y: 20, w: 4, h: 40 });
    expect(dragCrop(start, full, "se", 10, 30, 4)).toEqual({ x: 20, y: 20, w: 50, h: 70 });
  });

  it("holds the proportions of a corner drag when asked, without leaving the picture", () => {
    const full = { x: 0, y: 0, w: 100, h: 100 };
    const r = dragCrop({ x: 20, y: 20, w: 40, h: 20 }, full, "se", 60, 5, 4, true);
    close(r.w / r.h, 2);
    expect(r.x + r.w).toBeLessThanOrEqual(100 + 1e-9);
    expect(r.x).toBe(20);
  });

  it("knows the whole picture when it sees it", () => {
    expect(isFullCrop(FULL_CROP)).toBe(true);
    expect(isFullCrop({ x: 0, y: 0, w: 0.9, h: 1 })).toBe(false);
  });
});
