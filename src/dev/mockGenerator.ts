/**
 * DEV ONLY. The design generator for the browser mock: fake credits and packs, a 1.5 s wait and four sample
 * artworks, so the Generate panel can be worked on without spending OpenAI credit.
 * From a photo (extract with ai: true, as the app sends it) returns the crop with its masked areas blurred over, as
 * both the "redraw" (webp) and the erased photo, so the app's colour snap and Pen fit run on real pixels; an older
 * extract request returns one SVG per sent crop. Charges costs.extract once; the last request is kept on
 * window.__lastExtract for the screenshot checks.
 * URL switches: ?gen=admin | nocredits | limit | disabled | error | ratelimit | signedout | slow | partial
 * (partial: extract leaves the last crop out and, like the server, charges nothing).
 */
import type { DesktopApi } from "../vite-env";
import { cleanRequest, costForRequest, DEFAULT_COSTS, errorMessage, MAX_HISTORY, type GenAccount, type GenHistoryEntry, type GenItem, type GenRequest } from "@shared/generator";

/** The browser mock keeps each design's generations for the session (with their SVG or picture inline). */
const mockHistory = new Map<string, GenHistoryEntry[]>();

const sw = new URLSearchParams(window.location.search).get("gen");
const state = {
  balance: sw === "nocredits" ? 0.5 : 48,
  usedToday: sw === "limit" ? 20 : 3,
  dailyLimit: 20 as number | null,
};
const PACKS = [
  { id: "pack_starter", name: "Starter", credits: 20, priceCentavos: 19900 },
  { id: "pack_team", name: "Team", credits: 60, priceCentavos: 49900 },
  { id: "pack_club", name: "Club", credits: 150, priceCentavos: 109900 },
];
const wait = <T,>(v: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(v), ms));

/** A palette for the samples: the request's colours when given, else navy and gold. */
function palette(req: GenRequest): [string, string, string, string] {
  const c = req.colors?.length ? req.colors : ["#1e3a8a", "#f2b33d", "#ffffff", "#0f172a"];
  return [c[0], c[1 % c.length], c[2 % c.length] ?? "#ffffff", c[3 % c.length] ?? "#0f172a"];
}

/** Four simple original artworks, portrait 3:4 (300 × 400), no text or logos. */
function sample(i: number, [a, b, c, d]: string[]): string {
  const dots = Array.from({ length: 60 }, (_, k) => `<circle cx="${(k % 12) * 26 + 8}" cy="${330 + Math.floor(k / 12) * 14}" r="${(1 + Math.floor(k / 12) * 1.2).toFixed(1)}"/>`).join("");
  const art = [
    `<rect width="300" height="400" fill="${a}"/><path d="M-20 250 L320 40 L320 110 L-20 320 Z" fill="${b}"/><path d="M-20 335 L320 125 L320 133 L-20 343 Z" fill="${c}"/><path d="M-20 235 L320 25 L320 31 L-20 241 Z" fill="${c}"/><g fill="${d}" opacity=".55">${dots}</g>`,
    `<rect width="300" height="400" fill="${c}"/><path d="M-10 400 L150 250 L310 400 Z" fill="${a}"/><path d="M-10 330 L150 190 L310 330 L310 352 L150 214 L-10 352 Z" fill="${a}"/><path d="M-10 290 L150 150 L310 290 L310 300 L150 162 L-10 300 Z" fill="${b}"/><path d="M0 0 H300 V60 Q150 90 0 60 Z" fill="${a}"/><path d="M0 64 Q150 94 300 64 V70 Q150 100 0 70 Z" fill="${b}"/>`,
    `<rect width="300" height="400" fill="${d}"/><rect width="300" height="400" fill="${a}" opacity=".55"/><g fill="${b}"><path d="M-30 300 L150 210 L156 222 L-24 312 Z"/><path d="M-30 328 L120 252 L124 262 L-26 338 Z"/><path d="M-30 352 L90 292 L93 300 L-27 360 Z"/></g><g fill="${c}" opacity=".9"><path d="M330 120 L170 200 L166 192 L326 112 Z"/><path d="M330 92 L210 152 L207 146 L327 86 Z"/></g>`,
    `<rect width="300" height="400" fill="${a}"/><path d="M-10 230 C60 180 120 290 190 240 S300 200 310 220 V260 C260 250 240 300 180 290 S60 220 -10 280 Z" fill="${b}"/><path d="M-10 296 C60 240 130 320 190 300 S280 270 310 280 V290 C270 284 250 320 190 314 S60 260 -10 310 Z" fill="${c}"/><path d="M-10 330 C70 290 130 360 200 340 S290 320 310 330 V400 H-10 Z" fill="${d}" opacity=".6"/>`,
  ][i % 4];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">${art}</svg>`;
}

