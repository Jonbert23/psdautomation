import { createCipheriv, pbkdf2Sync } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const opened: string[] = [];
vi.mock("electron", () => ({
  app: { getAppPath: () => "/nowhere", getPath: () => dir || os.tmpdir() },
  dialog: {},
  shell: { openExternal: async (u: string) => void opened.push(u) },
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s).map((b) => b ^ 90), decryptString: (b: Buffer) => Buffer.from(b.map((x) => x ^ 90)).toString() },
}));
/** The engine and ffmpeg are stand-ins: each call is answered by `engine`. */
let keychain: () => Promise<string> = async () => "";
let engine: (args: string[], o: { onLine?: (l: string) => void; signal?: AbortSignal }) => Promise<string> = async () => "";
vi.mock("../electron/reels/run", () => ({ run: (cmd: string, args: string[], o = {}) => (cmd === "node" ? engine(args, o) : cmd === "/usr/bin/security" ? keychain() : cmd === "claude" ? Promise.reject(new Error("no claude")) : Promise.reject(new Error("no " + cmd))), toolEnv: async () => ({}) }));

import { authorizeUrl, SocialAccounts } from "../electron/reels/accounts";
import { ReelsService } from "../electron/reels/service";
import { goesEarly, upload } from "../electron/reels/upload";
import { briefProblem, cleanBrief, cleanTags, defaultReelSettings, linesFor, newBrief, nextSlot, overallProgress, postOn, postText, type ReelPost } from "../shared/reels";

import { boxToPanel, changedColour, fromPanel, mainColour, ownWords, placeItem, placeLogos, toPanel } from "../shared/photoFit";
import { settle } from "../src/lib/photoArt";
import { agreed } from "../src/lib/fontMatch";
import { dropRunners, isLarge, leanOf, middleHeight, riseOf, strokeOf } from "../src/lib/reelLettering";
import { cleanPhoto, fontByLabel, fontForTemplate, layoutFields, layoutProblem, losesALetter, logoFor, photoProblem, readableInk, roomFor, shirtFor, standsOut, type PhotoItem, type Rgb } from "../shared/reelDesign";
import { DESIGN_TEMPLATES } from "../shared/designTemplates";
import { timeline } from "../../promo-reel/auto/timeline.mjs";

const settings = defaultReelSettings(), T = { id: "t1", name: "One", group: "G", colors: ["#111111"] };
const post = (p: Partial<ReelPost> = {}): ReelPost => ({ id: "p", reelId: "r", platform: "youtube", title: "T", caption: "Hello", hashtags: ["a"], targetId: "UC1", targetName: null, privacy: "public", at: new Date().toISOString(), status: "scheduled", url: null, note: null, error: null, liveAt: null, created: "", ...p });
const reply = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), init);
const until = async (ok: () => boolean) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); expect(ok()).toBe(true); };

