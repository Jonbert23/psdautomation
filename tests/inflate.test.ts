import { deflateSync, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { inflate } from "../shared/vectorImport/inflate";

const sample = (n: number): Uint8Array => {
  const parts: string[] = [];
  let seed = 7;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    parts.push(seed % 3 === 0 ? `${(seed % 1000) / 7} ${(seed % 777) / 3} c\n` : "%AI5_BeginLayer 0 1 1 1 0 0 1 0 79 128 255 0 50 Lb\n");
  }
  return new TextEncoder().encode(parts.join(""));
};

describe("inflate", () => {
  it("matches Node's zlib for every compression level and raw deflate", () => {
    const data = sample(4000);
    for (const level of [0, 1, 6, 9]) expect(Buffer.from(inflate(deflateSync(data, { level })))).toEqual(Buffer.from(data));
    expect(Buffer.from(inflate(deflateRawSync(data)))).toEqual(Buffer.from(data));
  });
  it("handles empty input and random bytes", () => {
    expect(inflate(deflateSync(new Uint8Array(0))).length).toBe(0);
    const rnd = new Uint8Array(70000).map((_, i) => (i * 2654435761) >>> 24);
    expect(Buffer.from(inflate(deflateSync(rnd)))).toEqual(Buffer.from(rnd));
  });
  it("reports cut-short data", () => {
    const z = deflateSync(sample(500));
    expect(() => inflate(z.subarray(0, z.length >> 1))).toThrow(/cut short|damaged/);
  });
});
