import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { knitPixels } from "../src/studio/mockup3d/knit";
import { collarSwatches, CREW_NECK_TEE, meshForPart, defaultModelFor, MODELS, modelUnavailable, SHIRTS, withShirt } from "../src/studio/mockup3d/models";

describe("3D mockup part mapping", () => {
  it("maps layout part names to the shirt's meshes", () => {
    expect(meshForPart("Front body")).toBe("front_body");
    expect(meshForPart("Back body")).toBe("back_body");
    expect(meshForPart("Left sleeve")).toBe("left_sleeve");
    expect(meshForPart("Right sleeve")).toBe("right_sleeve");
    expect(meshForPart("Left Short")).toBeNull();
    expect(meshForPart("Collar trim")).toBeNull();
  });
  it("offers the design's colours for the collar, always with black and white", () => {
    expect(collarSwatches([])).toEqual(["#000000", "#ffffff"]);
    expect(collarSwatches(["#FF0000", "#ffffff", "#ff0000"])).toEqual(["#ff0000", "#000000", "#ffffff"]);
    const many = Array.from({ length: 20 }, (_, i) => `#0000${(i + 16).toString(16)}`);
    expect(collarSwatches(many)).toHaveLength(8);
  });
  it("has every model's files, and a collar on the shared body brings its own neck", () => {
    const meshes = (file: string) => {
      const b = fs.readFileSync(`public/${file}`);
      return (JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { meshes: { name: string }[] }).meshes.map((m) => m.name);
    };
    const whole = ["front_body", "back_body", "left_sleeve", "right_sleeve"];
    for (const m of MODELS) {
      expect(fs.existsSync(`public/${m.thumb}`), m.thumb).toBe(true);
      expect(meshes(m.file)).toEqual(expect.arrayContaining(m.body ? ["front_neck", "back_neck", "collar"] : [...whole, "collar"]));
      if (m.body) expect(meshes(m.body).sort()).toEqual([...whole, "stitches"].sort());
      // Another shirt brings its own cloth round the collar; the raglan's sleeves reach the neck too. The panel follows its front.
      if (m.neck) expect(meshes(m.neck).sort(), m.neck).toEqual([...(m.panelArt ? ["accent"] : []), "back_neck", "front_neck", ...(m.shirt === "raglan" ? ["left_neck", "right_neck"] : [])]);
      // A second colour needs something to paint, and every collar that has it offers the colour.
      expect(meshes(m.file).includes("accent"), m.id).toBe(!!m.second);
    }
  });
  it("has the same 12 collars on every shirt, and switching shirt keeps the collar", () => {
    const collars = (shirt: string) => MODELS.filter((m) => m.shirt === shirt && m.body).map((m) => m.collar);
    expect(collars("tee")).toHaveLength(12);
    for (const s of SHIRTS) {
      expect(collars(s.id)).toEqual(collars("tee"));
      for (const c of collars("tee")) expect(withShirt(MODELS.find((m) => m.collar === c)!, s.id)).toMatchObject({ shirt: s.id, collar: c });
    }
    expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length);
    // The plain V-neck shirt is only a T-shirt: another shirt falls back to the crew neck. Ids that were saved before still work.
    expect(withShirt(MODELS.find((m) => m.id === "v-neck-tee")!, "raglan").id).toBe("raglan-tee");
    expect(withShirt(CREW_NECK_TEE, "long-sleeve").id).toBe("long-sleeve");
  });
  it("starts on the layout's own shirt, and keeps the long sleeve for long sleeve layouts", () => {
    expect(defaultModelFor("Men R-Neck Cupsleeve Raglan T-shirt").id).toBe("raglan-tee");
    expect(defaultModelFor("Women V-Neck Long Sleeve").id).toBe("long-sleeve");
    expect(defaultModelFor("Men R-Neck T-Shirt").id).toBe(CREW_NECK_TEE.id);
    for (const m of MODELS.filter((x) => x.shirt === "long-sleeve")) expect(modelUnavailable(m, "Men R-Neck T-Shirt", true)).not.toBeNull();
  });
  it("gives the angular collars' panel the front's own UVs, above the chest and centred", () => {
    const panels = MODELS.filter((m) => m.panelArt);
    expect(panels.map((m) => m.id)).toEqual(SHIRTS.flatMap((s) => ["angular-v", "angular-polo"].map((c) => (s.id === "tee" ? c : `${s.id === "raglan" ? "raglan-tee" : s.id}+${c}`))));
    for (const m of panels) {
      const b = fs.readFileSync(`public/${m.neck ?? m.file}`);
      const size = b.readUInt32LE(12);
      const j = JSON.parse(b.subarray(20, 20 + size).toString());
      const acc = j.accessors[j.meshes.find((q: { name: string }) => q.name === "accent").primitives[0].attributes.TEXCOORD_0];
      const view = j.bufferViews[acc.bufferView];
      const at = 28 + size + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
      const u: number[] = [];
      const v: number[] = [];
      for (let i = 0; i < acc.count; i++) {
        u.push(b.readFloatLE(at + i * (view.byteStride ?? 8)));
        v.push(b.readFloatLE(at + i * (view.byteStride ?? 8) + 4));
      }
      expect(Math.min(...u) + Math.max(...u)).toBeCloseTo(1, 2);
      expect(Math.min(...v), m.id).toBeGreaterThan(m.shirt === "tee" ? 0.1 : 0); // each pattern starts its neck at its own height
      expect(Math.max(...v)).toBeLessThan(0.22);
    }
  });
  it("keeps the design's colours under the knit: level on average, and the tile repeats without a seam", () => {
    const size = 64;
    const { data, mean } = knitPixels(size);
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i++) sum[i % 4]! += data[i]! / 255 / (size * size);
    expect(sum[0]).toBeCloseTo(0.5, 1);
    expect(sum[1]).toBeCloseTo(0.5, 1);
    expect(sum[3]).toBeCloseTo(mean, 5);
    // The step across the tile's edge is no bigger than the steps inside it.
    const h = (x: number, y: number) => data[(y * size + x) * 4 + 3]!;
    let inside = 0;
    let edge = 0;
    for (let y = 0; y < size; y++) {
      edge = Math.max(edge, Math.abs(h(0, y) - h(size - 1, y)), Math.abs(h(y, 0) - h(y, size - 1)));
      for (let x = 1; x < size; x++) inside = Math.max(inside, Math.abs(h(x, y) - h(x - 1, y)), Math.abs(h(y, x) - h(y, x - 1)));
    }
    expect(edge).toBeLessThanOrEqual(inside);
  });
  it("knows which layouts the tee was fitted to", () => {
    expect(CREW_NECK_TEE.fits.test("Men R-Neck T-Shirt")).toBe(true);
    expect(CREW_NECK_TEE.fits.test("Men V-Neck Raglan T-Shirt")).toBe(false);
    expect(CREW_NECK_TEE.fits.test("Men Volleyball Jersey")).toBe(false);
  });
});
