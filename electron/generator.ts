import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  cleanAnalysis,
  cleanRequest,
  errorMessage,
  MAX_STYLE_IMAGE_DATA_URL,
  MAX_HISTORY,
  MAX_STYLE_IMAGES,
  type CreditPack,
  type GenAccountResponse,
  type GenBuyResponse,
  type GenCosts,
  type GenFail,
  type GenHistoryEntry,
  type GenItem,
  type GenResponse,
  type GenStyleResponse,
  DEFAULT_COSTS,
} from "../shared/generator";

/**
 * The design generator in the main process. Every OpenAI call is made by the website's Base44 functions with the
 * key saved there; this computer only calls those functions as the signed-in account, then downloads the results
 * at once (older servers sent links that expire) and keeps them under <userData>/generated/<yyyy-mm-dd>/.
 */

export interface GeneratorDeps {
  /** A Base44 function call as the signed-in user (LicenseService.callFunction). */
  call(name: string, data: Record<string, unknown>, timeoutMs?: number): Promise<Record<string, unknown>>;
  fetch(url: string): Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;
  openExternal(url: string): Promise<void>;
  userData: string;
  /** Whether the signed-in account is the site admin (who may generate while the generator is off). */
  isAdmin?: () => Promise<boolean>;
  now?: () => Date;
  /** Told about every generation kept with a design (the Review page turns vector ones into review items). */
  onKept?: (entries: GenHistoryEntry[]) => void;
}

/**
 * Generation and shop styles can take a while: "From a photo" is Sol's study (up to 1 minute) then the redraw (up to
 * about 3), and Base44 functions run up to 5 minutes.
 */
export const LONG_CALL_MS = 290_000;
const ACCOUNT_CALL_MS = 20_000;
/** Largest result kept: generated SVGs are usually well under 2 MB. */
export const MAX_SVG_BYTES = 20 * 1024 * 1024;
export const MAX_RASTER_BYTES = 15 * 1024 * 1024;
const STYLE_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

const fail = (code: string, message?: string): GenFail => ({ ok: false, code, message: errorMessage(code, message) });

