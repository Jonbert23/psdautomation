// The design generator on the desktop: request checks, cost and limit rules, downloading and saving results in the
// main process (with a fake server and fake downloads), and placing a result on a part under its lettering.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayFolder, Generator, MAX_SVG_BYTES, sniff, type GeneratorDeps } from "../electron/generator";
import { invokeFunction } from "../electron/base44";
import {
  applyGenerated,
  blockedReason,
  cleanRequest,
  costFor,
  costForRequest,
  DEFAULT_COSTS,
  errorMessage,
  formatPeso,
  generatedIndex,
  generatedLayer,
  MAX_PART_DATA_URL,
  MAX_PARTS_DATA_URL,
  MAX_PHOTO_DATA_URL,
  applyToParts,
  EXTRACT_PART,
  generatedLayers,
  paletteOf,
  vectorArtOf,
  type GenAccount,
  photoCanvasSize,
} from "../shared/generator";
import { shapeLayer, textLayer, type Design, type PartDesign } from "../shared/design";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="#1e3a8a"/></svg>';
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 8, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const bytesOf = (s: string) => new TextEncoder().encode(s);
const response = (bytes: Uint8Array, status = 200) => ({ ok: status < 400, status, arrayBuffer: async () => bytes.slice().buffer });

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gen-test-"));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function make(over: Partial<GeneratorDeps> = {}) {
  const deps: GeneratorDeps = {
    call: vi.fn(async () => ({ ok: true })),
    fetch: vi.fn(async () => response(bytesOf(SVG))),
    openExternal: vi.fn(async () => undefined),
    userData: dir,
    now: () => new Date(2026, 11, 20, 9, 30),
    ...over,
  };
  return { gen: new Generator(deps), deps };
}