let dir = "";
let calls: { url: string; init: RequestInit }[] = [];
function net(answer: (url: string, init: RequestInit) => Response) {
  calls = [];
  vi.stubGlobal("fetch", async (u: string | URL, init: RequestInit = {}) => { calls.push({ url: String(u), init }); return answer(String(u), init); });
}
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "reels-")); opened.length = 0; engine = async () => ""; net((u) => { throw new Error(`unexpected request ${u}`); }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

describe("briefs", () => {
  it("cleans whatever the page sends", () => {
    const b = cleanBrief({ templateId: 5, layout: "L", model: "evil", team: "x".repeat(90), color: { from: "#ABCDEF", to: "#abcdef" }, logos: [{ file: "../../secret.png" }, { file: "logo-a1.svg", name: "a", side: "right" }], players: [{ name: "ann", number: "1a2", size: "M" }], voice: { on: "yes", speed: 99 } }, settings);
    expect(b).toMatchObject({ templateId: "", layout: "L", model: "chinese-collar", color: null, logos: [{ file: "logo-a1.svg", name: "a", side: "right" }], players: [{ name: "ANN", number: "12", size: "M" }] });
    expect(b.team).toHaveLength(24);
    expect(b.voice).toMatchObject({ on: false, speed: 1.6 });
  });
  it("says what is missing before a reel can be made", () => {
    const b = newBrief(settings, T);
    expect(briefProblem(newBrief(settings))).toMatch(/template/);
    expect(briefProblem(b)).toBeNull();
    expect(briefProblem({ ...b, players: [{ name: "", number: "1", size: "M" }] })).toMatch(/player/);
    expect(briefProblem({ ...b, voice: { ...b.voice, on: true } })).toMatch(/no lines/);
  });
  it("asks only for the lines of the parts that are shown", () => {
    const b = { ...newBrief(settings, T), font: null };
    expect(linesFor(b).map((l) => l.id)).not.toEqual(expect.arrayContaining(["font"]));
    expect(linesFor({ ...b, color: { from: "#000000", to: "#ffffff" } }).map((l) => l.id)).toContain("color");
  });
  it("progress only goes up through the steps", () => {
    const at = (["record", "render", "check"] as const).map((step) => overallProgress({ status: "making", step, progress: 0.5 }));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(overallProgress({ status: "ready", step: null, progress: 0 })).toBe(1);
  });
  it("tidies hashtags and keeps them inside the length", () => {
    expect(cleanTags("#One, two  #one t-wo!")).toEqual(["one", "two"]);
    const t = postText({ caption: "x".repeat(3000), hashtags: ["jersey"] }, 2200);
    expect(t.length).toBeLessThanOrEqual(2200);
    expect(t.endsWith("#jersey")).toBe(true);
  });
  it("spaces automatic posts and ignores failed ones", () => {
    const now = Date.now(), at = new Date(now - 3600e3).toISOString();
    expect(nextSlot([post({ at, status: "failed" })], ["youtube"], 20, now)).toBeNull();
    expect(Date.parse(nextSlot([post({ at, status: "published" })], ["youtube"], 20, now)!)).toBe(Date.parse(at) + 20 * 3600e3);
    expect(postOn([post({ status: "cancelled" })], "r", "youtube")).toBeUndefined();
  });
});

const PNG = `data:image/png;base64,${Buffer.from("png").toString("base64")}`;
const PHOTO = { file: "photo-a1.jpg", name: "kit.jpg", w: 1000, h: 1200, read: true, crops: { front: { x: 100, y: 100, w: 400, h: 700 } }, art: {}, items: [{ id: "i1", role: "team", side: "front", seen: "SPORT", text: "", x: 0.2, y: 0.3, w: 0.4, h: 0.06, rotation: 0, color: "#FFFFFF", font: "anton" }, { id: "i2", role: "logo", side: "front", x: 0.2, y: 0.2, w: 0.1, h: 0.1 }] };

describe("the reel's own design choices", () => {
  const many = (c: Rgb, n = 100): Rgb[] => Array.from({ length: n }, () => c);
  const WHITE: Rgb = [255, 255, 255], NAVY: Rgb = [22, 38, 72];
  it("never prints white on white", () => {
    const ink = readableInk("#ffffff", many(WHITE), ["#ffffff", "#162648", "#c0c4ca"]);
    expect(ink).toEqual({ color: "#162648", outline: null });
  });
  it("keeps the design's colour when it can be read", () => expect(readableInk("#ffffff", many(NAVY), ["#ee1c24"])).toEqual({ color: "#ffffff", outline: null }));
  it("moves red lettering off navy, but lets a large number keep it", () => {
    expect(readableInk("#ee1c24", many(NAVY), ["#ee1c24", "#162648", "#ffffff"]).color).toBe("#ffffff");
    expect(readableInk("#ee1c24", many(WHITE), ["#162648"], 3).color).toBe("#ee1c24");
  });
  it("adds an outline where black and white stripes meet", () => {
    const ink = readableInk("#ffffff", [...many(WHITE), ...many([0, 0, 0])], []);
    expect(ink.outline).not.toBeNull();
    expect(standsOut(ink.color, many([parseInt(ink.outline!.slice(1, 3), 16), parseInt(ink.outline!.slice(3, 5), 16), parseInt(ink.outline!.slice(5, 7), 16)]))).toBeGreaterThan(7);
  });
  it("keeps a red number red over grey lines and a navy stripe, with an outline", () => {
    expect(readableInk("#ee1c24", [...many(WHITE, 60), ...many([192, 196, 202], 25), ...many(NAVY, 15)], ["#ee1c24", "#162648"], 3)).toMatchObject({ color: "#ee1c24", outline: expect.any(String) });
  });
  it("notices a word whose last letter disappears", () => {
    const clean = Array.from({ length: 11 }, () => many(WHITE, 20));
    expect(losesALetter("#162648", clean)).toBe(false);
    expect(losesALetter("#162648", [...clean, many(NAVY, 20)])).toBe(true);
  });
  it("gives every logo place a logo, and keeps a longer name off its neighbour", () => {
    const at = (id: string, x: number, w: number): PhotoItem => ({ id, role: "logo", side: "front", seen: "", text: "", x, y: 0.3, w, h: 0.1, rotation: 0, color: "#ffffff", font: "Anton" });
    expect(placeLogos([at("a", 0.1, 0.1), at("b", 0.7, 0.1)]).map(logoFor)).toEqual(["left", "right"]);
    expect(placeLogos([at("a", 0.35, 0.3), { ...at("b", 0.3, 0.4), side: "back" }, { ...at("c", 0, 0.1), side: "left" }]).map(logoFor)).toEqual(["right", "left", "left"]);
    const name = { ...at("n", 0.2, 0.3), role: "team" as const }, mark = at("m", 0.55, 0.1);
    expect(roomFor(name, [name, mark], 1.2).most).toBeLessThan(0.4);
    expect(roomFor(name, [name, { ...mark, text: "none" }], 1.2)).toEqual({ grow: 1.2, most: 1, down: 0 });
  });
  it("goes from the photo to the panel and back, never past an edge", () => {
    for (const side of ["front", "back"] as const) for (const x of [0, 0.2, 0.5, 0.77, 1]) for (const y of [0.05, 0.4, 0.9]) {
      const [u, v] = toPanel(side, x, y), [bx, by] = fromPanel(side, u, v);
      expect(bx).toBeCloseTo(x, 3); expect(by).toBeCloseTo(y, 3);
    }
    // A redraw a little wider or narrower than the photo still ends at the panel's edge.
    for (const sx of [0.9, 1, 1.1]) { expect(fromPanel("back", 0, 0.5, sx)[0]).toBeCloseTo(0, 3); expect(fromPanel("back", 1, 0.5, sx)[0]).toBeCloseTo(1, 3); }
    const b = boxToPanel("front", { x: 0.35, y: 0.2, w: 0.3, h: 0.2 });
    expect(b.x + b.w / 2).toBeCloseTo(0.5, 3); expect(b.w).toBeLessThan(0.3);
  });
  it("puts sleeve logos where the photo shows them, in their own shape", () => {
    const p = cleanPhoto({ ...PHOTO, items: [{ ...PHOTO.items[1], id: "s1", side: "left", facing: "front", badge: true, w: 0.2, h: 0.12 }] })!, i = p.items[0];
    expect(i).toMatchObject({ side: "left", facing: "front", badge: true });
    const f = placeItem(i, p, "v-neck-tee", 1.77), k = placeItem({ ...i, facing: "back" }, p, "v-neck-tee", 1.77);
    expect(f.x + f.w / 2).toBeCloseTo(0.34, 2); expect(k.x + k.w / 2).toBeCloseTo(0.7, 2);
    expect((f.w * 1.77) / f.h).toBeCloseTo((0.2 * 400) / (0.12 * 700), 2);
  });
  it("changes the kit's colour and what the photo shows of it, and nothing else", () => {
    const kit = [{ hex: "#ead8c1", share: 0.45 }, { hex: "#601f2a", share: 0.3 }, { hex: "#191919", share: 0.2 }, { hex: "#ba986a", share: 0.01 }], all = kit.map((k) => k.hex), change = { from: "#601f2a", to: "#db2777" };
    expect(mainColour(kit)).toBe("#601f2a"); expect(mainColour([{ hex: "#eeeeee", share: 0.6 }, { hex: "#222222", share: 0.4 }])).toBeNull();
    expect(["#4f1320", "#15151a", "#ead9c3"].map((c) => changedColour(c, change, all))).toEqual(["#db2777", "#15151a", "#ead9c3"]);
    expect(changedColour("#4f1320", null, all)).toBe("#4f1320");
  });
  it("has words of its own for every line, not the same one twice", () => {
    const used = new Set<string>();
    expect(new Set(["RISE", "TOGETHER", "WIN", "STRENGTH · HONOR · UNITY"].map((w) => ownWords(w, used))).size).toBe(4);
  });
  it("doesn't take a stripe under the letters for a letter", () => {
    const W = 100, H = 40, m = new Uint8Array(W * H), at = (x: number, y: number) => m[y * W + x];
    for (let x = 0; x < W; x++) { m[35 * W + x] = 1; if (x > 10 && x < 90 && x % 10 < 6) for (let y = 8; y < 25; y++) m[y * W + x] = 1; }
    dropRunners(m, W, H);
    expect(at(50, 35)).toBe(0); expect(at(52, 15)).toBe(1);
  });
  it("moves a line clear of a shape in its own colour, and leaves a clear one alone", () => {
    const W = 200, H = 400, data = new Uint8ClampedArray(W * H * 4).map((_, n) => (n % 4 === 3 ? 255 : Math.floor(n / 4 / W) >= 100 ? 230 : 60));
    const s = { c: { width: W, height: H }, x: { getImageData: () => ({ data }) } } as never;
    const i: PhotoItem = { id: "a", role: "text", side: "back", seen: "", text: "", x: 0.2, y: 0.235, w: 0.6, h: 0.025, rotation: 0, color: "#e6e6e6", font: "Anton" };
    const up = settle(s, i);
    expect(up.y + up.h).toBeLessThanOrEqual(0.25); expect(up.y).toBeGreaterThan(0.2);
    expect(settle(s, { ...i, y: 0.1 }).y).toBe(0.1);
  });
  it("tells how far letters lean and how thick they are", () => {
    const W = 300, H = 100, bars = (lean: number, thick: number) => { const m = new Uint8Array(W * H); for (let y = 10; y < 90; y++) for (let n = 0; n < 6; n++) for (let q = 0; q < thick; q++) m[y * W + Math.round(40 + n * 35 + q + lean * (50 - y))] = 1; return m; };
    expect(leanOf(bars(0, 10), W, H)).toBe(0); expect(leanOf(bars(0.24, 10), W, H)).toBeCloseTo(0.24, 1);
    expect(strokeOf(bars(0, 8), W, [40, 10, 183, 80])).toBeCloseTo(0.1, 2); expect(strokeOf(bars(0, 16), W, [40, 10, 191, 80])).toBeCloseTo(0.2, 2);
  });
  it("takes the height of arched letters from the upright ones in the middle", () => {
    const W = 200, m = new Uint8Array(W * 100); for (let x = 20; x < 180; x++) { const o = Math.abs(x - 100) > 55 ? 10 : 0; for (let y = 30 - o; y < 70 + o; y++) m[y * W + x] = 1; }
    expect(middleHeight(m, W, [20, 20, 160, 60])).toBe(40);
  });
  it("weighs the fonts picked by eye together with the reader's own", () => {
    const style = { lead: { like: ["Amarante", "Rye", "Almendra SC"] } as PhotoItem, options: ["Amarante", "Rye", "Almendra SC", "Oswald"] };
    expect(agreed(style, [2, 1, 3])).toBe("Amarante"); expect(agreed(style, [2, 4, 3])).toBe("Rye"); expect(agreed(style, [])).toBe("");
  });
  it("keeps what makes a photo's lettering its own, and only fonts the Studio has", () => {
    const i = cleanPhoto({ ...PHOTO, items: [{ ...PHOTO.items[0], font: "Amarante", caps: 0.75, edge: "#C8962C", leans: true, slant: 0.2, squeeze: 0.3, spacing: 0.1, like: ["Amarante", "No Such Font", "Rye"] }] })!.items[0];
    expect(i).toMatchObject({ font: "Amarante", caps: 0.75, edge: "#c8962c", leans: true, slant: 0.2, squeeze: 0.6, spacing: 0.1, like: ["Amarante", "Rye"] });
    expect([..."Home 7"].map(isLarge)).toEqual([true, false, false, false, true, true]);
  });
  it("measures the arch a line of letters stands on", () => {
    const W = 400, H = 120, line = (sag: number) => { const m = new Uint8Array(W * H); for (let x = 20; x < 380; x++) if (x % 24 < 16) { const t = (x - 200) / 180, top = Math.round(20 + sag * t * t); for (let y = top; y < top + 30; y++) m[y * W + x] = 1; } return m; };
    expect(riseOf(line(40), W, H)!.sag).toBeGreaterThan(32); expect(Math.abs(riseOf(line(0), W, H)!.sag)).toBeLessThan(3);
  });
  it("gives every template a font the Studio has, always the same one", () => {
    for (const t of DESIGN_TEMPLATES) { expect(fontByLabel(fontForTemplate(t)), t.name).toBeTruthy(); expect(fontForTemplate(t)).toBe(fontForTemplate(t)); }
    expect(new Set(DESIGN_TEMPLATES.map(fontForTemplate)).size).toBeGreaterThan(6);
  });
  it("takes every layout with a front, a back, a name and a number", () => {
    const p = (parts: string[], keys: [string, string][]) => ({ parts: parts.map((name) => ({ name, enabled: true })), attributes: keys.map(([key, type], sortOrder) => ({ key, type, sortOrder })), sizes: [{ label: "M", enabled: true }], presetAssignments: [{}] }) as never;
    const tank = p(["Front Body", "Back Body"], [["number", "number"], ["name", "text"]]), raglan = p(["Front", "Back", "Left Sleeve", "Right Sleeve"], [["name", "text"], ["front_number", "text"], ["back_number", "text"]]);
    expect(layoutProblem(tank)).toBe(""); expect(layoutProblem(raglan)).toBe("");
    expect(layoutFields(raglan)).toEqual({ name: "name", number: "back_number" });
    expect(layoutProblem(p(["Front"], [["name", "text"]]))).toMatch(/back/);
    expect(layoutProblem(p(["Front", "Back"], [["name", "text"]]))).toMatch(/Number/);
    expect([shirtFor("Women V-Neck Long Sleeve", "polo"), shirtFor("Men V-Neck Raglan T-Shirt", "polo"), shirtFor("Other", "polo")]).toEqual(["long-sleeve", "raglan-tee", "polo"]);
  });
  it("trusts nothing in a photo from the page", () => {
    expect(cleanPhoto({ file: "../x.png" })).toBeNull();
    const p = cleanPhoto({ ...PHOTO, crops: { front: { x: -50, y: 1e9, w: 1e9, h: 100 } }, items: [{ ...PHOTO.items[0], role: "evil", color: "red", w: 50, font: "nope" }] })!;
    expect(p.crops.front).toEqual({ x: 0, y: 1100, w: 1000, h: 100 });
    expect(p.items[0]).toMatchObject({ role: "text", color: "#ffffff", w: 1, font: "Anton" });
    expect(photoProblem(null)).toMatch(/photo/); expect(photoProblem(cleanPhoto(PHOTO))).toMatch(/flat design/);
  });
  it("can be started as soon as the photo is added, but is only recorded with its design", () => {
    const b = { ...newBrief(settings), source: "photo" as const, photo: null as ReturnType<typeof cleanPhoto> };
    expect(briefProblem(b, true)).toMatch(/Add a photo/);
    b.photo = cleanPhoto({ ...PHOTO, read: false, crops: {}, items: [] });
    expect(briefProblem(b, true)).toBeNull();
    expect(briefProblem(b)).toMatch(/Mark the front/);
    expect(linesFor(b).map((l) => l.id)).toEqual(expect.arrayContaining(["photo", "team", "logos", "back", "order"]));
  });
  it("shows the colour change in a photo reel only when there was one", () => {
    const b = { ...newBrief(settings), source: "photo" as const, photo: cleanPhoto({ ...PHOTO, paint: "#DB2777" }) };
    expect(b.photo!.paint).toBe("#db2777"); expect(linesFor(b).map((l) => l.id)).toContain("color");
    const meta = { photo: ["front"], logos: [], texts: {}, items: [{ id: "i1", side: "front", full: 1, field: 0, typed: 6, x: 1, y: 1 }, { id: "i2", side: "front", quick: 1, full: 0, field: 0, typed: 3, x: 1, y: 1 }], orderTyped: 5, run: 3 };
    expect(timeline(b, meta).sections.map((x) => x.id)).not.toContain("color");
    expect(timeline(b, { ...meta, recolour: { front: 3, back: 2, left: 1, right: 1 } }).sections.map((x) => x.id)).toContain("color");
  });
  it("plays a photo reel without the gallery, and asks for the right lines", () => {
    const b = { ...newBrief(settings), source: "photo" as const, photo: cleanPhoto(PHOTO), logos: [{ file: "logo-a.svg", name: "a", side: "left" as const }] };
    expect(linesFor(b).map((l) => l.id)).toEqual(["photo", "team", "logos", "order", "files", "end"].sort((x, y) => linesFor(b).findIndex((l) => l.id === x) - linesFor(b).findIndex((l) => l.id === y)));
    const meta = { photo: ["front"], logos: [{ side: "front", gone: 0, scale: 12, x: 1, y: 1 }], texts: {}, items: [{ id: "i1", side: "front", full: 1, field: 0, typed: 6, x: 1, y: 1 }], orderTyped: 5, run: 3 };
    const t = timeline(b, meta), at = t.list.map(([x]) => x);
    expect(t.list.map(([, id]) => id)).not.toContain("g-top");
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(t.sections.map((s) => s.id)).toEqual(["photo", "logos", "team", "order", "files", "end"]);
  });
});

describe("social sign-in", () => {
  it("builds each platform's page address", () => {
    const y = new URL(authorizeUrl("youtube", { id: "cid" }, "st", "ver")), f = new URL(authorizeUrl("facebook", { id: "cid", config: "77" }, "st", "ver")), t = new URL(authorizeUrl("tiktok", { id: "cid" }, "st", "ver"));
    expect(y.searchParams.get("access_type")).toBe("offline");
    expect(f.searchParams.get("config_id")).toBe("77");
    expect(f.searchParams.has("scope")).toBe(false);
    expect(t.searchParams.get("client_key")).toBe("cid");
    expect(t.searchParams.get("code_challenge")).toMatch(/^[0-9a-f]{64}$/);
    for (const u of [y, f, t]) { expect(u.searchParams.get("redirect_uri")).toBe("http://localhost:53682/callback"); expect(u.searchParams.get("state")).toBe("st"); }
  });

  it("connects a YouTube channel through the browser and keeps it encrypted", async () => {
    const a = new SocialAccounts(dir);
    await expect(a.connect("youtube")).rejects.toThrow(/app ID/);
    a.saveApp("youtube", " cid ", " sec ");
    net((u) => (u.includes("oauth2.googleapis.com") ? reply({ access_token: "AT", refresh_token: "RT", expires_in: 3600 }) : reply({ items: [{ id: "UC1", snippet: { title: "Shop" } }] })));
    const done = a.connect("youtube").catch((e: Error) => e);
    await until(() => opened.length > 0);
    const state = new URL(opened[0]).searchParams.get("state");
    const visit = (q: string) => new Promise<string>((ok, no) => http.get(`http://127.0.0.1:53682/callback?${q}`, (r) => { let s = ""; r.on("data", (d) => (s += d)); r.on("end", () => ok(s)); }).on("error", no));
    expect(await visit("state=forged&code=x")).toContain("Not connected"); // someone else's code is refused and the wait goes on
    expect(await visit(`state=${state}&code=good`)).toContain("Connected");
    expect(await done).toBe("Shop");
    expect(String(calls[0].init.body)).toContain("code=good");
    const raw = fs.readFileSync(path.join(dir, "accounts.vault"), "utf8");
    expect(raw).not.toContain("RT"); expect(raw).not.toContain("sec");
    const again = new SocialAccounts(dir), [yt, fb] = await again.list({ youtubeChannelId: "", facebookPageId: "" });
    expect(yt).toMatchObject({ configured: true, connected: true, name: "Shop", targetId: "UC1", error: null });
    expect(fb).toMatchObject({ configured: false, connected: false });
    expect(JSON.stringify(yt)).not.toContain("AT");
    again.disconnect("youtube");
    expect((await again.list({ youtubeChannelId: "", facebookPageId: "" }))[0].connected).toBe(false);
  });
  it("stops waiting when the sign-in is cancelled", async () => {
    const a = new SocialAccounts(dir);
    a.saveApp("tiktok", "k", "s");
    const done = a.connect("tiktok").catch((e: Error) => e.message);
    await until(() => opened.length > 0);
    a.cancelSignIn();
    expect(await done).toMatch(/cancelled/);
  });
});

describe("the setup made in ShortReels Studio", () => {
  const list = (a: SocialAccounts) => a.list({ youtubeChannelId: "", facebookPageId: "" });
  function other(vault: unknown) {
    vi.spyOn(process, "platform", "get").mockReturnValue("darwin");
    const c = createCipheriv("aes-128-cbc", pbkdf2Sync("pw", "saltysalt", 1003, 16, "sha1"), Buffer.alloc(16, " ")), at = path.join(dir, "ShortReels Studio");
    fs.mkdirSync(at);
    fs.writeFileSync(path.join(at, "accounts.vault"), Buffer.concat([Buffer.from("v10"), c.update(JSON.stringify(vault)), c.final()]));
    fs.writeFileSync(path.join(at, "studio.json"), JSON.stringify({ settings: { facebook_page_id: "PG2" } }));
    return fs.readFileSync(path.join(at, "accounts.vault"));
  }
  const soon = Date.now() + 9e6, vault = { creds: { youtube: { id: "y", secret: "ys" }, facebook_pages: { id: "f", secret: "fs", config: "77" }, tiktok: { id: "t", secret: "ts" } }, tokens: { facebook_pages: { access: "FB", expires_at: soon }, tiktok: { access: "TT", refresh: "TR", expires_at: soon } }, youtube: { UC9: { name: "Shorts", avatar: null, tokens: { access: "YT", refresh: "YR", expires_at: soon } } } };

  it("is copied once the owner allows it, and ShortReels keeps its own", async () => {
    const before = other(vault), a = new SocialAccounts(path.join(dir, "mine"));
    keychain = async () => "pw\n";
    expect(await a.importShortReels()).toEqual({ ready: ["youtube", "facebook"], connect: ["tiktok"], channel: "", page: "PG2" });
    expect(await a.token("youtube", "UC9")).toBe("YT");
    expect(await a.token("facebook")).toBe("FB");
    await expect(a.token("tiktok")).rejects.toThrow(/isn't connected/);
    net(() => reply({ data: [] }));
    expect((await list(a)).map((x) => x.configured)).toEqual([true, true, true, true]);
    expect(fs.readFileSync(path.join(dir, "ShortReels Studio/accounts.vault")).equals(before)).toBe(true);
    await expect(a.importShortReels()).rejects.toThrow(/Nothing new/);
  });
  it("changes nothing when the owner says no", async () => {
    other(vault);
    keychain = async () => { throw new Error("User canceled"); };
    const a = new SocialAccounts(path.join(dir, "mine"));
    await expect(a.importShortReels()).rejects.toThrow(/didn't allow/);
    expect(fs.existsSync(path.join(dir, "mine"))).toBe(false);
  });
  it("leaves a platform alone that is already set up here", async () => {
    other(vault);
    keychain = async () => "pw";
    const a = new SocialAccounts(path.join(dir, "mine"));
    a.saveApp("youtube", "own", "own");
    expect((await a.importShortReels()).ready).toEqual(["facebook"]);
    await expect(a.token("youtube")).rejects.toThrow(/isn't connected/);
  });
});

describe("uploads", () => {
  const files = () => { const file = path.join(dir, "reel.mp4"), cover = path.join(dir, "cover.jpg"); fs.writeFileSync(file, Buffer.alloc(1000, 1)); fs.writeFileSync(cover, "jpg"); return { file, cover, coverAt: 2.5, wait: async () => undefined }; };
  const accounts = { token: async () => "TOK", page: async () => ({ id: "PG", name: "Page", access_token: "PT", instagram_business_account: { id: "IG", username: "shop" } }) } as unknown as SocialAccounts;

  it("hands a later public video to YouTube's own schedule", async () => {
    const at = new Date(Date.now() + 5 * 3600e3).toISOString(), p = post({ at });
    expect(goesEarly(p)).toBe(true);
    expect(goesEarly({ ...p, privacy: "unlisted" })).toBe(false);
    net((u) => (u.includes("uploadType=resumable") ? new Response("", { headers: { location: "https://up.example/1" } }) : reply({ id: "VID" })));
    const r = await upload({ post: p, ...files(), accounts });
    expect(r).toMatchObject({ url: "https://youtube.com/shorts/VID", liveAt: at });
    expect(JSON.parse(String(calls[0].init.body)).status).toMatchObject({ privacyStatus: "private", publishAt: at });
  });
  it("sends Facebook the video in parts, then finishes once", async () => {
    net((_u, init) => { const f = init.body as FormData, ph = f.get("upload_phase"), s = Number(f.get("start_offset")); return ph === "start" ? reply({ upload_session_id: "S", video_id: "V", start_offset: "0", end_offset: "600" }) : ph === "transfer" ? reply({ start_offset: String(s ? 1000 : 600), end_offset: "1000" }) : reply({ success: true }); });
    expect((await upload({ post: post({ platform: "facebook" }), ...files(), accounts })).url).toContain("v=V");
    expect(calls.map((c) => (c.init.body as FormData).get("upload_phase"))).toEqual(["start", "transfer", "transfer", "finish"]);
    expect(((calls[2].init.body as FormData).get("video_file_chunk") as Blob).size).toBe(400);
  });
  it("waits for Instagram to process the Reel before publishing", async () => {
    let asked = 0;
    net((u) => (u.endsWith("/IG/media") ? reply({ id: "C", uri: "https://up.example/ig" }) : u.includes("status_code") ? reply({ status_code: ++asked < 3 ? "IN_PROGRESS" : "FINISHED" }) : u.endsWith("media_publish") ? reply({ id: "M" }) : reply({ permalink: "https://instagram.com/reel/x" })));
    expect((await upload({ post: post({ platform: "instagram" }), ...files(), accounts })).url).toBe("https://instagram.com/reel/x");
    expect(asked).toBe(3);
    expect(String(calls[0].init.body)).toContain("thumb_offset=2500");
  });
  it("puts a TikTok in the inbox and says what to do next", async () => {
    net((u) => (u.includes("video/init") ? reply({ data: { publish_id: "P", upload_url: "https://up.example/tt" }, error: { code: "ok" } }) : u.includes("status/fetch") ? reply({ data: { status: "SEND_TO_USER_INBOX" }, error: { code: "ok" } }) : new Response("", { status: 201 })));
    expect((await upload({ post: post({ platform: "tiktok" }), ...files(), accounts })).note).toMatch(/inbox/);
  });
  it("reports a refusal in the platform's words", async () => {
    net(() => reply({ error: { message: "The user has exceeded the quota" } }, { status: 403 }));
    await expect(upload({ post: post(), ...files(), accounts })).rejects.toThrow("YouTube: The user has exceeded the quota");
  });
});

describe("the queue", () => {
  const preset = () => { const f = path.join(dir, "front.psd"); fs.writeFileSync(f, "x"); return f; };
  function service(over: { admin?: () => boolean } = {}) {
    const eng = path.join(dir, "engine"); fs.mkdirSync(path.join(eng, "auto"), { recursive: true }); fs.writeFileSync(path.join(eng, "auto/make.mjs"), "");
    fs.mkdirSync(path.join(eng, "auto/logos"), { recursive: true }); for (const f of ["wolf.svg", "dragon.png"]) fs.writeFileSync(path.join(eng, "auto/logos", f), f);
    const profile = { name: settings.defaults.layout, parts: ["Front", "Back", "Left sleeve", "Right sleeve"].map((name) => ({ name, enabled: true })), attributes: [{ key: "name", type: "text", sortOrder: 0 }, { key: "number", type: "number", sortOrder: 1 }], presetAssignments: [{ filePath: preset() }], sizes: ["M", "L", "XL"].map((label) => ({ label, enabled: true })) };
    const notes: string[] = [];
    const s = new ReelsService({ dir: path.join(dir, "reels"), isAdmin: over.admin ?? (() => true), window: () => null, changed: () => undefined, notify: (t) => void notes.push(t), sources: { library: () => ({ templates: [], shapes: [{ id: "own" }], patterns: [], backgrounds: [] }) as never, edits: () => ({ saved: {}, deleted: [] }) as never, deletedAssets: () => [], profiles: () => [profile] as never, categories: () => [] } });
    s.saveSettings({ paths: { engine: eng } });
    return Object.assign(s, { notes });
  }
  const finish = async (args: string[], o: { onLine?: (l: string) => void }) => { fs.writeFileSync(path.join(args[1], "reel.mp4"), "0123456789"); fs.writeFileSync(path.join(args[1], "cover.jpg"), "c"); o.onLine?.('{"step":"render","progress":0.5}'); o.onLine?.('{"step":"done","result":{"seconds":45,"loudness":-14,"bytes":10,"cover":40,"notes":[]}}'); return ""; };
  const brief = () => newBrief(settings, T);
  const make = (s: ReelsService, title = "A") => { const r = s.create(title, brief()); s.make(r.id, T as never); return r.id; };
  const get = (s: ReelsService, id: string) => s.state().reels.find((r) => r.id === id)!;

  it("makes reels one at a time, in order, and keeps them after a restart", async () => {
    const order: string[] = []; let running = 0, most = 0;
    engine = async (a, o) => { most = Math.max(most, ++running); order.push(path.basename(a[1])); await new Promise((r) => setTimeout(r, 20)); running--; return finish(a, o); };
    const s = service(), a = make(s, "A"), b = make(s, "B"), c = make(s, "C");
    s.move(c, -1);
    await until(() => [a, b, c].every((x) => get(s, x).status === "ready"));
    expect(order).toEqual([a, c, b]);
    expect(most).toBe(1);
    expect(get(s, a).video).toMatchObject({ seconds: 45, brief: { templateId: "t1" } });
    s.flush();
    expect(service().state().reels).toHaveLength(3);
  });
  it("gives the engine the template's own online pieces", async () => {
    let lib: { imports: { shapes: { id: string }[] } } | null = null;
    engine = async (a, o) => { lib = JSON.parse(fs.readFileSync(path.join(a[1], "library.json"), "utf8")); return finish(a, o); };
    const s = service(), r = s.create("A", brief());
    s.make(r.id, T as never, { shapes: [{ id: "cloud" }] } as never);
    await until(() => get(s, r.id).status === "ready");
    expect(lib!.imports.shapes.map((x) => x.id)).toEqual(["cloud", "own"]);
  });
  it("starts every reel with the standard logos, until another is picked", () => {
    const s = service(), r = s.create("A", brief()), logos = () => get(s, r.id).brief.logos;
    expect(logos().map((l) => [l.side, l.name, l.standard])).toEqual([["left", "wolf.svg", true], ["right", "dragon.png", true]]);
    for (const l of logos()) expect(fs.existsSync(path.join(dir, "reels", r.id, l.file))).toBe(true);
    s.update(r.id, { brief: { ...get(s, r.id).brief, logos: [{ ...logos()[0], name: "mine.svg", standard: undefined }] } });
    expect(logos()).toHaveLength(1);
    s.resetLogo(r.id, "right"); s.resetLogo(r.id, "left");
    expect(logos().every((l) => l.standard)).toBe(true);
    const c = s.duplicate(r.id);
    expect(get(s, c.id).brief.logos).toHaveLength(2);
    for (const l of get(s, c.id).brief.logos) expect(fs.existsSync(path.join(dir, "reels", c.id, l.file))).toBe(true);
  });
  it("makes a reel from a photo, and keeps the paid design for the next time", async () => {
    let given: { template: unknown; photo: { art: { front: { file: string } } } } | null = null;
    engine = async (a, o) => { given = JSON.parse(fs.readFileSync(path.join(a[1], "brief.json"), "utf8")); return finish(a, o); };
    const s = service(), r = s.create("P", undefined);
    expect(() => s.addPhoto(r.id, { dataUrl: "data:text/html;base64,AAAA", name: "x", w: 1, h: 1 })).toThrow(/picture/);
    s.addPhoto(r.id, { dataUrl: PNG, name: "kit.png", w: 1000, h: 1200 });
    expect(() => s.make(r.id, null)).toThrow(/front/);
    const b = get(s, r.id).brief;
    s.update(r.id, { brief: { ...b, photo: { ...b.photo!, crops: PHOTO.crops } } });
    expect(() => s.make(r.id, null)).toThrow(/flat design/);
    s.saveArt(r.id, "front", PNG, { colours: [{ name: "Navy", hex: "#162648" }], style: "geometric" });
    expect(s.picture(r.id, get(s, r.id).brief.photo!.art.front!.file)).toBe(PNG);
    expect(() => s.picture(r.id, "../reels.json")).toThrow(/missing/);
    s.make(r.id, null);
    await until(() => get(s, r.id).status === "ready");
    expect(given!.template).toBeNull();
    expect(given!.photo.art.front.file).toMatch(/^art-/);
    expect(s.picture(s.duplicate(r.id).id, given!.photo.art.front.file)).toBe(PNG);
  });
  it("shows the engine's reason when a reel fails, and goes on with the next", async () => {
    let n = 0;
    engine = async (a, o) => { if (!n++) { o.onLine?.('{"error":"The gallery never opened."}'); throw new Error("exit 1"); } return finish(a, o); };
    const s = service(), a = make(s), b = make(s);
    await until(() => get(s, b).status === "ready");
    expect(get(s, a)).toMatchObject({ status: "failed", error: "The gallery never opened." });
  });
  it("cancels the one being made and pauses the rest", async () => {
    engine = (_a, o) => new Promise((_ok, no) => { const stop = () => no(new Error("stopped")); if (o.signal!.aborted) stop(); o.signal!.addEventListener("abort", stop); });
    const s = service(), a = make(s), b = make(s);
    await until(() => get(s, a).status === "making");
    s.saveSettings({ paused: true });
    expect(() => s.update(a, { brief: brief() })).toThrow(/being made/);
    expect(() => s.remove(a)).toThrow(/being made/);
    s.cancel(a);
    await until(() => get(s, a).status === "draft");
    expect(get(s, b).status).toBe("queued");
  });
  it("does nothing for someone who isn't the admin", async () => {
    let ran = false; engine = async () => { ran = true; return ""; };
    const s = service({ admin: () => false }), a = make(s);
    await new Promise((r) => setTimeout(r, 40));
    expect(ran).toBe(false);
    expect(s.serve(new Request(`app-reel://media/${a}/reel.mp4`)).status).toBe(404);
  });
  it("serves the video in ranges and nothing else from the folder", async () => {
    engine = finish;
    const s = service(), a = make(s);
    await until(() => get(s, a).status === "ready");
    const part = s.serve(new Request(`app-reel://media/${a}/reel.mp4`, { headers: { range: "bytes=2-4" } }));
    expect(part.status).toBe(206);
    expect(await part.text()).toBe("234");
    expect(s.serve(new Request(`app-reel://media/${a}/brief.json`)).status).toBe(404);
    expect(s.serve(new Request(`app-reel://media/${a}/..%2Freels.json`)).status).toBe(404);
  });

  describe("posting", () => {
    const tiktokOk = (u: string) => (u.includes("user/info") ? reply({ data: { user: { display_name: "shop" } }, error: { code: "ok" } }) : u.includes("oauth/token") ? reply({ access_token: "a", refresh_token: "r", expires_in: 86400, refresh_expires_in: 9e6 }) : u.includes("video/init") ? reply({ error: { code: "x", message: "Daily limit reached" } }, { status: 400 }) : reply({}));
    async function ready() {
      engine = finish;
      const s = service();
      net(tiktokOk);
      s.accounts.saveApp("tiktok", "k", "s");
      const wait = s.accounts.connect("tiktok");
      await until(() => opened.length > 0);
      http.get(`http://127.0.0.1:53682/callback?code=c&state=${new URL(opened[0]).searchParams.get("state")}`, (r) => r.resume());
      await wait;
      const id = make(s);
      await until(() => get(s, id).status === "ready");
      return { s, id };
    }
    const cap = { platform: "tiktok" as const, title: "", caption: "Look", hashtags: [] };
    it("keeps a later post until its time and never posts twice", async () => {
      const { s, id } = await ready(), at = new Date(Date.now() + 3600e3).toISOString();
      const [p] = await s.schedule(id, [cap], at);
      expect(p).toMatchObject({ status: "scheduled", targetName: "shop" });
      await expect(s.schedule(id, [cap], null)).rejects.toThrow(/already on TikTok/);
      await expect(s.schedule(id, [{ ...cap, platform: "youtube", title: "T" }], null)).rejects.toThrow(/YouTube isn't connected/);
      expect(() => s.remove(id)).toThrow(/post waiting/);
      expect(calls.some((c) => c.url.includes("video/init"))).toBe(false);
      await s.postAction(p.id, "cancel");
      expect(s.state().posts[0].status).toBe("cancelled");
    });
    it("shows why a post failed, and doesn't let a waiting reel hold up other posts", async () => {
      const { s, id } = await ready();
      s.saveSettings({ paused: true });
      const other = make(s, "Waiting"), later = new Date(Date.now() - 1000).toISOString();
      (s as unknown as { data: { posts: ReelPost[] } }).data.posts.push(post({ id: "w", reelId: other, platform: "tiktok", at: new Date(Date.now() - 9e6).toISOString() }));
      await s.schedule(id, [cap], later);
      await until(() => s.state().posts.some((p) => p.status === "failed"));
      expect(s.state().posts.find((p) => p.reelId === id)!.error).toContain("Daily limit reached");
      expect(s.state().posts.find((p) => p.id === "w")!.status).toBe("scheduled");
    });
    it("doesn't repeat an upload that was cut off by closing", async () => {
      const { s, id } = await ready();
      (s as unknown as { data: { posts: ReelPost[] } }).data.posts.push(post({ reelId: id, status: "publishing" }));
      s.saveSettings({}); s.flush();
      expect(service().state().posts[0]).toMatchObject({ status: "failed" });
    });
    it("posts by itself only when it is switched on", async () => {
      const { s } = await ready();
      expect(s.state().posts).toHaveLength(0);
      s.saveSettings({ posting: { autoPost: ["tiktok", "youtube"], gapHours: 0 } });
      make(s, "Auto");
      await until(() => s.state().posts.length === 1);
      expect(s.state().posts[0]).toMatchObject({ platform: "tiktok" });
      expect(s.state().posts[0].caption).toContain("SHUZEE GFX");
    });
  });
});
