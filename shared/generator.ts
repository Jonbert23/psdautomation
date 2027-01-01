import { imageLayer, vectorLayer, type Design, type DesignLayer, type PartDesign, type VectorLayer } from "./design";
import { normalizeGroups } from "./layerOps";
import { colourName } from "./vectorImport/styleName";

/**
 * The design generator (OpenAI, through the website's functions): request and result shapes shared by the main
 * process, the preload bridge, the dev mock and the Studio's Generate panel, plus the pure helpers they use.
 * The desktop never holds the OpenAI key: every call goes to the signed-in account's Base44 functions.
 */

export type GenMode = "describe" | "sketch" | "photo" | "style" | "copy" | "extract";
export type GenLook = "bold" | "classic" | "grunge" | "waves" | "camo" | "retro";
export type GenErrorCode =
  | "disabled"
  | "no_key"
  | "not_enough_credits"
  | "daily_limit"
  | "bad_request"
  | "rate_limited"
  | "generator_error"
  | "recraft_error"
  | "forbidden"
  | "signed_out"
  | "unauthorized"
  | "not_configured"
  | "payment_error"
  | "network"
  | "download_failed";

export interface GenFail {
  ok: false;
  code: GenErrorCode | string;
  message: string;
}

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  priceCentavos: number;
}

export interface GenCosts {
  describe: number;
  sketch: number;
  photo: number;
  style: number;
  copy: number;
  /** Lays a garment photo's design flat and traces it (1K). */
  extract: number;
  /** The same at 2K. */
  extractHd: number;
}

export interface GenAccount {
  ok: true;
  enabled: boolean;
  balance: number;
  /** null = no limit (admin accounts). */
  dailyLimit: number | null;
  usedToday: number;
  costs: GenCosts;
  packs: CreditPack[];
  /** The site admin: generates even when the generator is off, with no credit or daily limit. */
  admin?: boolean;
}

export interface GenRequest {
  mode: GenMode;
  prompt: string;
  garment: string;
  colors?: string[];
  look?: GenLook;
  n: number;
  imageDataUrl?: string;
  strength?: number;
  styleId?: string;
  /** Extract: make the flat artwork at 2K instead of 1K. */
  hd?: boolean;
  /** Extract: keep the photo's names, numbers and logos (off: they are removed). */
  keepLettering?: boolean;
  /** Extract: the crop of the photo, traced as it is (no AI redraw). Older builds sent one, named EXTRACT_PART. */
  parts?: GenPartImage[];
  /**
   * Extract with the AI redraw (the app's "From a photo"): OpenAI redraws the crop flat with the owner's universal
   * prompt, removing text, logos, folds and shadows itself; the app reduces it to colour families and fits clean shapes.
   */
  ai?: boolean;
  /** AI extract: the crop's height ÷ width, so the redraw comes back in the same proportions. */
  aspect?: number;
  /** Shop style: the shop's own designs (pictures), sent as references with every shop-style design. */
  styleImages?: string[];
}

/** The name the one crop of "From a photo" is sent under (the server takes up to MAX_PARTS named crops). */
export const EXTRACT_PART = "Design";

/** One crop of the photo, sent under a name the result comes back with. */
export interface GenPartImage {
  part: string;
  imageDataUrl: string;
}

export interface GenItem {
  id: string;
  format: "svg" | "webp";
  /** The SVG source (vector results). */
  svg?: string;
  /** The picture as a data URL (sketch results). */
  dataUrl?: string;
  /** Where it was saved on this computer. */
  path: string;
  /** Extract: the flat artwork as a picture (PNG), saved next to the SVG when it could be downloaded. */
  rasterPath?: string;
  /** Extract by part: the part name it was sent under. */
  part?: string;
  /** Older servers: the photo with its text and logos erased, as a data URL. */
  rasterDataUrl?: string;
}

/** What GPT-6.2 Sol saw in the photo ("From a photo"): the layer colours, the style, and what was removed. */
export interface GenAnalysis {
  colours: { name: string; hex: string }[];
  style: "geometric" | "organic" | "mixed";
  remove: string[];
  notes: string;
}