/** Extract mock: a simple multi-colour vector stand-in per crop (its colours become the colour layers); the name
 * shows in the card, the SVG reader skips text. */
function partSample(name: string, _img: string, i: number): string {
  const tints = [
    ["#1e3a8a", "#f2b33d"],
    ["#0f172a", "#c2410c"],
    ["#166534", "#facc15"],
    ["#7f1d1d", "#ffffff"],
    ["#4c1d95", "#93c5fd"],
    ["#065f46", "#fdba74"],
  ][i % 6];
  const label = name.replace(/[<&>"]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400"><rect width="300" height="400" fill="${tints[0]}"/><path d="M-20 260 L320 60 L320 140 L-20 340 Z" fill="${tints[1]}"/><g fill="#ffffff">${Array.from({ length: i + 1 }, (_, k) => `<rect x="${40 + k * 22}" y="40" width="12" height="56"/>`).join("")}</g><circle cx="220" cy="68" r="30" fill="${tints[1]}" stroke="#ffffff" stroke-width="6"/><text x="150" y="220" font-family="Inter, sans-serif" font-size="40" font-weight="700" fill="#ffffff" text-anchor="middle">${label.toUpperCase()}</text></svg>`;
}

/** A stand-in for the OpenAI flat redraw: the crop, lightly blurred so folds soften, as a webp picture. */
async function mockRedraw(imageDataUrl: string): Promise<string> {
  const img = new Image();
  img.src = imageDataUrl;
  await img.decode();
  const out = document.createElement("canvas");
  out.width = img.naturalWidth;
  out.height = img.naturalHeight;
  const ctx = out.getContext("2d")!;
  ctx.filter = `blur(${Math.max(1, Math.round(Math.max(out.width, out.height) / 400))}px)`;
  ctx.drawImage(img, 0, 0);
  return out.toDataURL("image/webp", 0.92);
}

function account(): GenAccount {
  return { ok: true, enabled: sw !== "disabled", balance: state.balance, dailyLimit: state.dailyLimit, usedToday: state.usedToday, costs: DEFAULT_COSTS, packs: PACKS, ...(sw === "admin" ? { admin: true } : {}) };
}

/** A small picture for "Quick sketch" results (a webp-like raster, drawn on a canvas). */
async function rasterOf(svg: string, type = "image/webp"): Promise<string> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = 600;
  c.height = 800;
  c.getContext("2d")!.drawImage(img, 0, 0, 600, 800);
  return c.toDataURL(type, 0.8);
}

let seq = 0;
export const mockGenerator: DesktopApi["generator"] = {
  account: async () => {
    if (sw === "signedout") return wait({ ok: false, code: "signed_out", message: errorMessage("signed_out") }, 200);
    return wait(account(), 250);
  },
  generate: async (raw) => {
    let req: GenRequest;
    try {
      req = cleanRequest(raw);
    } catch (e) {
      return { ok: false, code: "bad_request", message: (e as Error).message };
    }
    await wait(null, sw === "slow" ? 6000 : 1500);
    if (sw === "signedout") return { ok: false, code: "signed_out", message: errorMessage("signed_out") };
    if (sw === "disabled") return { ok: false, code: "disabled", message: errorMessage("disabled") };
    if (sw === "error") return { ok: false, code: "generator_error", message: errorMessage("generator_error", "the service answered 500") };
    if (sw === "ratelimit") return { ok: false, code: "rate_limited", message: errorMessage("rate_limited") };
    const admin = sw === "admin";
    const cost = admin ? 0 : costForRequest(req, DEFAULT_COSTS);
    if (!admin && state.dailyLimit !== null && state.usedToday + req.n > state.dailyLimit) return { ok: false, code: "daily_limit", message: errorMessage("daily_limit") };
    if (state.balance < cost) return { ok: false, code: "not_enough_credits", message: errorMessage("not_enough_credits") };
    if (req.mode === "extract" && req.ai && req.imageDataUrl) {
      (window as unknown as { __lastExtract?: GenRequest }).__lastExtract = req;
      const id = `gen_mock_${++seq}`;
      const webp = await mockRedraw(req.imageDataUrl);
      state.balance = Math.round((state.balance - cost) * 100) / 100;
      state.usedToday += 1;
      const items: GenItem[] = [{ id, format: "webp", dataUrl: webp, path: `/mock/generated/${id}.webp` }];
      // Stands in for Sol's study of the photo.
      const analysis = { colours: [{ name: "Navy", hex: "#061d46" }, { name: "Gold", hex: "#edb83b" }, { name: "Burgundy", hex: "#800d2c" }, { name: "White", hex: "#ffffff" }], style: "geometric" as const, remove: ["round badge, upper right chest", "team name, centre chest"], notes: "Mock analysis." };
      return { ok: true, items, analysis, creditsCharged: cost, balance: state.balance, usedToday: state.usedToday, dailyLimit: state.dailyLimit };
    }
    if (req.mode === "extract" && req.parts?.length) {
      (window as unknown as { __lastExtract?: GenRequest }).__lastExtract = req;
      const sent = sw === "partial" ? req.parts.slice(0, -1) : req.parts;
      const charge = sent.length < req.parts.length ? 0 : cost;
      const items: GenItem[] = sent.map((p, i) => {
        const id = `gen_mock_${++seq}`;
        return { id, format: "svg", svg: partSample(p.part, p.imageDataUrl, i), path: `/mock/generated/${id}.svg`, part: p.part };
      });
      state.balance = Math.round((state.balance - charge) * 100) / 100;
      if (charge) state.usedToday += 1;
      return { ok: true, items, creditsCharged: charge, balance: state.balance, usedToday: state.usedToday, dailyLimit: state.dailyLimit };
    }
    const colors = palette(req);
    const start = seq;
    const items: GenItem[] = [];
    for (let i = 0; i < req.n; i++) {
      const svg = sample(start + i, colors);
      const id = `gen_mock_${++seq}`;
      if (req.mode === "sketch") {
        const dataUrl = await rasterOf(svg);
        items.push({ id, format: "webp", dataUrl, path: dataUrl });
      } else if (req.mode === "extract") {
        items.push({ id, format: "svg", svg, path: `/mock/generated/${id}.svg`, rasterPath: await rasterOf(svg, "image/png") });
      } else items.push({ id, format: "svg", svg, path: `/mock/generated/${id}.svg` });
    }
    state.balance = Math.round((state.balance - cost) * 100) / 100;
    state.usedToday += req.n;
    return { ok: true, items, creditsCharged: cost, balance: state.balance, usedToday: state.usedToday, dailyLimit: state.dailyLimit };
  },
  buy: async ({ packId }) => {
    const pack = PACKS.find((p) => p.id === packId);
    if (!pack) return { ok: false, code: "bad_request", message: "Pick a credit pack." };
    // The real app opens PayMongo in the browser; here the credits arrive when the window gets focus again.
    const add = () => {
      state.balance += pack.credits;
      window.removeEventListener("focus", add);
    };
    window.addEventListener("focus", add);
    setTimeout(add, 4000);
    return wait({ ok: true as const }, 400);
  },
  style: async ({ images }) => {
    await wait(null, 1500);
    if (!images.length) return { ok: false, code: "bad_request", message: "Pick at least one template." };
    if (sw === "error") return { ok: false, code: "generator_error", message: errorMessage("generator_error") };
    return { ok: true, styleId: `style_mock_${Date.now().toString(36)}` };
  },
  history: async (designId) => mockHistory.get(designId) ?? [],
  remember: async (designId, entries) => {
    const ids = new Set(entries.map((e) => e.id));
    mockHistory.set(designId, [...entries, ...(mockHistory.get(designId) ?? []).filter((e) => !ids.has(e.id))].slice(0, MAX_HISTORY));
    return entries;
  },
  forget: async (designId, id) => {
    const list = mockHistory.get(designId) ?? [];
    mockHistory.set(designId, list.filter((e) => e.id !== id));
    return list.some((e) => e.id === id);
  },
};
