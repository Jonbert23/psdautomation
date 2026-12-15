import { describe, expect, it } from "vitest";
import { isSvgPath } from "../shared/design";
import { countColors, vectorize } from "../shared/vectorize";

/** A 200×120 logo: red circle and blue square, on white or on nothing. */
function logo(transparent: boolean) {
  const width = 200;
  const height = 120;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let c = transparent ? [0, 0, 0, 0] : [255, 255, 255, 255];
      if ((x - 55) ** 2 + (y - 60) ** 2 < 40 ** 2) c = [220, 30, 40, 255];
      if (x >= 120 && x < 180 && y >= 30 && y < 90) c = [20, 60, 200, 255];
      data.set(c, i);
    }
  }
  return { width, height, data };
}

const near = (a: string, b: string) => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  return p(a).every((v, i) => Math.abs(v - p(b)[i]) < 24);
};

describe("vectorize", () => {
  it("finds the white background and can drop it, keeping one group per colour", () => {
    const keep = vectorize(logo(false), { colors: 3, detail: "medium", background: "keep", cleanup: "normal" });
    expect(keep.background && near(keep.background, "#ffffff")).toBe(true);
    expect(keep.groups).toHaveLength(3);

    const art = vectorize(logo(false), { colors: 3, detail: "medium", background: "edges", cleanup: "normal" });
    expect(art.vw).toBe(200);
    expect(art.vh).toBe(120);
    expect(art.groups).toHaveLength(2);
    expect(art.groups.some((g) => near(g.color, "#dc1e28"))).toBe(true);
    expect(art.groups.some((g) => near(g.color, "#143cc8"))).toBe(true);
    for (const g of art.groups) {
      expect(isSvgPath(g.d)).toBe(true);
      expect(g.original).toBe(g.color);
    }
    // Biggest first: the circle (≈5,000 px²) beats the square (3,600 px²).
    expect(near(art.groups[0].color, "#dc1e28")).toBe(true);
  });

  it("leaves out see-through areas of a PNG", () => {
    const art = vectorize(logo(true), { colors: 3, detail: "medium", background: "keep", cleanup: "normal" });
    expect(art.groups).toHaveLength(2);
    expect(art.groups.every((g) => !near(g.color, "#000000"))).toBe(true);
  });

  it("gives the same result every time (no random sampling)", () => {
    const a = vectorize(logo(false), { colors: 4, detail: "low", background: "edges", cleanup: "normal" });
    const b = vectorize(logo(false), { colors: 4, detail: "low", background: "edges", cleanup: "normal" });
    expect(b).toEqual(a);
  });

  it("keeps white lettering inside a logo when removing a white background, and small accents", () => {
    const width = 240;
    const height = 240;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let c = [255, 255, 255, 255]; // white background
        if (x >= 30 && x < 210 && y >= 30 && y < 210) c = [29, 58, 138, 255]; // navy badge
        if (x >= 70 && x < 170 && y >= 140 && y < 180) c = [255, 255, 255, 255]; // white "lettering" inside
        if ((x - 120) ** 2 + (y - 85) ** 2 < 15 ** 2) c = [250, 204, 21, 255]; // small yellow star (~1%)
        data.set(c, (y * width + x) * 4);
      }
    }
    const art = vectorize({ width, height, data }, { colors: 6, detail: "medium", background: "edges", cleanup: "normal" });
    const has = (c: string) => art.groups.some((g) => near(g.color, c));
    expect(has("#1d3a8a")).toBe(true);
    expect(has("#ffffff")).toBe(true); // the lettering, not the background
    expect(has("#facc15")).toBe(true);
    const white = art.groups.find((g) => near(g.color, "#ffffff"))!;
    expect(white.share).toBeLessThan(0.2);
    // The navy badge must have holes (extra "M" sub-paths) where the star and lettering sit,
    // and the hole outlines must not be repeated as filled shapes.
    const navy = art.groups.find((g) => near(g.color, "#1d3a8a"))!;
    expect((navy.d.match(/M/g) ?? []).length).toBe(3);
    expect((white.d.match(/M/g) ?? []).length).toBe(1);
  });

  /** A navy ring (like the letter O) on white, made "low quality": JPG-like noise and white specks. */
  function noisyRing() {
    const width = 200;
    const height = 200;
    const data = new Uint8ClampedArray(width * height * 4);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const r = Math.hypot(x - 100, y - 100);
        let c = r < 80 && r > 40 ? [29, 58, 138] : [255, 255, 255];
        c = c.map((v) => Math.max(0, Math.min(255, v + (rnd() - 0.5) * 40))); // noise
        if (r < 80 && r > 40 && rnd() < 0.02) c = [250, 250, 250]; // white specks in the navy
        data.set([...c, 255], (y * width + x) * 4);
      }
    return { width, height, data };
  }
  const subpaths = (d: string) => (d.match(/M/g) ?? []).length;

  it("cleans white specks and noise out of a low-quality picture", () => {
    const art = vectorize(noisyRing(), { colors: 4, detail: "medium", background: "edges", cleanup: "normal" });
    const navy = art.groups.find((g) => near(g.color, "#1d3a8a"))!;
    expect(navy).toBeTruthy();
    // One ring = one outline plus one hole. Specks would add many more.
    expect(subpaths(navy.d)).toBe(2);
    // The only other colour is the white trapped inside the ring; no stray speck shapes.
    expect(art.groups.length).toBe(2);
    expect(subpaths(art.groups.find((g) => g !== navy)!.d)).toBe(1);
  });

  it("removes the background everywhere, including inside letters, when asked", () => {
    const edges = vectorize(noisyRing(), { colors: 4, detail: "medium", background: "edges", cleanup: "normal" });
    expect(edges.groups.some((g) => near(g.color, "#ffffff"))).toBe(true); // inside the ring is kept
    const all = vectorize(noisyRing(), { colors: 4, detail: "medium", background: "all", cleanup: "normal" });
    expect(all.groups.length).toBe(1);
    expect(near(all.groups[0].color, "#1d3a8a")).toBe(true);
  });

  it("erases just the clicked patch: the white inside the ring goes, nothing else", () => {
    const art = vectorize(noisyRing(), { colors: 4, detail: "medium", background: "edges", cleanup: "normal", erase: [{ x: 0.5, y: 0.5 }] });
    expect(art.groups.length).toBe(1);
    expect(near(art.groups[0].color, "#1d3a8a")).toBe(true);
    const miss = vectorize(noisyRing(), { colors: 4, detail: "medium", background: "edges", cleanup: "normal", erase: [{ x: 0.01, y: 0.01 }] });
    expect(miss.groups.length).toBe(2); // clicking already-removed background changes nothing
  });

  it("counts the real colours by itself (Auto)", () => {
    expect(countColors(logo(false))).toBe(3); // white, red, blue
    expect(countColors(logo(true))).toBe(2); // see-through is not a colour
    expect(countColors(noisyRing())).toBe(2); // noise and specks don't add colours
    // Blurred edges (navy+white → pale blue, red+white → pink) are not extra colours.
    const blurred = logo(false);
    for (let pass = 0; pass < 3; pass++) {
      const src = blurred.data.slice();
      for (let y = 1; y < 119; y++)
        for (let x = 1; x < 199; x++)
          for (let c = 0; c < 3; c++) {
            let sum = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += src[((y + dy) * 200 + x + dx) * 4 + c];
            blurred.data[(y * 200 + x) * 4 + c] = sum / 9;
          }
    }
    expect(countColors(blurred)).toBe(3);
    const art = vectorize(logo(false), { colors: "auto", detail: "medium", background: "edges", cleanup: "normal" });
    expect(art.groups.length).toBe(2); // red and blue, white background removed
  });
});