describe("request checks", () => {
  it("keeps what the server needs and drops the rest", () => {
    const r = cleanRequest({ mode: "describe", prompt: "  navy sash  ", garment: "Jersey", n: 4, colors: ["#1E3A8A", "#1e3a8a", "red", "#ffffff"], look: "bold", extra: 1 });
    expect(r).toEqual({ mode: "describe", prompt: "navy sash", garment: "Jersey", n: 4, colors: ["#1e3a8a", "#ffffff"], look: "bold" });
  });
  it("refuses an empty description, a bad count and an unknown mode", () => {
    expect(() => cleanRequest({ mode: "describe", prompt: "", n: 1 })).toThrow(/Describe/);
    expect(() => cleanRequest({ mode: "describe", prompt: "abc", n: 7 })).toThrow(/1 to 6/);
    expect(() => cleanRequest({ mode: "magic", prompt: "abc", n: 1 })).toThrow();
  });
  it("photo mode needs a picture (no description) and keeps strength in 0..1", () => {
    const img = "data:image/jpeg;base64,/9j/AAAA";
    expect(cleanRequest({ mode: "photo", prompt: "", n: 2, imageDataUrl: img, strength: 3 })).toMatchObject({ mode: "photo", imageDataUrl: img, strength: 1 });
    expect(() => cleanRequest({ mode: "photo", n: 2 })).toThrow(/photo/);
    expect(() => cleanRequest({ mode: "photo", n: 2, imageDataUrl: "data:image/gif;base64,AAAA" })).toThrow(/PNG/);
    expect(() => cleanRequest({ mode: "photo", n: 2, imageDataUrl: `data:image/png;base64,${"A".repeat(MAX_PHOTO_DATA_URL)}` })).toThrow(/too big/);
  });
  it("exact copy needs a picture, makes one design and sends no strength", () => {
    const img = "data:image/png;base64,iVBORw0KGgo=";
    expect(cleanRequest({ mode: "copy", prompt: "", n: 4, imageDataUrl: img, strength: 0.5 })).toEqual({ mode: "copy", prompt: "", garment: "jersey", n: 1, imageDataUrl: img });
    expect(() => cleanRequest({ mode: "copy", n: 1 })).toThrow(/photo/);
  });
  it("extract sends one crop per part, forces one result, and sends no prompt, colours or AI switches", () => {
    const img = "data:image/png;base64,iVBORw0KGgo=";
    const jpg = "data:image/jpeg;base64,/9j/AAAA";
    expect(
      cleanRequest({ mode: "extract", prompt: " keep stripes ", n: 4, parts: [{ part: "Front", imageDataUrl: img }, { part: "Left Sleeve", imageDataUrl: jpg }], hd: true, keepLettering: true, strength: 0.5, colors: ["#ffffff"] }),
    ).toEqual({ mode: "extract", prompt: "", garment: "jersey", n: 1, parts: [{ part: "Front", imageDataUrl: img }, { part: "Left Sleeve", imageDataUrl: jpg }] });
    // An older caller's single picture becomes the front.
    expect(cleanRequest({ mode: "extract", n: 1, imageDataUrl: img }).parts).toEqual([{ part: "Front", imageDataUrl: img }]);
    expect(() => cleanRequest({ mode: "extract", n: 1 })).toThrow(/Crop at least one/);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [] })).toThrow(/Crop at least one/);
  });
  it("extract checks the parts: 1–6, unique names the server takes, picture types and sizes", () => {
    const img = "data:image/png;base64,iVBORw0KGgo=";
    const part = (name: string, url = img) => ({ part: name, imageDataUrl: url });
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: Array.from({ length: 7 }, (_, i) => part(`P${i}`)) })).toThrow(/at most 6/);
    expect(cleanRequest({ mode: "extract", n: 1, parts: Array.from({ length: 6 }, (_, i) => part(`P${i}`)) }).parts).toHaveLength(6);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [part("Front"), part("front")] })).toThrow(/Two parts/);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [part("Front/Back")] })).toThrow(/part name/);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [part("A".repeat(41))] })).toThrow(/part name/);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [part("Front", "data:image/gif;base64,AAAA")] })).toThrow(/PNG/);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [part("Front", "")] })).toThrow(/Crop the Front/);
    const big = (n: number) => `data:image/png;base64,${"A".repeat(n)}`;
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: [part("Front", big(MAX_PART_DATA_URL))] })).toThrow(/too big/);
    const near = big(MAX_PART_DATA_URL - 30);
    expect(cleanRequest({ mode: "extract", n: 1, parts: ["A", "B", "C", "D"].map((p) => part(p, near)) }).parts).toHaveLength(4);
    expect(() => cleanRequest({ mode: "extract", n: 1, parts: ["A", "B", "C", "D", "E"].map((p) => part(p, near)) })).toThrow(/together/);
    expect(MAX_PARTS_DATA_URL).toBeLessThanOrEqual(11_200_000);
  });
  it("style mode needs a style id and the style's pictures", () => {
    const pic = "data:image/jpeg;base64,/9j/4AAQ";
    expect(() => cleanRequest({ mode: "style", prompt: "teal", n: 1 })).toThrow(/style/);
    expect(() => cleanRequest({ mode: "style", prompt: "teal", n: 1, styleId: "abc-123" })).toThrow(/designs couldn't be found/);
    expect(cleanRequest({ mode: "style", prompt: "teal", n: 1, styleId: "abc-123", styleImages: [pic] })).toMatchObject({ styleId: "abc-123", styleImages: [pic] });
  });
});

describe("credits and limits", () => {
  const account: GenAccount = { ok: true, enabled: true, balance: 3, dailyLimit: 10, usedToday: 8, costs: { describe: 1, sketch: 0.25, photo: 1, style: 1, copy: 0.5, extract: 1.5, extractHd: 4 }, packs: [] };
  it("costs per design times options", () => {
    expect(costFor("describe", account.costs, 4)).toBe(4);
    expect(costFor("sketch", account.costs, 6)).toBe(1.5);
  });
  it("extract costs its own price, and the 2K price at 2K", () => {
    expect(DEFAULT_COSTS.extract).toBe(1.5);
    expect(DEFAULT_COSTS.extractHd).toBe(4);
    expect(costFor("extract", account.costs, 1)).toBe(1.5);
    expect(costFor("extract", account.costs, 1, true)).toBe(4);
    // hd means nothing outside extract.
    expect(costFor("copy", account.costs, 1, true)).toBe(0.5);
    expect(costForRequest({ mode: "extract", n: 1, hd: true }, { ...account.costs, extractHd: 3 })).toBe(3);
    expect(costForRequest({ mode: "extract", n: 1 }, undefined)).toBe(1.5);
    expect(blockedReason({ ...account, balance: 2, usedToday: 0 }, { mode: "extract", n: 1 })).toBeNull();
    expect(blockedReason({ ...account, balance: 2, usedToday: 0 }, { mode: "extract", n: 1, hd: true })?.code).toBe("not_enough_credits");
  });
  it("says why the button is off", () => {
    expect(blockedReason(account, { mode: "describe", n: 1 })).toBeNull();
    expect(blockedReason(account, { mode: "describe", n: 4 })?.code).toBe("daily_limit");
    expect(blockedReason({ ...account, usedToday: 0 }, { mode: "describe", n: 4 })?.code).toBe("not_enough_credits");
    expect(blockedReason({ ...account, enabled: false }, { mode: "describe", n: 1 })?.code).toBe("disabled");
    expect(blockedReason({ ...account, usedToday: 10 }, { mode: "describe", n: 1 })?.message).toMatch(/midnight/);
  });
  it("lets the site admin through", () => {
    expect(blockedReason({ ...account, enabled: false, balance: 0, usedToday: 99, admin: true }, { mode: "describe", n: 6 })).toBeNull();
  });
  it("writes prices and errors in plain words", () => {
    expect(formatPeso(49900)).toBe("₱499");
    expect(formatPeso(12345)).toBe("₱123.45");
    expect(errorMessage("rate_limited")).toMatch(/minute/);
    expect(errorMessage("unauthorized")).toMatch(/Sign in/);
  });
  it("takes the design's colours, most used first", () => {
    expect(paletteOf(["#1E3A8A", "#ffffff", "#1e3a8a", "nope", "#000000", "#c2410c", "#123456"])).toEqual(["#1e3a8a", "#ffffff", "#000000", "#c2410c"]);
  });
});

