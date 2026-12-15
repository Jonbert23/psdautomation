import { describe, expect, it } from "vitest";
import { LayerCache } from "../shared/render";

const canvas = (w: number, h: number) => ({ width: w, height: h }) as unknown as HTMLCanvasElement;

describe("layer cache", () => {
  it("returns a stored layer only while its key matches", () => {
    const cache = new LayerCache();
    const layer = {};
    cache.set(layer, { key: "a", canvas: canvas(10, 10), x: 1, y: 2 });
    expect(cache.get(layer, "a")?.x).toBe(1);
    expect(cache.get(layer, "b")).toBeUndefined();
    expect(cache.get({}, "a")).toBeUndefined();
  });

  it("drops the least recently used layers once over its pixel budget", () => {
    const cache = new LayerCache(250);
    const [a, b, c] = [{}, {}, {}];
    cache.set(a, { key: "k", canvas: canvas(10, 10), x: 0, y: 0 });
    cache.set(b, { key: "k", canvas: canvas(10, 10), x: 0, y: 0 });
    cache.get(a, "k"); // a is now the most recent
    cache.set(c, { key: "k", canvas: canvas(10, 10), x: 0, y: 0 });
    expect(cache.get(b, "k")).toBeUndefined();
    expect(cache.get(a, "k")).toBeDefined();
    expect(cache.get(c, "k")).toBeDefined();
  });

  it("keeps the newest layer even when it alone is over budget", () => {
    const cache = new LayerCache(50);
    const a = {};
    cache.set(a, { key: "k", canvas: canvas(10, 10), x: 0, y: 0 });
    expect(cache.get(a, "k")).toBeDefined();
  });
});