/** The server's analysis, checked again here (it is shown in the app and steers the shape fitting). */
export function cleanAnalysis(raw: unknown): GenAnalysis | undefined {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!r) return undefined;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
  const colours = (Array.isArray(r.colours) ? r.colours : [])
    .map((c) => (c && typeof c === "object" ? (c as Record<string, unknown>) : {}))
    .filter((c) => typeof c.hex === "string" && /^#[0-9a-f]{6}$/i.test(c.hex))
    .slice(0, 10)
    .map((c) => ({ name: text(c.name, 24) || String(c.hex), hex: String(c.hex).toLowerCase() }));
  if (!colours.length) return undefined;
  const style = r.style === "geometric" || r.style === "organic" ? r.style : "mixed";
  const remove = (Array.isArray(r.remove) ? r.remove : []).map((x) => text(x, 80)).filter(Boolean).slice(0, 12);
  return { colours, style, remove, notes: text(r.notes, 400) };
}

export interface GenResult {
  ok: true;
  items: GenItem[];
  /** "From a photo": what Sol saw in the photo, when the server could study it. */
  analysis?: GenAnalysis;
  creditsCharged: number;
  balance: number;
  usedToday: number;
  dailyLimit: number | null;
  /** Set when some results could not be downloaded (the rest are in `items`). */
  warning?: string;
}

/**
 * One generation kept with a design, so every design made for it can be seen and used again later. Saved on this
 * computer (<userData>/generated/history/<design id>.json); the SVG or picture stays in its own file.
 */
export interface GenHistoryEntry {
  id: string;
  /** When it was made (ms since 1970). */
  at: number;
  mode: GenMode;
  format: "svg" | "webp";
  /** Where the design is saved on this computer. */
  path: string;
  /** From a photo: the flat redraw it was traced from. */
  rasterPath?: string;
  /** From a photo: the traced design (applies to the parts chosen, like a template). */
  traced?: boolean;
  /** From a photo: the layer colours. */
  palette?: { name: string; hex: string }[];
  /** Describe / shop style: what was asked. */
  prompt?: string;
  /** Filled when read back: the SVG source or the picture as a data URL. */
  svg?: string;
  dataUrl?: string;
}

/** Most generations kept per design (the oldest go first). */
export const MAX_HISTORY = 60;

export type GenAccountResponse = GenAccount | GenFail;
export type GenResponse = GenResult | GenFail;
export type GenBuyResponse = { ok: true } | GenFail;
export type GenStyleResponse = { ok: true; styleId: string } | GenFail;

export const GEN_LOOKS: { id: GenLook; label: string }[] = [
  { id: "bold", label: "Bold & sharp" },
  { id: "classic", label: "Clean & classic" },
  { id: "grunge", label: "Grunge" },
  { id: "waves", label: "Waves & flow" },
  { id: "camo", label: "Camo" },
  { id: "retro", label: "Retro" },
];

export const GEN_COUNTS = [1, 2, 4, 6] as const;
export const DEFAULT_COSTS: GenCosts = { describe: 1, sketch: 0.25, photo: 1, style: 1, copy: 0.5, extract: 1.5, extractHd: 4 };
export const MAX_COLORS = 10;
export const MAX_STYLE_IMAGES = 10;
/** A reference photo the user may pick (it is made smaller before it is sent). */
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
/** The longest side a reference photo is sent at. */
export const PHOTO_SIDE = 2048;
/** The longest data URL a photo may be sent as (Base44 limits a request's size). */
export const MAX_PHOTO_DATA_URL = 3 * 1024 * 1024;
/** Image models do poorly on pictures under 256 px on a side; small photos and crops are enlarged to at least this. */
export const MIN_PHOTO_SIDE = 512;

/**
 * Canvas size for sending a photo (or crop) of sw × sh: longest side at most maxSide, shortest side at least
 * MIN_PHOTO_SIDE (enlarged when smaller). A very thin crop that can't meet both is drawn centred on white padding.
 */