describe("main process", () => {
  it("downloads every result at once and saves it under generated/<date>", async () => {
    const call = vi.fn(async () => ({
      ok: true,
      images: [
        { url: "https://img.example.com/a.svg", format: "svg" },
        { url: "https://img.example.com/b.webp", format: "webp" },
      ],
      creditsCharged: 2,
      balance: 46,
      usedToday: 5,
      dailyLimit: 20,
    }));
    const fetch = vi.fn(async (url: string) => response(url.endsWith(".svg") ? bytesOf(SVG) : WEBP));
    const { gen } = make({ call, fetch });
    const r = await gen.generate({ mode: "describe", prompt: "navy sash", garment: "Jersey", n: 2 });
    expect(call).toHaveBeenCalledWith("generateDesign", expect.objectContaining({ mode: "describe", n: 2 }), 290_000);
    if (!r.ok) throw new Error(r.message);
    expect(r.items).toHaveLength(2);
    expect(r.items[0].svg).toBe(SVG);
    expect(r.items[1].dataUrl).toMatch(/^data:image\/webp;base64,/);
    expect(r.balance).toBe(46);
    const folder = path.join(dir, "generated", "2026-12-20");
    expect(fs.readdirSync(folder).sort().map((f) => path.extname(f))).toEqual([".svg", ".webp"]);
    expect(r.items.every((i) => i.path.startsWith(folder) && fs.existsSync(i.path))).toBe(true);
  });

  it("keeps the results it could download and says how many it couldn't", async () => {
    const call = vi.fn(async () => ({ ok: true, images: [{ url: "https://x/a.svg", format: "svg" }, { url: "http://x/b.svg", format: "svg" }, { url: "https://x/c.svg", format: "svg" }], creditsCharged: 3, balance: 1, usedToday: 3, dailyLimit: null }));
    const fetch = vi.fn(async (url: string) => (url.includes("/c") ? response(bytesOf("<html>nope</html>")) : response(bytesOf(SVG))));
    const { gen } = make({ call, fetch });
    const r = await gen.generate({ mode: "describe", prompt: "abc", n: 3 });
    if (!r.ok) throw new Error(r.message);
    expect(r.items).toHaveLength(1);
    expect(r.warning).toMatch(/2 of 3/);
    // The plain-http link is never fetched.
    expect(fetch).not.toHaveBeenCalledWith("http://x/b.svg");
  });

  it("refuses files that are too big or not what they claim", async () => {
    const { gen } = make({ fetch: vi.fn(async () => response(WEBP)) });
    await expect(gen.download("https://x/a.svg", "svg", dir, 0)).rejects.toThrow(/SVG/);
    const big = new Uint8Array(MAX_SVG_BYTES + 1);
    big.set(bytesOf(SVG));
    const { gen: g2 } = make({ fetch: vi.fn(async () => response(big)) });
    await expect(g2.download("https://x/a.svg", "svg", dir, 0)).rejects.toThrow(/too big/);
    const { gen: g3 } = make({ fetch: vi.fn(async () => response(bytesOf(SVG), 404)) });
    await expect(g3.download("https://x/a.svg", "svg", dir, 0)).rejects.toThrow(/404/);
  });

  it("passes the server's own error through, and says when nothing downloaded", async () => {
    const { gen } = make({ call: vi.fn(async () => ({ ok: false, code: "not_enough_credits", message: "You need 4 credits." })) });
    expect(await gen.generate({ mode: "describe", prompt: "abc", n: 4 })).toEqual({ ok: false, code: "not_enough_credits", message: "You need 4 credits." });
    const { gen: g2 } = make({ call: vi.fn(async () => ({ ok: false, code: "unauthorized", message: "Sign in required." })) });
    expect((await g2.generate({ mode: "describe", prompt: "abc", n: 4 })) as { code: string }).toMatchObject({ code: "signed_out" });
    const { gen: g3 } = make({ call: vi.fn(async () => ({ ok: true, images: [{ url: "https://x/a.svg" }] })), fetch: vi.fn(async () => response(new Uint8Array())) });
    expect(await g3.generate({ mode: "describe", prompt: "abc", n: 1 })).toMatchObject({ ok: false, code: "download_failed" });
  });

  it("turns thrown errors into plain codes and never calls the server with a bad request", async () => {
    const call = vi.fn(async () => {
      throw new Error("Sign in required.");
    });
    const { gen } = make({ call });
    expect(await gen.account()).toMatchObject({ ok: false, code: "signed_out" });
    expect(await gen.generate({ mode: "describe", prompt: "", n: 1 })).toMatchObject({ ok: false, code: "bad_request" });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("reads the account, keeping only usable packs, and marks the site admin", async () => {
    const call = vi.fn(async () => ({ ok: true, enabled: false, balance: 12, dailyLimit: null, usedToday: 2, costs: { describe: 2 }, packs: [{ id: "p1", name: "Team", credits: 60, priceCentavos: 49900 }, { id: "", credits: 5, priceCentavos: 1 }] }));
    const { gen } = make({ call, isAdmin: async () => true });
    const a = await gen.account();
    if (!a.ok) throw new Error(a.message);
    expect(a).toMatchObject({ enabled: false, balance: 12, dailyLimit: null, admin: true, costs: { describe: 2, sketch: 0.25, photo: 1, style: 1 } });
    expect(a.packs).toEqual([{ id: "p1", name: "Team", credits: 60, priceCentavos: 49900 }]);
  });

  it("maps extract prices from the server, with defaults when missing", async () => {
    const { gen } = make({ call: vi.fn(async () => ({ ok: true, balance: 1, costs: { extract: 2, extractHd: 5 }, packs: [] })) });
    const a = await gen.account();
    if (!a.ok) throw new Error(a.message);
    expect(a.costs).toMatchObject({ extract: 2, extractHd: 5 });
    const { gen: g2 } = make({ call: vi.fn(async () => ({ ok: true, balance: 1, costs: {}, packs: [] })) });
    const b = await g2.account();
    if (!b.ok) throw new Error(b.message);
    expect(b.costs).toMatchObject({ extract: 1.5, extractHd: 4 });
  });

  it("extract saves the flat picture next to the SVG, and never fails the run when it can't", async () => {
    const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const call = vi.fn(async () => ({ ok: true, images: [{ url: "https://x/a.svg", format: "svg", rasterUrl: "https://x/a.png" }], creditsCharged: 4, balance: 10, usedToday: 1, dailyLimit: null }));
    const fetch = vi.fn(async (url: string) => response(url.endsWith(".png") ? PNG : bytesOf(SVG)));
    const { gen } = make({ call, fetch });
    const img = "data:image/png;base64,iVBORw0KGgo=";
    const r = await gen.generate({ mode: "extract", prompt: "", n: 3, imageDataUrl: img, hd: true, keepLettering: false });
    expect(call).toHaveBeenCalledWith("generateDesign", { mode: "extract", prompt: "", garment: "jersey", n: 1, parts: [{ part: "Front", imageDataUrl: img }] }, 290_000);
    if (!r.ok) throw new Error(r.message);
    expect(r.items).toHaveLength(1);
    const item = r.items[0];
    expect(item.svg).toBe(SVG);
    expect(item.rasterPath).toBe(path.join(path.dirname(item.path), `${item.id}-flat.png`));
    expect(fs.readFileSync(item.rasterPath!)).toEqual(Buffer.from(PNG));

    // A broken, plain-http or non-picture flat link: the SVG still arrives, without a flat picture.
    for (const [rasterUrl, bytes] of [["https://x/b.png", bytesOf("<html/>")], ["http://x/b.png", PNG], ["https://x/404.png", null]] as const) {
      const f = vi.fn(async (url: string) => (url.endsWith(".svg") ? response(bytesOf(SVG)) : bytes ? response(bytes) : response(PNG, 404)));
      const { gen: g } = make({ call: vi.fn(async () => ({ ok: true, images: [{ url: "https://x/a.svg", format: "svg", rasterUrl }] })), fetch: f });
      const out = await g.generate({ mode: "extract", n: 1, imageDataUrl: img });
      if (!out.ok) throw new Error(out.message);
      expect(out.items).toHaveLength(1);
      expect(out.items[0].rasterPath).toBeUndefined();
      expect(out.warning).toBeUndefined();
    }
  });

  it("AI extract sends the crop, and takes the redraw back inline as a data URL (no download)", async () => {
    const b64 = Buffer.from(WEBP).toString("base64");
    const analysis = { colours: [{ name: "Navy", hex: "#061D46" }, { name: "Gold<script>", hex: "#EDB83B" }, { name: "x", hex: "red" }], style: "geometric", remove: ["GB badge"], notes: "Slashes." };
    const call = vi.fn(async () => ({ ok: true, images: [{ url: `data:image/webp;base64,${b64}`, format: "webp" }], analysis, creditsCharged: 1.5, balance: 10, usedToday: 1, dailyLimit: null }));
    const fetch = vi.fn(async () => response(WEBP));
    const { gen } = make({ call, fetch });
    const img = "data:image/png;base64,iVBORw0KGgo=";
    const r = await gen.generate({ mode: "extract", ai: true, prompt: "x", n: 2, garment: "Polo", imageDataUrl: img, aspect: 1.25 });
    expect(call).toHaveBeenCalledWith("generateDesign", { mode: "extract", ai: true, prompt: "", garment: "Polo", n: 1, imageDataUrl: img, aspect: 1.25 }, 290_000);
    expect(fetch).not.toHaveBeenCalled();
    if (!r.ok) throw new Error(r.message);
    const item = r.items[0];
    expect(item.format).toBe("webp");
    expect(item.dataUrl).toBe(`data:image/webp;base64,${b64}`);
    expect(fs.existsSync(item.path)).toBe(true);
    // Sol's analysis comes along, checked again: valid colours only, no markup in names.
    expect(r.analysis).toEqual({ colours: [{ name: "Navy", hex: "#061d46" }, { name: "Goldscript", hex: "#edb83b" }], style: "geometric", remove: ["GB badge"], notes: "Slashes." });
  });

  it("refuses inline results that aren't pictures, and links that aren't https", async () => {
    const call = vi.fn(async () => ({ ok: true, images: [{ url: "data:text/html;base64,PGgxPg==", format: "webp" }, { url: "http://x/a.svg", format: "svg" }], creditsCharged: 1, balance: 10, usedToday: 1, dailyLimit: null }));
    const { gen } = make({ call, fetch: vi.fn(async () => response(bytesOf(SVG))) });
    const r = await gen.generate({ mode: "describe", prompt: "navy sash", garment: "Jersey", n: 2 });
    expect(r.ok).toBe(false);
  });

  it("extract by part keeps each trace's part name and downloads every SVG, also when some parts are missing", async () => {
    const img = "data:image/png;base64,iVBORw0KGgo=";
    const call = vi.fn(async () => ({
      ok: true,
      images: [
        { url: "https://x/front.svg", format: "svg", part: "Front" },
        { url: "https://x/back.svg", format: "svg", part: "Back" },
      ],
      creditsCharged: 0,
      balance: 10,
      usedToday: 1,
      dailyLimit: null,
    }));
    const fetch = vi.fn(async () => response(bytesOf(SVG)));
    const { gen } = make({ call, fetch });
    const r = await gen.generate({ mode: "extract", n: 1, garment: "Jersey", parts: [{ part: "Front", imageDataUrl: img }, { part: "Back", imageDataUrl: img }, { part: "Left Sleeve", imageDataUrl: img }] });
    expect(call).toHaveBeenCalledWith("generateDesign", expect.objectContaining({ mode: "extract", n: 1, parts: expect.arrayContaining([expect.objectContaining({ part: "Left Sleeve" })]) }), 290_000);
    if (!r.ok) throw new Error(r.message);
    expect(r.items.map((i) => i.part)).toEqual(["Front", "Back"]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(r.items.every((i) => fs.existsSync(i.path))).toBe(true);
  });

  it("takes the admin flag from the server even when the profile lookup fails", async () => {
    const call = vi.fn(async () => ({ ok: true, admin: true, enabled: false, balance: 0, dailyLimit: 20, usedToday: 0, costs: {}, packs: [] }));
    const { gen } = make({ call, isAdmin: async () => { throw new Error("offline"); } });
    const a = await gen.account();
    if (!a.ok) throw new Error(a.message);
    expect(a.admin).toBe(true);
    expect(a.costs.copy).toBe(0.5);
    expect(blockedReason(a, { mode: "copy", n: 1 })).toBeNull();
  });

  it("opens only https payment pages", async () => {
    const open = vi.fn(async () => undefined);
    const { gen } = make({ call: vi.fn(async () => ({ ok: true, checkoutUrl: "https://checkout.paymongo.com/cs_1" })), openExternal: open });
    expect(await gen.buy({ packId: "p1" })).toEqual({ ok: true });
    expect(open).toHaveBeenCalledWith("https://checkout.paymongo.com/cs_1");
    const open2 = vi.fn(async () => undefined);
    const { gen: g2 } = make({ call: vi.fn(async () => ({ ok: true, checkoutUrl: "javascript:alert(1)" })), openExternal: open2 });
    expect(await g2.buy({ packId: "p1" })).toMatchObject({ ok: false, code: "payment_error" });
    expect(open2).not.toHaveBeenCalled();
  });

  it("learns a shop style from up to 10 small pictures", async () => {
    const call = vi.fn(async () => ({ ok: true, styleId: "st_1", name: "Shop style 1" }));
    const { gen } = make({ call });
    const img = "data:image/jpeg;base64,/9j/AAAA";
    expect(await gen.style({ images: [img, img], name: "Shop style 1" })).toEqual({ ok: true, styleId: "st_1" });
    expect(call).toHaveBeenCalledWith("createShopStyle", { images: [img, img], name: "Shop style 1" }, 290_000);
    expect(await gen.style({ images: Array(11).fill(img) })).toMatchObject({ ok: false, code: "bad_request" });
    expect(await gen.style({ images: ["https://evil/x.png"] })).toMatchObject({ ok: false, code: "bad_request" });
  });

  it("knows a file by its first bytes", () => {
    expect(sniff(bytesOf(`<?xml version="1.0"?>\n${SVG}`))).toBe("svg");
    expect(sniff(WEBP)).toBe("webp");
    expect(sniff(bytesOf("<html><body>error</body></html>"))).toBeNull();
    expect(dayFolder(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("server errors reach the app", () => {
  it("returns the error body of a failed function call instead of throwing", async () => {
    const client = { functions: { invoke: async () => Promise.reject(Object.assign(new Error("Request failed with status code 402"), { status: 402, data: { ok: false, code: "not_enough_credits", message: "Buy credits." } })) } };
    expect(await invokeFunction(client as never, "generateDesign", {}, 1000)).toEqual({ ok: false, code: "not_enough_credits", message: "Buy credits." });
  });
});

describe("applying a result to a part", () => {
  const part = (layers: PartDesign["layers"]): PartDesign => ({ background: "#1e3a8a", layers });
  it("goes under the first lettering layer", () => {
    const p = part([shapeLayer({ name: "stripe" }), textLayer({ name: "Team" }), textLayer({ name: "Number" })]);
    expect(generatedIndex(p)).toBe(1);
    expect(generatedIndex(part([shapeLayer()]))).toBe(1);
    expect(generatedIndex(part([]))).toBe(0);
  });
  it("never splits a group or a clipped layer from its base", () => {
    const p = part([shapeLayer({ name: "base" }), shapeLayer({ name: "g1", groupId: "g" }), textLayer({ name: "g2", groupId: "g" }), shapeLayer({ name: "clipped" })]);
    p.groups = [{ id: "g", name: "Group" }];
    expect(generatedIndex(p)).toBe(1);
    const q = part([shapeLayer({ name: "base" }), textLayer({ name: "clipped text", clip: true })]);
    expect(generatedIndex(q)).toBe(0);
  });
  it("puts one layer on each chosen part as a single new design, edge to edge", () => {
    const d: Design = { id: "dsn_1", name: "T", profileId: "prof", referenceSizeId: "m", createdAt: "", updatedAt: "", parts: { front: part([textLayer({ name: "23" })]), back: part([]) } };
    const art = vectorArtOf({ vw: 300, vh: 400, groups: [{ color: "#1e3a8a", d: "M0 0H300V400H0Z" }, { color: "#f2b33d", d: "M0 0H10V10Z" }, { color: "#1e3a8a", d: "M1 1H2V2Z" }] });
    expect(art.groups[0]).toMatchObject({ original: "#1e3a8a", share: 2 / 3 });
    const next = applyGenerated(d, ["front", "back"], () => generatedLayer({ kind: "vector", art }, "Generated design"));
    expect(next).not.toBe(d);
    expect(d.parts.front.layers).toHaveLength(1);
    expect(next.parts.front.layers.map((l) => l.name)).toEqual(["Generated design", "23"]);
    expect(next.parts.back.layers).toHaveLength(1);
    expect(next.parts.front.layers[0].id).not.toBe(next.parts.back.layers[0].id);
    expect(next.parts.front.layers[0]).toMatchObject({ kind: "vector", x: 0, y: 0, w: 1, h: 1, fit: "cover", cropped: true, sizing: "stretch" });
    const sketch = generatedLayer({ kind: "image", src: "/tmp/a.webp" }, "Generated design");
    expect(sketch).toMatchObject({ kind: "image", src: "/tmp/a.webp", fit: "cover", w: 1, h: 1 });
  });
});

describe("applying a traced design to the chosen parts", () => {
  const empty = (): PartDesign => ({ background: null, layers: [] });
  const art = vectorArtOf({ vw: 300, vh: 400, groups: [{ color: "#1e3a8a", d: "M0 0H300V400H0Z" }, { color: "#ffffff", d: "M10 10H50V50H10Z" }, { color: "#fefefe", d: "M60 10H90V50H60Z" }] });
  const design = (): Design => ({
    id: "dsn_1",
    name: "T",
    profileId: "prof",
    referenceSizeId: "m",
    createdAt: "",
    updatedAt: "",
    parts: { f: { background: "#000000", layers: [shapeLayer({ name: "stripe" }), textLayer({ name: "23" })] }, b: empty(), ls: empty(), rs: { background: "#ff0000", layers: [shapeLayer({ name: "cuff" })] } },
  });

  it("puts colour layers on each chosen part, under the lettering, edge to edge like a template", () => {
    const d = design();
    const next = applyToParts(d, ["f", "b", "ls"], { kind: "vector", art, source: "/gen/a.svg" }, "Generated design");
    expect(next).not.toBe(d);
    // Near whites share one layer; the layers sit above the old art and under the lettering.
    expect(next.parts.f.layers.map((l) => l.name)).toEqual(["stripe", "Blue", "White", "23"]);
    expect(next.parts.b.layers.map((l) => l.name)).toEqual(["Blue", "White"]);
    expect(next.parts.ls.layers.map((l) => l.name)).toEqual(["Blue", "White"]);
    for (const l of next.parts.b.layers) expect(l).toMatchObject({ kind: "vector", x: 0, y: 0, w: 1, h: 1, fit: "cover", cropped: true, sizing: "stretch", source: "/gen/a.svg" });
    // Every piece of the trace is kept, split over the layers.
    const pieces = next.parts.b.layers.flatMap((l) => (l.kind === "vector" ? l.groups : []));
    expect(pieces.map((g) => g.color).sort()).toEqual(["#1e3a8a", "#fefefe", "#ffffff"]);
  });

  it("leaves the parts not chosen untouched and the old design unchanged (one new design, one undo step)", () => {
    const d = design();
    const next = applyToParts(d, ["f", "b"], { kind: "vector", art }, "Generated design");
    expect(next.parts.rs).toBe(d.parts.rs);
    expect(next.parts.ls).toBe(d.parts.ls);
    expect(d.parts.f.layers).toHaveLength(2);
    expect(d.parts.b.layers).toHaveLength(0);
    expect(next.parts.f.background).toBe("#000000");
  });

  it("gives every part its own layer ids", () => {
    const next = applyToParts(design(), ["b", "ls"], { kind: "vector", art }, "Generated design");
    const ids = [...next.parts.b.layers, ...next.parts.ls.layers].map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts a picture result on as one layer", () => {
    expect(generatedLayers({ kind: "image", src: "/tmp/a.webp" }, "Generated design")).toEqual([expect.objectContaining({ kind: "image", name: "Generated design", w: 1, h: 1 })]);
  });

  it("sends the one crop as a single named part", () => {
    const img = "data:image/png;base64,AAAA";
    expect(cleanRequest({ mode: "extract", n: 1, parts: [{ part: EXTRACT_PART, imageDataUrl: img }] }).parts).toEqual([{ part: "Design", imageDataUrl: img }]);
  });
});

describe("photoCanvasSize", () => {
  it("leaves a normal photo alone and caps a big one", () => {
    expect(photoCanvasSize(1200, 1500)).toMatchObject({ width: 1200, height: 1500, dx: 0, dy: 0 });
    expect(photoCanvasSize(4000, 3000)).toMatchObject({ width: 2048, height: 1536 });
  });
  it("enlarges small photos and crops so no side is under 512 (256 is the floor)", () => {
    expect(photoCanvasSize(120, 200)).toMatchObject({ width: 512, height: 853, dx: 0, dy: 0 });
    expect(photoCanvasSize(64, 64)).toMatchObject({ width: 512, height: 512 });
  });
  it("pads a very thin crop instead of going past the size cap", () => {
    const r = photoCanvasSize(64, 1000);
    expect(r.height).toBeLessThanOrEqual(2048);
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(512);
    expect(r.dx).toBeGreaterThan(0);
  });
});

describe("generations kept with a design", () => {
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#123456"/></svg>';
  function saved(name: string, bytes: string | Buffer) {
    const folder = path.join(dir, "generated", "2026-12-21");
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, name);
    fs.writeFileSync(file, bytes);
    return file;
  }

  it("keeps results newest first, saves a traced design's SVG, and reads them back", () => {
    const { gen } = make();
    const a = saved("a.svg", SVG);
    expect(gen.remember("dsn_1", [{ id: "a", at: 1, mode: "describe", format: "svg", path: a, prompt: "navy sash" }])).toHaveLength(1);
    const png = saved("b-flat.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]));
    const kept = gen.remember("dsn_1", [
      { id: "b", at: 2, mode: "extract", format: "svg", path: png, rasterPath: png, traced: true, svg: SVG, palette: [{ name: "Navy<b>", hex: "#061D46" }, { name: "x", hex: "red" }] },
    ]);
    expect(kept[0].path).toMatch(/b-traced\.svg$/);
    expect(fs.readFileSync(kept[0].path, "utf8")).toBe(SVG);
    const list = gen.history("dsn_1");
    expect(list.map((e) => e.id)).toEqual(["b", "a"]);
    expect(list[0]).toMatchObject({ traced: true, format: "svg", svg: SVG, palette: [{ name: "Navyb", hex: "#061d46" }] });
    expect(list[1]).toMatchObject({ prompt: "navy sash", mode: "describe" });
    // Other designs have their own lists.
    expect(gen.history("dsn_2")).toEqual([]);
  });

  it("refuses files outside its folder and odd design ids, and forgets on request", () => {
    const { gen } = make();
    const outside = path.join(os.tmpdir(), `outside-${Date.now()}.svg`);
    fs.writeFileSync(outside, SVG);
    expect(gen.remember("dsn_1", [{ id: "x", at: 1, mode: "describe", format: "svg", path: outside }])).toEqual([]);
    expect(gen.remember("../evil", [{ id: "a", at: 1, mode: "describe", format: "svg", path: saved("a.svg", SVG) }])).toEqual([]);
    fs.rmSync(outside);
    gen.remember("dsn_1", [{ id: "a", at: 1, mode: "describe", format: "svg", path: saved("a.svg", SVG) }]);
    expect(gen.forget("dsn_1", "a")).toBe(true);
    expect(gen.history("dsn_1")).toEqual([]);
    // A file deleted from the computer is left out of the list.
    gen.remember("dsn_1", [{ id: "c", at: 1, mode: "sketch", format: "webp", path: saved("c.svg", SVG) }]);
    fs.rmSync(path.join(dir, "generated", "2026-12-21", "c.svg"));
    expect(gen.history("dsn_1")).toEqual([]);
  });
});
