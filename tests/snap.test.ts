import { describe, expect, it } from "vitest";
import { rotationFromPointer, snapBox, snapTargets } from "../shared/snap";

describe("Studio snapping", () => {
  const { xs, ys } = snapTargets({ w: 1000, h: 1200 }, [{ x: 100, y: 100, w: 200, h: 50 }]);

  it("snaps a box's centre to the panel centre and shows the guide", () => {
    const r = snapBox({ x: 395, y: 500, w: 200, h: 100 }, xs, ys, 8);
    expect(r.box.x).toBe(400);
    expect(r.guides).toContainEqual({ axis: "x", at: 500 });
  });

  it("snaps edges to other layers' edges", () => {
    const r = snapBox({ x: 600, y: 146, w: 100, h: 100 }, xs, ys, 8);
    expect(r.box.y).toBe(150);
  });

  it("leaves a box alone when nothing is near", () => {
    const r = snapBox({ x: 640, y: 700, w: 30, h: 30 }, xs, ys, 8);
    expect(r.box).toEqual({ x: 640, y: 700, w: 30, h: 30 });
    expect(r.guides).toEqual([]);
  });
});

describe("rotate handle", () => {
  const c = { x: 0, y: 0 };
  it("is 0° straight above the centre and 90° to the right", () => {
    expect(rotationFromPointer(c, { x: 0, y: -10 }, false)).toBe(0);
    expect(rotationFromPointer(c, { x: 10, y: 0 }, false)).toBe(90);
  });
  it("snaps to right angles within 3° and to 15° steps with Shift", () => {
    expect(rotationFromPointer(c, { x: 10, y: 0.3 }, false)).toBe(90);
    expect(rotationFromPointer(c, { x: 10, y: -3 }, true)).toBe(75);
  });
});