export function photoCanvasSize(sw: number, sh: number, maxSide = PHOTO_SIDE) {
  const minSide = Math.min(MIN_PHOTO_SIDE, maxSide);
  let k = Math.min(1, maxSide / Math.max(sw, sh));
  if (Math.min(sw, sh) * k < minSide) k = Math.min(minSide / Math.min(sw, sh), maxSide / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * k));
  const dh = Math.max(1, Math.round(sh * k));
  const width = Math.max(dw, minSide);
  const height = Math.max(dh, minSide);
  return { width, height, dx: Math.round((width - dw) / 2), dy: Math.round((height - dh) / 2), dw, dh };
}
/** Extract by part: at most this many parts in one run. */
export const MAX_PARTS = 6;
/** One part's crop as a data URL (the server takes 11.2 M characters in all). */
export const MAX_PART_DATA_URL = 2_500_000;
/** All parts' data URLs together. */
export const MAX_PARTS_DATA_URL = 10_000_000;
/** AI extract: the crop and its mask together (the server takes 11.2 M characters; kept well under). */
export const MAX_AI_DATA_URL = 8_000_000;
const PART_NAME = /^[A-Za-z0-9 .,'()&-]{1,40}$/;

/** One template preview sent to make a shop style. */
export const MAX_STYLE_IMAGE_DATA_URL = 3 * 1024 * 1024;
export const MAX_PROMPT = 1000;

const HEX = /^#[0-9a-f]{6}$/i;
const MODES: readonly GenMode[] = ["describe", "sketch", "photo", "style", "copy", "extract"];
const LOOKS = new Set<string>(GEN_LOOKS.map((l) => l.id));
const PHOTO_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

/** Which price a request uses: extract at 2K has its own. */
export function costKey(mode: GenMode, hd = false): keyof GenCosts {
  return mode === "extract" && hd ? "extractHd" : mode;
}

/** What `n` designs cost in credits in a mode (the admin sets these on the website); `hd` picks extract's 2K price. */
export function costFor(mode: GenMode, costs: GenCosts | undefined, n: number, hd = false): number {
  const k = costKey(mode, hd);
  const each = Number((costs ?? DEFAULT_COSTS)[k]);
  const total = (Number.isFinite(each) && each >= 0 ? each : DEFAULT_COSTS[k]) * n;
  return Math.round(total * 100) / 100;
}

/** What a whole request costs. */
export function costForRequest(req: Pick<GenRequest, "mode" | "n" | "hd">, costs: GenCosts | undefined): number {
  return costFor(req.mode, costs, req.n, req.mode === "extract" && req.hd === true);
}

/** 0.25 → "0.25", 4 → "4", 1234 → "1,234". */
export function formatCredits(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** ₱ price from centavos: 49900 → "₱499", 12345 → "₱123.45". */
export function formatPeso(centavos: number): string {
  const v = centavos / 100;
  return `₱${v.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Why the Generate button can't be pressed right now, or null when it can. */
export function blockedReason(
  account: GenAccount | null,
  need: { mode: GenMode; n: number; hd?: boolean },
): { code: GenErrorCode; message: string } | null {
  if (!account || account.admin) return null;
  if (!account.enabled) return { code: "disabled", message: "The design generator is switched off right now. Try again later." };
  if (account.dailyLimit !== null && account.usedToday + need.n > account.dailyLimit) {
    const left = Math.max(0, account.dailyLimit - account.usedToday);
    return {
      code: "daily_limit",
      message: left
        ? `You can make ${left} more design${left === 1 ? "" : "s"} today. Pick fewer options, or wait until midnight.`
        : `You've made today's ${account.dailyLimit} designs. The limit resets at midnight.`,
    };
  }
  const cost = costForRequest(need, account.costs);
  if (account.balance < cost) {
    return { code: "not_enough_credits", message: `This needs ${formatCredits(cost)} credits and you have ${formatCredits(account.balance)}. Buy credits to keep going.` };
  }
  return null;
}

/** Plain words for a failed call, by its code (the server's own message when it gave one). */
export function errorMessage(code: string, message?: string): string {
  switch (code) {
    case "not_enough_credits":
      return message || "You don't have enough credits for this. Buy credits to keep going.";
    case "daily_limit":
      return message || "You've reached today's limit. It resets at midnight.";
    case "disabled":
    case "no_key":
      return "The design generator is switched off right now. Try again later.";
    case "rate_limited":
      return "The generator is busy. Try again in a minute.";
    case "signed_out":
    case "unauthorized":
      return "Sign in to use the design generator.";
    case "not_configured":
      return message || "Payments aren't set up yet. Ask the site admin.";
    case "payment_error":
      return message || "The payment page couldn't be opened. Try again in a minute.";
    case "network":
      return message || "Couldn't reach the server. Check your internet connection and try again.";
    case "download_failed":
      return message || "The designs were made but couldn't be downloaded. Try again.";
    case "forbidden":
      return message || "This account can't use the design generator.";
    case "generator_error":
    case "recraft_error":
      return message ? `The generator couldn't make these designs: ${message}` : "The generator couldn't make these designs. Try again, or change the description.";
    default:
      return message || "Something went wrong. Try again.";
  }
}

/** Checks and trims a generate request before it leaves this computer; throws with a plain message when it's wrong. */
export function cleanRequest(raw: unknown): GenRequest {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const mode = String(r.mode) as GenMode;
  if (!MODES.includes(mode)) throw new Error("Pick how to generate: describe, from a photo, exact copy, extract or shop style.");
  const prompt = typeof r.prompt === "string" ? r.prompt.trim().slice(0, MAX_PROMPT) : "";
  if ((mode === "describe" || mode === "sketch" || mode === "style") && prompt.length < 3) throw new Error("Describe the design first.");
  const garment = typeof r.garment === "string" ? r.garment.trim().slice(0, 120) : "";
  const n = Math.round(Number(r.n));
  if (!Number.isFinite(n) || n < 1 || n > 6) throw new Error("Pick 1 to 6 options.");
  const out: GenRequest = { mode, prompt, garment: garment || "jersey", n };
  if (Array.isArray(r.colors)) {
    const colors = [...new Set(r.colors.filter((c): c is string => typeof c === "string" && HEX.test(c)).map((c) => c.toLowerCase()))].slice(0, MAX_COLORS);
    if (colors.length) out.colors = colors;
  }
  if (typeof r.look === "string" && LOOKS.has(r.look)) out.look = r.look as GenLook;
  if (mode === "copy" || mode === "extract") out.n = 1;
  // Extract and exact copy keep the photo's own colours.
  if (mode === "extract") delete out.colors;
  if (mode === "extract" && r.ai === true) {
    // The crop, redrawn flat by AI: no prompt, strength or switches.
    out.prompt = "";
    const img = typeof r.imageDataUrl === "string" ? r.imageDataUrl : "";
    if (!img) throw new Error("Crop the design first.");
    if (!PHOTO_URL.test(img)) throw new Error("Use a PNG, JPG or WEBP photo.");
    if (img.length > MAX_PART_DATA_URL) throw new Error("The crop is too big to send. Make the box smaller.");
    const aspect = Number(r.aspect);
    return { ...out, ai: true, imageDataUrl: img, ...(Number.isFinite(aspect) && aspect > 0 ? { aspect: Math.min(3, Math.max(1 / 3, aspect)) } : {}) };
  }
  if (mode === "extract") {
    // Each garment part's crop is traced as it is: no prompt, no strength, quality or lettering switches.
    out.prompt = "";
    out.parts = cleanParts(r.parts, r.imageDataUrl);
    return out;
  }
  if (mode === "photo" || mode === "copy") {
    const img = typeof r.imageDataUrl === "string" ? r.imageDataUrl : "";
    if (!img) throw new Error("Add a reference photo first.");
    if (img.length > MAX_PHOTO_DATA_URL) throw new Error("That photo is too big to send. Use a smaller one.");
    if (!PHOTO_URL.test(img)) throw new Error("Use a PNG, JPG or WEBP photo.");
    out.imageDataUrl = img;
    if (mode === "photo") {
      const s = Number(r.strength);
      out.strength = Number.isFinite(s) ? Math.min(1, Math.max(0, s)) : 0.35;
    }
  }
  if (mode === "style") {
    const id = typeof r.styleId === "string" ? r.styleId.trim() : "";
    if (!/^[a-z0-9_-]{4,120}$/i.test(id)) throw new Error("Pick a shop style first.");
    out.styleId = id;
    const pics = Array.isArray(r.styleImages) ? r.styleImages.filter((x): x is string => typeof x === "string" && PHOTO_URL.test(x)) : [];
    if (!pics.length) throw new Error("This shop style's designs couldn't be found. Make the style again from your designs.");
    if (pics.length > MAX_STYLE_IMAGES || pics.some((x) => x.length > MAX_STYLE_IMAGE_DATA_URL)) throw new Error("The shop style's pictures are too big to send. Make the style from fewer designs.");
    out.styleImages = pics;
  }
  return out;
}

/**
 * Extract's parts: 1 to 6, unique names the server accepts, PNG/JPEG/WEBP data URLs within the size limits. An older
 * caller's single `imageDataUrl` becomes one "Front" part.
 */
function cleanParts(raw: unknown, single: unknown): GenPartImage[] {
  const list: unknown[] = Array.isArray(raw) ? raw : typeof single === "string" && single ? [{ part: "Front", imageDataUrl: single }] : [];
  if (!list.length) throw new Error("Crop at least one part of the photo first.");
  if (list.length > MAX_PARTS) throw new Error(`Crop at most ${MAX_PARTS} parts.`);
  const seen = new Set<string>();
  let total = 0;
  return list.map((x) => {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const part = typeof o.part === "string" ? o.part.trim() : "";
    if (!PART_NAME.test(part)) throw new Error("A part name can't be sent. Rename the part in the layout.");
    if (seen.has(part.toLowerCase())) throw new Error(`Two parts are both called "${part}".`);
    seen.add(part.toLowerCase());
    const img = typeof o.imageDataUrl === "string" ? o.imageDataUrl : "";
    if (!img) throw new Error(`Crop the ${part} first.`);
    if (img.length > MAX_PART_DATA_URL) throw new Error(`The ${part} crop is too big to send. Make the box smaller.`);
    if (!PHOTO_URL.test(img)) throw new Error("Use a PNG, JPG or WEBP photo.");
    total += img.length;
    if (total > MAX_PARTS_DATA_URL) throw new Error("The crops are too big to send together. Crop fewer parts.");
    return { part, imageDataUrl: img };
  });
}

/** The "From a photo" request: the crop (and its proportions); the server has it redrawn flat by AI. */
export function photoRequest(o: { garment: string; imageDataUrl: string; width?: number; height?: number }): GenRequest {
  const aspect = o.width && o.height ? o.height / o.width : undefined;
  return { mode: "extract", ai: true, prompt: "", garment: o.garment, n: 1, imageDataUrl: o.imageDataUrl, ...(aspect ? { aspect } : {}) };
}

/** The most used solid colours of a design, for "From my design" (at most `max`). */
export function paletteOf(colors: string[], max = 4): string[] {
  return [...new Set(colors.filter((c) => HEX.test(c)).map((c) => c.toLowerCase()))].slice(0, max);
}

/* ───────── applying a result to a part ───────── */

/**
 * Where a whole-panel design goes in a part's layers (bottom to top): under the first lettering layer (team name,
 * number, player name), so the text stays readable on top. Never inside a group or between a clipped layer and the
 * layer it is clipped to. With no lettering, on top.
 */
export function generatedIndex(part: PartDesign): number {
  const layers = part.layers;
  let i = layers.findIndex((l) => l.kind === "text");
  if (i < 0) return layers.length;
  // Step down past the start of the lettering's group, and past layers clipped onto the one below.
  for (;;) {
    const here = layers[i];
    const below = layers[i - 1];
    if (i > 0 && here?.groupId && below?.groupId === here.groupId) {
      i -= 1;
      continue;
    }
    if (i > 0 && here?.clip) {
      i -= 1;
      continue;
    }
    break;
  }
  return i;
}

/** The part with the generated layer (or layers, bottom first) placed under its lettering. */
export function placeOnPart(part: PartDesign, layer: DesignLayer | DesignLayer[]): PartDesign {
  const at = generatedIndex(part);
  const added = (Array.isArray(layer) ? layer : [layer]).map((l) => ({ ...l, groupId: undefined, clip: undefined }) as DesignLayer);
  const layers = [...part.layers.slice(0, at), ...added, ...part.layers.slice(at)];
  return normalizeGroups({ ...part, layers });
}

/**
 * The design with a generated result on each chosen part, as one new design (one undo step). `make` builds the
 * layer for a part, so every part gets its own layer id.
 */
export function applyGenerated(design: Design, partIds: string[], make: (partId: string) => DesignLayer | DesignLayer[]): Design {
  const parts = { ...design.parts };
  for (const id of partIds) {
    const part = parts[id] ?? { background: null, layers: [] };
    parts[id] = placeOnPart(part, make(id));
  }
  return { ...design, parts };
}

/** A whole-panel layer box: the art covers the part edge to edge and stops at its edge. */
export const WHOLE_PANEL = { x: 0, y: 0, w: 1, h: 1, rotation: 0, opacity: 1, sizing: "stretch" as const };

/** A result ready to go on the garment: vector art read from the SVG, or a picture (sketches). */
export type GenArt =
  | { kind: "vector"; art: { vw: number; vh: number; groups: VectorLayer["groups"] }; source?: string }
  | { kind: "image"; src: string };

/** A result being tried on the garment. */
export interface GenTryOn {
  /** The result's id. */
  key: string;
  /** "option 2" */
  label: string;
  art: GenArt;
  /**
   * From a photo: the design goes on the garment like a template, on every part (tried on) or the parts chosen in
   * the "which parts?" dialog (applied), as colour layers.
   */
  everyPart?: boolean;
}

/** Most colour layers one traced part becomes; nearer colours share a layer (each piece keeps its exact colour). */
export const MAX_COLOUR_LAYERS = 12;
/** Colours closer than this (Lab distance) go in one layer. */
const LAYER_COLOUR_DISTANCE = 12;
/** In a clean trace (few pieces, one per colour) only this near counts as the same: a tone-on-tone pattern keeps its own layer. */
const CLEAN_COLOUR_DISTANCE = 3;

function hexLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/**
 * Traced art split into colour layers, like a template's layer list: pieces of near colours share a layer, the
 * layers are ordered as the pieces were drawn (each layer sits where its first piece was), and the most used
 * colour names each layer ("Teal", "White 2"). Nothing changes on screen: every piece keeps its own colour and shape.
 */
export function splitByColour(art: { vw: number; vh: number; groups: VectorLayer["groups"] }, max = MAX_COLOUR_LAYERS, near = LAYER_COLOUR_DISTANCE): { name: string; art: { vw: number; vh: number; groups: VectorLayer["groups"] } }[] {
  const key = (c: string) => (/^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7).toLowerCase() : "#000000");
  const count = new Map<string, number>();
  for (const g of art.groups) count.set(key(g.color), (count.get(key(g.color)) ?? 0) + 1);
  type Cl = { lab: [number, number, number]; n: number; colours: string[] };
  let clusters: Cl[] = [...count].map(([c, n]) => ({ lab: hexLab(c), n, colours: [c] }));
  const d2 = (a: Cl, b: Cl) => (a.lab[0] - b.lab[0]) ** 2 + (a.lab[1] - b.lab[1]) ** 2 + (a.lab[2] - b.lab[2]) ** 2;
  for (;;) {
    let bi = -1;
    let bj = -1;
    let bd = Infinity;
    for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) if (d2(clusters[i], clusters[j]) < bd) [bd, bi, bj] = [d2(clusters[i], clusters[j]), i, j];
    if (bi < 0 || (bd >= near ** 2 && clusters.length <= max)) break;
    const [a, b] = [clusters[bi], clusters[bj]];
    const t = a.n + b.n;
    clusters[bi] = { lab: [0, 1, 2].map((k) => (a.lab[k] * a.n + b.lab[k] * b.n) / t) as [number, number, number], n: t, colours: [...a.colours, ...b.colours] };
    clusters = clusters.filter((_, k) => k !== bj);
  }
  const of = new Map<string, number>();
  clusters.forEach((c, i) => c.colours.forEach((col) => of.set(col, i)));
  const groups: VectorLayer["groups"][] = clusters.map(() => []);
  const first: number[] = clusters.map(() => Infinity);
  art.groups.forEach((g, i) => {
    const c = of.get(key(g.color))!;
    groups[c].push(g);
    first[c] = Math.min(first[c], i);
  });
  const used: string[] = [];
  return clusters
    .map((c, i) => ({ c, i }))
    .sort((a, b) => first[a.i] - first[b.i])
    .map(({ c, i }) => {
      const main = c.colours.reduce((x, y) => ((count.get(y) ?? 0) > (count.get(x) ?? 0) ? y : x));
      const base = colourName(main);
      let name = base;
      for (let k = 2; used.includes(name); k++) name = `${base} ${k}`;
      used.push(name);
      return { name, art: { vw: art.vw, vh: art.vh, groups: groups[i] } };
    });
}