function failFromThrow(e: unknown): GenFail {
  const msg = e instanceof Error ? e.message : String(e);
  if (/sign in required|unauthori[sz]ed|\b401\b/i.test(msg)) return fail("signed_out");
  if (/rate limit|too many requests|\b429\b/i.test(msg)) return fail("rate_limited");
  if (/timed out/i.test(msg)) return fail("network", "The server took too long to answer. Try again.");
  return fail("network", msg && !/^\[object/.test(msg) ? `Couldn't reach the server: ${msg}` : undefined);
}

function failFromServer(data: Record<string, unknown>): GenFail {
  let code = typeof data.code === "string" && data.code ? data.code : "generator_error";
  if (code === "unauthorized") code = "signed_out";
  const message = typeof data.message === "string" ? data.message : undefined;
  return fail(code, message);
}

const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** yyyy-mm-dd in this computer's time zone. */
export function dayFolder(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** What the downloaded bytes really are (by their first bytes), or null when they are not a picture we can use. */
export function sniff(bytes: Uint8Array): "svg" | "webp" | "png" | "jpg" | null {
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  const head = new TextDecoder().decode(bytes.slice(0, 2048)).replace(/^\uFEFF/, "").trimStart();
  if ((head.startsWith("<?xml") || head.startsWith("<svg") || head.startsWith("<!--") || head.startsWith("<!DOCTYPE svg")) && /<svg[\s>]/i.test(head)) return "svg";
  return null;
}

const MIME = { webp: "image/webp", png: "image/png", jpg: "image/jpeg" } as const;

export class Generator {
  constructor(private readonly deps: GeneratorDeps) {}

  /* ---------- the generations kept with each design ---------- */

  private historyFile(designId: string): string | null {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(designId)) return null;
    return path.join(this.deps.userData, "generated", "history", `${designId}.json`);
  }

  /** A path the history may point at: only files under <userData>/generated. */
  private inGenerated(p: unknown): string | null {
    if (typeof p !== "string" || !p) return null;
    const root = path.resolve(this.deps.userData, "generated") + path.sep;
    const abs = path.resolve(p);
    return abs.startsWith(root) ? abs : null;
  }

  private readIndex(designId: string): GenHistoryEntry[] {
    const file = this.historyFile(designId);
    if (!file || !fs.existsSync(file)) return [];
    try {
      const v = JSON.parse(fs.readFileSync(file, "utf8"));
      return Array.isArray(v) ? v.filter((e) => e && typeof e.id === "string" && typeof e.path === "string") : [];
    } catch {
      return [];
    }
  }

  private writeIndex(designId: string, list: GenHistoryEntry[]): void {
    const file = this.historyFile(designId);
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(list.slice(0, MAX_HISTORY)));
  }

  /** Every generation kept with this design, newest first, with its SVG or picture (missing files are skipped). */
  history(designId: unknown): GenHistoryEntry[] {
    if (typeof designId !== "string") return [];
    const out: GenHistoryEntry[] = [];
    for (const e of this.readIndex(designId)) {
      const file = this.inGenerated(e.path);
      if (!file || !fs.existsSync(file)) continue;
      try {
        const bytes = fs.readFileSync(file);
        const kind = sniff(new Uint8Array(bytes));
        if (kind === "svg") out.push({ ...e, format: "svg", svg: bytes.toString("utf8") });
        else if (kind) out.push({ ...e, format: "webp", dataUrl: `data:${MIME[kind]};base64,${bytes.toString("base64")}` });
      } catch {
        // An unreadable file is left out.
      }
    }
    return out;
  }

  /**
   * Keeps new generations with a design. A traced design ("From a photo") is made on this computer, so its SVG is
   * sent here and saved next to the redraw it came from.
   */
  remember(designId: unknown, raw: unknown): GenHistoryEntry[] {
    if (typeof designId !== "string" || !this.historyFile(designId) || !Array.isArray(raw)) return [];
    const MODES = ["describe", "sketch", "photo", "style", "copy", "extract"];
    const added: GenHistoryEntry[] = [];
    for (const r of raw.slice(0, 6) as Record<string, unknown>[]) {
      if (!r || typeof r.id !== "string" || !/^[A-Za-z0-9_.-]{1,100}$/.test(r.id)) continue;
      let file = this.inGenerated(r.path);
      const svg = typeof r.svg === "string" && r.svg.length <= MAX_SVG_BYTES ? r.svg : null;
      if (r.traced === true && svg) {
        const folder = path.join(this.deps.userData, "generated", dayFolder(this.now()));
        fs.mkdirSync(folder, { recursive: true });
        file = path.join(folder, `${r.id}-traced.svg`);
        fs.writeFileSync(file, svg);
      }
      if (!file || !fs.existsSync(file)) continue;
      const palette = Array.isArray(r.palette)
        ? (r.palette as { name?: unknown; hex?: unknown }[])
            .filter((c) => c && typeof c.hex === "string" && /^#[0-9a-f]{6}$/i.test(c.hex))
            .slice(0, 12)
            .map((c) => ({ name: String(c.name ?? "").replace(/[<>]/g, "").slice(0, 24), hex: String(c.hex).toLowerCase() }))
        : undefined;
      const rasterPath = this.inGenerated(r.rasterPath) ?? undefined;
      added.push({
        id: r.id,
        at: typeof r.at === "number" && Number.isFinite(r.at) ? r.at : this.now().getTime(),
        mode: (MODES.includes(r.mode as string) ? r.mode : "describe") as GenHistoryEntry["mode"],
        format: r.format === "webp" ? "webp" : "svg",
        path: file,
        ...(rasterPath ? { rasterPath } : {}),
        ...(r.traced === true ? { traced: true } : {}),
        ...(palette?.length ? { palette } : {}),
        ...(typeof r.prompt === "string" && r.prompt.trim() ? { prompt: r.prompt.trim().slice(0, 300) } : {}),
      });
    }
    if (added.length) {
      const ids = new Set(added.map((e) => e.id));
      this.writeIndex(designId, [...added, ...this.readIndex(designId).filter((e) => !ids.has(e.id))]);
      try {
        this.deps.onKept?.(added);
      } catch {
        // Keeping the design must not fail because of the review queue.
      }
    }
    return added;
  }

  /** Takes a generation off this design's list (its file stays on the computer). */
  forget(designId: unknown, id: unknown): boolean {
    if (typeof designId !== "string" || typeof id !== "string") return false;
    const list = this.readIndex(designId);
    const next = list.filter((e) => e.id !== id);
    if (next.length === list.length) return false;
    this.writeIndex(designId, next);
    return true;
  }

  async account(): Promise<GenAccountResponse> {
    let data: Record<string, unknown>;
    try {
      data = await this.deps.call("getMyCredits", {}, ACCOUNT_CALL_MS);
    } catch (e) {
      return failFromThrow(e);
    }
    if (data?.ok !== true) return failFromServer(data ?? {});
    const costs = (data.costs && typeof data.costs === "object" ? data.costs : {}) as Partial<GenCosts>;
    const packs = Array.isArray(data.packs) ? data.packs : [];
    // The server says whether this account is the admin; the profile role is a fallback for an older server.
    const admin = data.admin === true || (this.deps.isAdmin ? await this.deps.isAdmin().catch(() => false) : false);
    return {
      ok: true,
      ...(admin ? { admin: true } : {}),
      enabled: data.enabled !== false,
      balance: num(data.balance),
      dailyLimit: typeof data.dailyLimit === "number" && Number.isFinite(data.dailyLimit) ? data.dailyLimit : null,
      usedToday: num(data.usedToday),
      costs: {
        describe: num(costs.describe, DEFAULT_COSTS.describe),
        sketch: num(costs.sketch, DEFAULT_COSTS.sketch),
        photo: num(costs.photo, DEFAULT_COSTS.photo),
        style: num(costs.style, DEFAULT_COSTS.style),
        copy: num(costs.copy, DEFAULT_COSTS.copy),
        extract: num(costs.extract, DEFAULT_COSTS.extract),
        extractHd: num(costs.extractHd, DEFAULT_COSTS.extractHd),
      },
      packs: packs
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p): CreditPack => ({ id: String(p.id ?? ""), name: String(p.name ?? "Credits"), credits: num(p.credits), priceCentavos: num(p.priceCentavos) }))
        .filter((p) => p.id && p.credits > 0 && p.priceCentavos > 0),
    };
  }

  async generate(raw: unknown): Promise<GenResponse> {
    let req;
    try {
      req = cleanRequest(raw);
    } catch (e) {
      return fail("bad_request", (e as Error).message);
    }
    let data: Record<string, unknown>;
    try {
      data = await this.deps.call("generateDesign", { ...req }, LONG_CALL_MS);
    } catch (e) {
      return failFromThrow(e);
    }
    if (data?.ok !== true) return failFromServer(data ?? {});
    const images = (Array.isArray(data.images) ? data.images : []).slice(0, 6) as { url?: unknown; format?: unknown; rasterUrl?: unknown; part?: unknown }[];
    const folder = path.join(this.deps.userData, "generated", dayFolder(this.now()));
    const items: GenItem[] = [];
    const problems: string[] = [];
    for (const [i, img] of images.entries()) {
      try {
        // The AI redraw comes back as a picture (webp), whatever format it says.
        const item = await this.download(String(img?.url ?? ""), img?.format === "webp" || req.ai ? "webp" : "svg", folder, i);
        // Extract by part: which garment part this trace belongs to (the name it was sent under).
        if (typeof img?.part === "string" && img.part) item.part = img.part.slice(0, 40);
        // Extract also sends the flat artwork as a picture: keep it next to the SVG. Optional, never fails the run.
        if (typeof img?.rasterUrl === "string" && img.rasterUrl) {
          const raster = await this.saveRaster(img.rasterUrl, folder, item.id).catch(() => null);
          if (raster) item.rasterPath = raster;
          // The AI redraw: the erased photo is the source of the print colours, read by the app as a picture.
          if (raster && req.ai) {
            const ext = path.extname(raster).slice(1) as keyof typeof MIME;
            if (MIME[ext]) item.rasterDataUrl = `data:${MIME[ext]};base64,${fs.readFileSync(raster).toString("base64")}`;
          }
        }
        items.push(item);
      } catch (e) {
        problems.push((e as Error).message);
      }
    }
    const meta = {
      creditsCharged: num(data.creditsCharged),
      balance: num(data.balance),
      usedToday: num(data.usedToday),
      dailyLimit: typeof data.dailyLimit === "number" ? data.dailyLimit : null,
    };
    if (!items.length) return fail("download_failed", problems[0] ? `The designs were made but couldn't be downloaded (${problems[0]}). Try again.` : undefined);
    const analysis = cleanAnalysis(data.analysis);
    return {
      ok: true,
      items,
      ...(analysis ? { analysis } : {}),
      ...meta,
      ...(problems.length ? { warning: `${problems.length} of ${images.length} designs couldn't be downloaded.` } : {}),
    };
  }

  /**
   * A result's bytes: the server sends OpenAI's pictures inline as base64 data URLs (nothing is hosted); older
   * servers sent https links. Anything else is refused. The caller still sniffs what the bytes are.
   */
  async fetchBytes(u: URL): Promise<Uint8Array> {
    if (u.protocol === "data:") {
      const m = /^data:image\/(png|jpeg|webp|svg\+xml);base64,([A-Za-z0-9+/]*={0,2})$/.exec(u.href);
      if (!m) throw new Error("not a picture");
      if (m[2].length > Math.ceil((MAX_SVG_BYTES > MAX_RASTER_BYTES ? MAX_SVG_BYTES : MAX_RASTER_BYTES) * 4 / 3) + 4) throw new Error("file too big");
      return new Uint8Array(Buffer.from(m[2], "base64"));
    }
    if (u.protocol !== "https:") throw new Error("not a secure link");
    const res = await this.deps.fetch(u.href);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }

  /** Downloads one result, checks it is what it says, and saves it. */
  async download(url: string, expected: "svg" | "webp", folder: string, index: number): Promise<GenItem> {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      throw new Error("bad link");
    }
    const bytes = await this.fetchBytes(u);
    if (!bytes.length) throw new Error("empty file");
    const kind = sniff(bytes);
    if (!kind) throw new Error("not a picture");
    if (expected === "svg" && kind !== "svg") throw new Error("not an SVG");
    if (kind === "svg" ? bytes.length > MAX_SVG_BYTES : bytes.length > MAX_RASTER_BYTES) throw new Error("file too big");
    const id = `gen_${this.now().getTime().toString(36)}_${index}_${randomBytes(3).toString("hex")}`;
    const ext = kind === "jpg" ? "jpg" : kind;
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, `${id}.${ext}`);
    fs.writeFileSync(file, bytes);
    if (kind === "svg") return { id, format: "svg", svg: new TextDecoder().decode(bytes), path: file };
    return { id, format: "webp", dataUrl: `data:${MIME[kind]};base64,${Buffer.from(bytes).toString("base64")}`, path: file };
  }

  /** Downloads a result's flat picture (PNG/JPG/WEBP) and saves it as <id>-flat.<ext>; returns its path. */
  async saveRaster(url: string, folder: string, id: string): Promise<string> {
    const bytes = await this.fetchBytes(new URL(url));
    const kind = sniff(bytes);
    if (!kind || kind === "svg") throw new Error("not a picture");
    if (bytes.length > MAX_RASTER_BYTES) throw new Error("file too big");
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, `${id}-flat.${kind}`);
    fs.writeFileSync(file, bytes);
    return file;
  }

  async buy(raw: unknown): Promise<GenBuyResponse> {
    const packId = String((raw as { packId?: unknown })?.packId ?? "").trim();
    if (!packId || packId.length > 120) return fail("bad_request", "Pick a credit pack.");
    let data: Record<string, unknown>;
    try {
      data = await this.deps.call("buyCredits", { packId, returnTo: "desktop" }, 30_000);
    } catch (e) {
      return failFromThrow(e);
    }
    if (data?.ok !== true) return failFromServer(data ?? {});
    const url = String(data.checkoutUrl ?? "");
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return fail("payment_error", "The payment page didn't open. Try again.");
    }
    if (u.protocol !== "https:") return fail("payment_error", "The payment page didn't open. Try again.");
    await this.deps.openExternal(u.href);
    return { ok: true };
  }

  async style(raw: unknown): Promise<GenStyleResponse> {
    const r = (raw && typeof raw === "object" ? raw : {}) as { images?: unknown; name?: unknown };
    const images = Array.isArray(r.images) ? r.images.filter((x): x is string => typeof x === "string") : [];
    if (!images.length) return fail("bad_request", "Pick at least one template.");
    if (images.length > MAX_STYLE_IMAGES) return fail("bad_request", `Pick at most ${MAX_STYLE_IMAGES} templates.`);
    if (images.some((x) => x.length > MAX_STYLE_IMAGE_DATA_URL || !STYLE_URL.test(x))) return fail("bad_request", "A template preview couldn't be made. Pick other templates.");
    const name = typeof r.name === "string" ? r.name.trim().slice(0, 60) : "";
    let data: Record<string, unknown>;
    try {
      data = await this.deps.call("createShopStyle", { images, ...(name ? { name } : {}) }, LONG_CALL_MS);
    } catch (e) {
      return failFromThrow(e);
    }
    if (data?.ok !== true) return failFromServer(data ?? {});
    const styleId = String(data.styleId ?? "");
    if (!styleId) return fail("generator_error", "The style wasn't saved. Try again.");
    return { ok: true, styleId };
  }

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date();
  }
}
