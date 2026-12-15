import { describe, expect, it } from "vitest";
import { colourName, pieceName, pieceNames, styleName, styleTraits, uniqueName } from "../shared/vectorImport/styleName";

const W = 1000;
const H = 1400;
const rect = (c: string) => ({ color: c, d: `M0 0L${W} 0L${W} ${H}L0 ${H}Z` });
/** A long thin wedge, like a shattered shard. */
const wedge = (x: number, y: number, len: number) => `M${x} ${y}L${x + len} ${y + len * 0.6}L${x + len * 0.2} ${y + len * 0.3}Z`;
/** A big ragged blob drawn with many curves, like an ink splash. */
function blob(cx: number, cy: number, r: number): string {
  const n = 60;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.55 + 0.45 * Math.abs(Math.sin(i * 2.7)));
    const [x, y] = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    d += i === 0 ? `M${x} ${y}` : `C${x - 3} ${y - 3} ${x + 3} ${y + 3} ${x} ${y}`;
  }
  return d + "Z";
}
const specks = (c: string, n: number) => ({ color: c, d: Array.from({ length: n }, (_, i) => ((x, y) => `M${x} ${y}L${x + 3} ${y}L${x + 3} ${y + 3}L${x} ${y + 3}Z`)((i * 37) % W, (i * 53) % H)).join("") });

describe("naming an upload after its style", () => {
  it("names colours the way a designer would", () => {
    expect(colourName("#000000")).toBe("Black");
    expect(colourName("#1b1c1e")).toBe("Charcoal");
    expect(colourName("#565656")).toBe("Grey");
    expect(colourName("#fddb3b")).toBe("Yellow");
    expect(colourName("#c9962b")).toBe("Gold");
    expect(colourName("#cc9933")).toBe("Gold");
    expect(colourName("#e56c0c")).toBe("Orange");
    expect(colourName("#0b1d3a")).toBe("Navy");
    expect(colourName("#2f6fd6")).toBe("Blue");
    expect(colourName("#0f8f8a")).toBe("Teal");
    expect(colourName("#d8141c")).toBe("Red");
  });

  it("calls straight-edged pointed pieces shards, and fine specks grunge", () => {
    const shards = { color: "#4a4d54", d: Array.from({ length: 14 }, (_, i) => wedge(40 + (i % 4) * 220, 60 + Math.floor(i / 4) * 330, 420)).join("") };
    const art = { vw: W, vh: H, groups: [rect("#1b1c1e"), shards, specks("#2a2c30", 300), { color: "#fddb3b", d: wedge(100, 900, 500) + wedge(600, 200, 450) }] };
    expect(styleTraits(art).shards).toBeGreaterThan(0.1);
    expect(styleName(art)).toBe("Charcoal and Yellow Grunge Shards");
  });

  it("calls big curvy ragged shapes an ink splash, and names a second neutral when there is no accent", () => {
    const art = { vw: W, vh: H, groups: [rect("#070707"), { color: "#565656", d: blob(500, 600, 480) + blob(300, 1100, 300) }, specks("#ffffff", 200)] };
    expect(styleTraits(art).splashes).toBeGreaterThan(0.15);
    // Black covers most of the page here, so it leads.
    expect(styleName(art)).toBe("Black and Grey Ink Splash");
  });

  it("falls back to an abstract name for plain art", () => {
    expect(styleName({ vw: W, vh: H, groups: [rect("#0b1d3a")] })).toBe("Navy Abstract");
  });

  it("never reuses a name already in the library", () => {
    expect(uniqueName("Navy Abstract", ["Other"])).toBe("Navy Abstract");
    expect(uniqueName("Navy Abstract", ["navy abstract", "Navy Abstract 2"])).toBe("Navy Abstract 3");
  });

  it("names each piece of a template by colour, place and kind, so the layers read apart", () => {
    const page = (groups: { color: string; d: string; stroke?: number }[]) => ({ vw: W, vh: H, groups });
    // A black strip down the left edge, a full-width gold yoke, a thin red blade on the right, outlines.
    expect(pieceName(page([{ color: "#000000", d: `M0 0L100 0L100 ${H}L0 ${H}Z` }]))).toBe("Black left panel");
    expect(pieceName(page([{ color: "#cc9933", d: `M0 0L${W} 0L${W} 600L0 700Z` }]))).toBe("Gold yoke");
    expect(pieceName(page([{ color: "#ff0000", d: "M600 700C700 850 800 1000 950 1350C900 1100 760 900 600 700Z" }]))).toBe("Red lower right blade");
    expect(pieceName(page([{ color: "#000000", d: "M10 10L500 10L500 700Z", stroke: 2 }]))).toBe("Black top left lines");
  });

  it("numbers pieces only when two would share a name", () => {
    const strip = (x: number) => ({ vw: W, vh: H, groups: [{ color: "#000000", d: `M${x} 0L${x + 100} 0L${x + 100} ${H}L${x} ${H}Z` }] });
    expect(pieceNames([strip(0), strip(900), strip(0)])).toEqual(["Black left panel", "Black right panel", "Black left panel 2"]);
  });
});