/**
 * The layers a result becomes on one part, like a template's artwork: vector art split into colour layers (each
 * covering the whole part, cut at its edge), or the picture as one layer.
 */
export function generatedLayers(art: GenArt, name: string, mirrored = false): DesignLayer[] {
  if (art.kind !== "vector") return [generatedLayer(art, name, mirrored)];
  const { source } = art;
  const clean = art.art.groups.length <= MAX_COLOUR_LAYERS;
  return splitByColour(art.art, MAX_COLOUR_LAYERS, clean ? CLEAN_COLOUR_DISTANCE : LAYER_COLOUR_DISTANCE).map((piece) =>
    vectorLayer(piece.art, { ...WHOLE_PANEL, name: piece.name, fit: "cover", cropped: true, ...(mirrored ? { flipX: true } : {}), ...(source ? { source } : {}) }),
  );
}

/** A result on each chosen part as colour layers under the lettering; the other parts keep their design (one undo step). */
export function applyToParts(design: Design, partIds: string[], art: GenArt, name: string, mirrored: ReadonlySet<string> = new Set()): Design {
  return applyGenerated(design, partIds, (id) => generatedLayers(art, name, mirrored.has(id)));
}

/**
 * The parts a generated design goes on mirrored, as design templates do: the back (seen from behind) and the left
 * side (a left sleeve or left panel), so the design reads the same way round the garment.
 */
export function mirroredParts(profile: { parts: { id: string; name: string }[] }, back?: string): Set<string> {
  return new Set([...(back ? [back] : []), ...profile.parts.filter((p) => /\bleft\b/i.test(p.name)).map((p) => p.id)]);
}

/**
 * Of those, the ones to mirror for the parts actually chosen. Mirroring only makes a design run on around the garment,
 * so it needs its other half: a design on one part alone, or on the back without the front, stays as it was drawn
 * (a back design's words would read backwards).
 */
export function mirroredFor(ids: string[], mirrored: ReadonlySet<string>, sides: { front?: string; back?: string }): Set<string> {
  if (ids.length < 2) return new Set();
  return new Set(ids.filter((id) => mirrored.has(id) && (id !== sides.back || (!!sides.front && ids.includes(sides.front)))));
}

/**
 * Imported SVG art (the SVG/EPS reader's groups) as a vector layer's drawing: each colour keeps its original for
 * "back to the original colours", and its share of the pieces orders the colour swatches.
 */
export function vectorArtOf(art: { vw: number; vh: number; groups: { color: string; d: string; opacity?: number; evenOdd?: boolean; stroke?: number; clips?: string[]; at?: [number, number][] }[] }): {
  vw: number;
  vh: number;
  groups: VectorLayer["groups"];
} {
  const count = new Map<string, number>();
  for (const g of art.groups) count.set(g.color.toLowerCase(), (count.get(g.color.toLowerCase()) ?? 0) + 1);
  const total = Math.max(1, art.groups.length);
  return { vw: art.vw, vh: art.vh, groups: art.groups.map((g) => ({ ...g, original: g.color, share: (count.get(g.color.toLowerCase()) ?? 0) / total })) };
}

/** The layer a result becomes: the whole part, edge to edge, cut at the part's edge. */
export function generatedLayer(art: GenArt, name: string, mirrored = false): DesignLayer {
  const flip = mirrored ? { flipX: true } : {};
  if (art.kind === "image") return imageLayer(art.src, { ...WHOLE_PANEL, name, fit: "cover", ...flip });
  return vectorLayer(art.art, { ...WHOLE_PANEL, name, fit: "cover", cropped: true, ...flip, ...(art.source ? { source: art.source } : {}) });
}

/* ───────── shop styles kept on this computer ───────── */

export interface SavedStyle {
  id: string;
  name: string;
  createdAt: string;
  /** Template ids it was learned from. */
  from: string[];
}
