import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent } from "react";
import { AlertTriangle, Check, Crop, Image as ImageIcon, Loader2, Shirt, Trash2, Upload, X } from "lucide-react";
import {
  blockedReason,
  costFor,
  errorMessage,
  formatCredits,
  formatPeso,
  GEN_COUNTS,
  GEN_LOOKS,
  MAX_COLORS,
  MAX_PART_DATA_URL,
  MAX_PHOTO_BYTES,
  MAX_STYLE_IMAGES,
  type GenAccount,
  type GenArt,
  type GenHistoryEntry,
  type GenItem,
  type GenLook,
  type GenMode,
  type GenRequest,
  type GenTryOn,
  type SavedStyle,
  photoRequest,
  vectorArtOf,
} from "@shared/generator";
import { type MaskStroke } from "@shared/photoMask";
import { templatePart, type DesignTemplate } from "@shared/designTemplates";
import { isSmallCrop, type CropRect } from "@shared/crop";
import { CropPhotoDialog, type CropStep } from "./CropPhotoDialog";
import { cropThumb, preparePart } from "../extractPrep";
import { cleanRedraw } from "../photoPipelineClient";
import { api } from "../../lib/api";
import { readDesignInBackground } from "../vectorImportClient";
import { useTemplates } from "../templates";
import { TemplateThumb } from "./TemplateBrowser";
import { drawPart } from "./thumbRender";
import type { Editor } from "./types";

/**
 * The Generate panel: makes whole-panel designs for this garment with the design generator (OpenAI, through the
 * website), shows them under the prompt, tries them on the garment on hover, and applies one as a real layer.
 */

type Tab = "describe" | "photo" | "style";
type Quality = "vector" | "sketch";

interface Result {
  item: GenItem;
  /** Shown in the card (a data URL). */
  url: string;
  /** The SVG read into vector art (done in the background), or the picture. */
  art?: GenArt | "failed";
  /** From a photo: the traced design, applied to the parts chosen in the "which parts?" dialog. */
  traced?: boolean;
}

interface Run {
  results: Result[];
  requested: number;
  seconds: number;
  /** From a photo: the layer colours, named as Sol named them. */
  palette?: { name: string; hex: string }[];
  /** An earlier generation opened from the design's list (no timing to show). */
  earlier?: boolean;
}

/** A generation kept with the design (shown under "Earlier in this design"). */
interface Kept extends Result {
  at: number;
  palette?: { name: string; hex: string }[];
}
/** Each design's kept generations while the app is open (read from this computer the first time). */
const keptCache = new Map<string, Kept[]>();

async function keptOf(e: GenHistoryEntry): Promise<Kept> {
  const item: GenItem = { id: e.id, format: e.format, svg: e.svg, dataUrl: e.dataUrl, path: e.path, rasterPath: e.rasterPath };
  return { ...(await toResult(item)), ...(e.traced ? { traced: true } : {}), at: e.at, palette: e.palette };
}

/** A picture's own size in pixels. */
async function naturalSize(src: string): Promise<{ w: number; h: number }> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return { w: img.naturalWidth, h: img.naturalHeight };
}

/** The traced colours, each named after the nearest colour Sol named ("Unnamed colour" when none is close). */
function namedPalette(hexes: string[], named: { name: string; hex: string }[] = []): { name: string; hex: string }[] {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const used = new Set<string>();
  // Two tones of one named colour (a pattern printed on its ground): the second says so.
  const once = (name: string) => {
    const out = used.has(name) ? `${name} (tone)` : name;
    used.add(name);
    return out;
  };
  return hexes.map((hex) => {
    const a = rgb(hex);
    let best: { name: string; d: number } | null = null;
    for (const n of named) {
      const b = rgb(n.hex);
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (!best || d < best.d) best = { name: n.name, d };
    }
    return { name: once(best && best.d < 90 ? best.name : "Unnamed colour"), hex };
  });
}

/** What the panel remembers while the design is open (the panel folds away when the canvas is clicked). */
interface Memory {
  tab: Tab;
  prompt: string;
  stylePrompt: string;
  quality: Quality;
  look: GenLook | null;
  count: number;
  fromDesign: boolean;
  custom: string[];
  /** From a photo: the picture as picked (full size), and its size. */
  photo: Photo | null;
  /** From a photo: the one crop box (in the photo's pixels). */
  crop: CropRect | null;
  /** From a photo: the crop as it will be sent, made when the box is set. */
  prep: Prep | null;
  /** From a photo: the strokes painted over text and logos (in the photo's pixels), erased before the redraw. */
  strokes: MaskStroke[];
  styleId: string | null;
  run: Run | null;
}
interface Photo {
  name: string;
  /** The picture as picked (full size), as a data URL. */
  original: string;
  w: number;
  h: number;
}
interface Prep {
  /** The crop it was made for (stale when the box changes). */
  key: string;
  dataUrl: string;
  w: number;
  h: number;
  /** Where the crop sits in the picture sent (the mask is drawn the same way). */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** The crop's main colours, for the redraw's colour words. */
  colours: { hex: string; share: number }[];
}
const prepKey = (r: CropRect) => `${r.x},${r.y},${r.w},${r.h}`;
const memory = new Map<string, Memory>();
const STYLES_KEY = "shuzee-gen-styles";

function readStyles(): SavedStyle[] {
  try {
    const v = JSON.parse(localStorage.getItem(STYLES_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((s) => s && typeof s.id === "string" && typeof s.name === "string") : [];
  } catch {
    return [];
  }
}

const SAMPLE = { name: { key: "name", label: "Name" }, number: { key: "number", label: "Number" } };

/** A template's front without its lettering, as a small JPEG (well under the 3 MB a style image may be). */
async function templateImage(t: DesignTemplate): Promise<string> {
  const part = templatePart(t, "front", SAMPLE, 0.75);
  const canvas = await drawPart({ ...part, layers: part.layers.filter((l) => l.kind !== "text") }, 384, 512, 1, {});
  return canvas.toDataURL("image/jpeg", 0.9);
}

/** A picked file as a data URL (the app's content policy allows data: pictures, not blob: ones). */
function readFile(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("unreadable"));
    reader.readAsDataURL(file);
  });
}

/** A result drawn as a JPEG data URL (for "Similar", which starts from the picture). */
async function rasterise(url: string): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 1024;
  const ctx = c.getContext("2d")!;
  const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, (c.width - img.naturalWidth * k) / 2, (c.height - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  return c.toDataURL("image/jpeg", 0.9);
}

async function toResult(item: GenItem): Promise<Result> {
  if (item.format === "webp") return { item, url: item.dataUrl ?? "", art: { kind: "image", src: item.path || item.dataUrl || "" } };
  // A data URL: the app's content policy allows data: pictures (not blob:), and <img> never runs an SVG's scripts.
  return { item, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svg ?? "")}` };
}

/** Reads a result's SVG into vector art with the same reader as SVG/EPS imports. */
async function readArt(r: { item: GenItem; art?: GenArt | "failed" }): Promise<GenArt | "failed"> {
  if (r.art) return r.art;
  try {
    const ex = await readDesignInBackground(new File([r.item.svg ?? ""], `${r.item.id}.svg`, { type: "image/svg+xml" }));
    return { kind: "vector", art: vectorArtOf(ex.design), source: r.item.path };
  } catch {
    return "failed";
  }
}

export function GeneratePanel({ ed }: { ed: Editor }) {
  const { list: templates } = useTemplates();
  const key = ed.design.id;
  const palette = ed.gen.palette;
  const [m, setM] = useState<Memory>(
    () =>
      memory.get(key) ?? {
        tab: "describe",
        prompt: "",
        stylePrompt: "",
        quality: "vector",
        look: null,
        count: 4,
        fromDesign: true,
        custom: palette.length ? palette : ["#1e3a8a", "#f2b33d", "#ffffff"],
        photo: null,
        crop: null,
        prep: null,
        strokes: [],
        styleId: null,
        run: null,
      },
  );
  useEffect(() => {
    memory.set(key, m);
  }, [key, m]);
  const set = useCallback((patch: Partial<Memory>) => setM((s) => ({ ...s, ...patch })), []);

  /* ---------- every generation made for this design ---------- */
  const [kept, setKept] = useState<Kept[]>(() => keptCache.get(key) ?? []);
  useEffect(() => {
    if (keptCache.has(key)) return;
    let live = true;
    void api()
      .generator.history(key)
      .then((list) => Promise.all(list.map(keptOf)))
      .then((k) => {
        keptCache.set(key, k);
        if (live) setKept(k);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key]);
  const putKept = useCallback(
    (f: (list: Kept[]) => Kept[]) =>
      setKept((list) => {
        const next = f(list);
        keptCache.set(key, next);
        return next;
      }),
    [key],
  );
  /** Saves new results with this design, so they stay in its list after the app closes. */
  const keepResults = useCallback(
    async (results: Result[], how: GenMode, extra: { palette?: Kept["palette"]; prompt?: string } = {}) => {
      const at = Date.now();
      const entries: GenHistoryEntry[] = results.map((r) => ({
        id: r.item.id,
        at,
        mode: how,
        format: r.item.format,
        path: r.item.path,
        ...(r.item.rasterPath ? { rasterPath: r.item.rasterPath } : {}),
        ...(r.traced ? { traced: true } : {}),
        ...(extra.palette ? { palette: extra.palette } : {}),
        ...(extra.prompt ? { prompt: extra.prompt } : {}),
        ...(r.item.svg ? { svg: r.item.svg } : {}),
        ...(r.item.dataUrl ? { dataUrl: r.item.dataUrl } : {}),
      }));
      let saved: GenHistoryEntry[] = [];
      try {
        saved = await api().generator.remember(key, entries);
      } catch {
        return;
      }
      const ids = new Set(saved.map((e) => e.id));
      const fresh: Kept[] = results.filter((r) => ids.has(r.item.id)).map((r) => Object.assign(r, { at, palette: extra.palette }) as Kept);
      putKept((list) => [...fresh, ...list.filter((k) => !ids.has(k.item.id))]);
    },
    [key, putKept],
  );
  const forget = useCallback(
    (r: Kept) => {
      putKept((list) => list.filter((k) => k.item.id !== r.item.id));
      void api().generator.forget(key, r.item.id).catch(() => undefined);
      if (ed.gen.pinned === r.item.id) ed.gen.cancel();
    },
    [key, putKept, ed.gen],
  );
  /** Shows an earlier generation as the current result (its colours too). */
  const reopen = useCallback((r: Kept) => set({ run: { results: [r], requested: 1, seconds: 0, palette: r.palette, earlier: true } }), [set]);

  /* ---------- account ---------- */
  const [account, setAccount] = useState<GenAccount | null>(null);
  const [accountError, setAccountError] = useState<{ code: string; message: string } | null>(null);
  const awaitingPayment = useRef(0);
  const refresh = useCallback(async () => {
    try {
      const a = await api().generator.account();
      if (a.ok) {
        setAccount(a);
        setAccountError(null);
      } else setAccountError({ code: a.code, message: a.message });
    } catch (e) {
      setAccountError({ code: "network", message: errorMessage("network", (e as Error).message) });
    }
  }, []);
  useEffect(() => {
    void refresh();
    // After "Buy credits" the payment happens in the browser: look again when this window gets focus back.
    const onFocus = () => {
      if (awaitingPayment.current && Date.now() - awaitingPayment.current < 30 * 60_000) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  // Leaving the panel takes the try-on off the garment.
  const cancelTryOn = ed.gen.cancel;
  useEffect(() => () => cancelTryOn(), [cancelTryOn]);

  /* ---------- what will be asked ---------- */
  /** From a photo traces the cropped panel as it is: one result, the photo's own colours. */
  const extracting = m.tab === "photo";
  const single = extracting;
  const count = single ? 1 : m.count;
  const mode: GenMode = extracting ? "extract" : m.tab === "style" ? "style" : m.quality === "sketch" ? "sketch" : "describe";
  const colors = (m.fromDesign ? palette : m.custom).slice(0, MAX_COLORS);
  const cost = costFor(mode, account?.costs, count);
  const sides = extracting ? "the parts you choose" : ed.gen.sides.back ? "front and back" : "front";

  /** While a request runs: how many designs, since when, and (From a photo) the step it is on. */
  const [busy, setBusy] = useState<{ n: number; started: number; stage?: string } | null>(null);
  const [err, setErr] = useState<{ code: string; message: string } | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const missing =
    m.tab === "describe" && m.prompt.trim().length < 3
      ? "Describe the design first."
      : m.tab === "photo" && !m.photo
        ? "Add a reference photo first."
        : m.tab === "photo" && !m.crop
          ? "Crop the design first."
        : m.tab === "style" && !m.styleId
          ? "Pick or make a shop style first."
          : m.tab === "style" && m.stylePrompt.trim().length < 3
            ? "Describe the design first."
            : null;
  const blocked = accountError?.code === "signed_out" ? { code: "signed_out", message: accountError.message } : blockedReason(account, { mode, n: count });

  /**
   * From a photo: the prepared crop goes to the server, where OpenAI redraws it flat with the owner's universal prompt
   * (it removes text, logos, folds and shadows itself). Here the redraw is reduced to its colour families and fitted
   * as clean shapes (in a worker); the result applies like a template, on the parts chosen.
   */
  async function extract() {
    if (busy || !m.crop) return;
    setErr(null);
    const started = Date.now();
    const stage = (text: string) => setBusy((b) => (b ? { ...b, stage: text } : b));
    setBusy({ n: 1, started, stage: "Sending the photo…" });
    ed.gen.cancel();
    requestAnimationFrame(() => document.querySelector(".gen-results")?.scrollIntoView({ block: "nearest" }));
    // The server doesn't report progress: the words follow its usual timing (Sol studies the photo for ~20 s, then the
    // redraw takes a minute or two).
    const timers = [
      setTimeout(() => stage("Studying the photo…"), 2500),
      setTimeout(() => stage("Redrawing flat (this can take a minute or two)…"), 25000),
    ];
    try {
      const prep = await ensurePrep();
      const req = photoRequest({ garment: ed.gen.garment, imageDataUrl: prep.dataUrl, width: prep.w, height: prep.h });
      const res = await api().generator.generate(req);
      timers.forEach(clearTimeout);
      if (!res.ok) {
        setErr({ code: res.code, message: res.message || errorMessage(res.code) });
        if (res.code === "not_enough_credits" || res.code === "daily_limit" || res.code === "disabled") void refresh();
        return;
      }
      setAccount((a) => (a ? { ...a, balance: res.balance, usedToday: res.usedToday, dailyLimit: res.dailyLimit } : a));
      const item = res.items[0];
      let palette: Run["palette"];
      if (!item?.dataUrl) {
        setErr({ code: "download_failed", message: "The design didn't come back. Try again." });
        return;
      }
      let result: Result;
      try {
        // Traced at the redraw's own size (its proportions follow the crop), with Sol's colours and style.
        const size = await naturalSize(item.dataUrl);
        const out = await cleanRedraw(
          { redraw: item.dataUrl, mask: new Uint8Array(0), width: size.w, height: size.h, palette: res.analysis?.colours.map((c) => c.hex), style: res.analysis?.style },
          (s) => stage(s === "colours" ? "Merging colour families…" : "Drawing clean shapes…"),
        );
        palette = namedPalette(out.palette, res.analysis?.colours);
        const traced: GenItem = { ...item, format: "svg", svg: out.svg, dataUrl: undefined, rasterDataUrl: undefined, rasterPath: item.path };
        result = { ...(await toResult(traced)), traced: true };
      } catch {
        // Paid for: keep the redraw as a picture, so it can still be used.
        result = { item, url: item.dataUrl, art: { kind: "image", src: item.path || item.dataUrl }, traced: true };
        setErr({ code: "bad_request", message: "The redraw came back, but its shapes couldn't be drawn, so it's shown as a picture. Try again for editable layers." });
      }
      set({ run: { results: [result], requested: 1, seconds: Math.round((Date.now() - started) / 1000), palette } });
      void keepResults([result], "extract", { palette });
      if (res.warning) setErr({ code: "download_failed", message: res.warning });
      if (!result.art)
        void readArt(result).then((art) => {
          result.art = art;
          setTick((n) => n + 1);
        });
    } catch (e) {
      setErr({ code: "network", message: errorMessage("network", (e as Error).message) });
    } finally {
      timers.forEach(clearTimeout);
      setBusy(null);
    }
  }

  /**
   * Draws a photo design's layers again from the flat picture already on this computer. Nothing is sent and no credit
   * is used, so a design made before the shapes got better can catch up. The first version stays in the list.
   */
  async function redraw(r: Result) {
    if (busy || !r.item.rasterPath) return;
    setErr(null);
    const started = Date.now();
    const stage = (text: string) => setBusy((b) => (b ? { ...b, stage: text } : b));
    setBusy({ n: 1, started, stage: "Opening the flat picture…" });
    ed.gen.cancel();
    try {
      const named = (r as Kept).palette ?? m.run?.palette;
      const picture = await api().studio.image(r.item.rasterPath);
      const size = await naturalSize(picture);
      const out = await cleanRedraw({ redraw: picture, mask: new Uint8Array(0), width: size.w, height: size.h, palette: named?.map((c) => c.hex) }, (s) =>
        stage(s === "colours" ? "Merging colour families…" : "Drawing clean shapes…"),
      );
      const palette = namedPalette(out.palette, named);
      const item: GenItem = { ...r.item, id: `${r.item.id.replace(/-again$/, "")}-again`, format: "svg", svg: out.svg, dataUrl: undefined, rasterDataUrl: undefined };
      const result: Result = { ...(await toResult(item)), traced: true };
      set({ tab: "photo", run: { results: [result], requested: 1, seconds: Math.round((Date.now() - started) / 1000), palette } });
      void keepResults([result], "extract", { palette });
    } catch {
      setErr({ code: "bad_request", message: "The layers couldn't be drawn again. The flat picture may have been moved or deleted." });
    } finally {
      setBusy(null);
    }
  }

  /* ---------- preparing the crop (what is sent) ---------- */
  const inFlight = useRef(new Map<string, Promise<Prep>>());
  const latest = useRef(m);
  latest.current = m;
  const ensurePrep = useCallback((): Promise<Prep> => {
    const cur = latest.current;
    const crop = cur.crop;
    const photo = cur.photo;
    if (!crop || !photo) return Promise.reject(new Error("no crop"));
    const key = prepKey(crop);
    if (cur.prep?.key === key) return Promise.resolve(cur.prep);
    const id = `${key}|${photo.original.length}`;
    let job = inFlight.current.get(id);
    if (!job) {
      // Sent as it is in the photo: the redraw and the colour snap take out folds and shadows.
      job = preparePart(photo.original, crop, false, MAX_PART_DATA_URL).then((p) => {
        const prep: Prep = { key, dataUrl: p.dataUrl, w: p.width, h: p.height, dx: p.dx, dy: p.dy, dw: p.dw, dh: p.dh, colours: p.colours };
        setM((s) => (s.crop && prepKey(s.crop) === key ? { ...s, prep } : s));
        return prep;
      });
      inFlight.current.set(id, job);
      void job.catch(() => undefined).finally(() => inFlight.current.delete(id));
    }
    return job;
  }, []);
  // A new box makes the crop again, so the photo row shows exactly what will be sent.
  useEffect(() => {
    if (m.tab !== "photo" || !m.photo || !m.crop) return;
    if (m.prep?.key !== prepKey(m.crop)) ensurePrep().catch(() => setErr({ code: "bad_request", message: "The crop couldn't be prepared. Try a smaller box." }));
  }, [m.tab, m.photo, m.crop, m.prep, ensurePrep]);

  async function generate(override?: Partial<GenRequest>) {
    if (busy) return;
    if (extracting && !override) return extract();
    setErr(null);
    // Shop style: the style's own designs go along as pictures with every request (OpenAI keeps no styles).
    let styleImages: string[] | undefined;
    if (m.tab === "style" && m.styleId && !override) {
      const saved = readStyles().find((s) => s.id === m.styleId);
      const from = (saved?.from ?? []).map((id) => templates.find((t) => t.id === id)).filter((t): t is DesignTemplate => !!t);
      if (!from.length) {
        setErr({ code: "bad_request", message: "This shop style's designs couldn't be found. Make the style again from your designs." });
        return;
      }
      try {
        styleImages = await Promise.all(from.slice(0, MAX_STYLE_IMAGES).map(templateImage));
      } catch {
        setErr({ code: "bad_request", message: "The shop style's designs couldn't be drawn. Try again." });
        return;
      }
    }
    const req: GenRequest = {
      mode,
      prompt: m.tab === "style" ? m.stylePrompt : m.prompt,
      garment: ed.gen.garment,
      ...(single ? {} : { colors }),
      n: count,
      ...(m.tab === "describe" && m.look ? { look: m.look } : {}),
      ...(m.tab === "style" && m.styleId ? { styleId: m.styleId, styleImages } : {}),
      ...override,
    };
    const started = Date.now();
    setBusy({ n: req.n, started });
    ed.gen.cancel();
    try {
      const res = await api().generator.generate(req);
      if (!res.ok) {
        setErr({ code: res.code, message: res.message || errorMessage(res.code) });
        if (res.code === "not_enough_credits" || res.code === "daily_limit" || res.code === "disabled") void refresh();
        return;
      }
      const results = await Promise.all(res.items.map(toResult));
      set({ run: { results, requested: req.n, seconds: Math.round((Date.now() - started) / 1000) } });
      void keepResults(results, req.mode, { prompt: req.prompt });
      setAccount((a) => (a ? { ...a, balance: res.balance, usedToday: res.usedToday, dailyLimit: res.dailyLimit } : a));
      if (res.warning) setErr({ code: "download_failed", message: res.warning });
      // Read the vector results now, so trying one on is instant.
      for (const r of results) {
        if (r.art) continue;
        void readArt(r).then((art) => {
          r.art = art;
          setTick((n) => n + 1);
        });
      }
    } catch (e) {
      setErr({ code: "network", message: errorMessage("network", (e as Error).message) });
    } finally {
      setBusy(null);
    }
  }

  async function similar(r: Result) {
    try {
      const png = await rasterise(r.url);
      await generate({ mode: "photo", imageDataUrl: png, strength: 0.3, prompt: m.tab === "style" ? m.stylePrompt : m.prompt, look: undefined, styleId: undefined });
    } catch {
      setErr({ code: "bad_request", message: "This design couldn't be used as a starting point. Try another." });
    }
  }

  /* ---------- try-on ---------- */
  /** A result read for the garment: a traced design goes on every part, like a template. */
  const tryOnOf = useCallback(async (r: Result, i: number): Promise<GenTryOn | null> => {
    const art = await readArt(r);
    r.art = art;
    if (art === "failed") {
      setErr({ code: "bad_request", message: r.traced ? "The traced design couldn't be read. Try again." : `Option ${i + 1} couldn't be read as a design. Try another option.` });
      return null;
    }
    return r.traced ? { key: r.item.id, label: "the generated design", art, everyPart: true } : { key: r.item.id, label: `option ${i + 1}`, art };
  }, []);
  const tryOn = useCallback(
    async (r: Result, i: number, pin: boolean) => {
      const t = await tryOnOf(r, i);
      if (!t) return;
      if (pin) ed.gen.pin(t);
      else ed.gen.hover(t);
    },
    [ed.gen, tryOnOf],
  );
  const apply = useCallback(
    async (r: Result, i: number) => {
      const t = await tryOnOf(r, i);
      if (!t) return;
      // A traced design asks which parts it goes on, like a template.
      if (t.everyPart) ed.gen.choose(t);
      else ed.gen.apply(t, "both");
    },
    [ed.gen, tryOnOf],
  );

  /* ---------- buying ---------- */
  const [buyOpen, setBuyOpen] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const [bought, setBought] = useState(false);
  async function buy(packId: string) {
    setBuying(packId);
    try {
      const r = await api().generator.buy({ packId });
      if (!r.ok) setErr({ code: r.code, message: r.message });
      else {
        awaitingPayment.current = Date.now();
        setBought(true);
        setBuyOpen(false);
      }
    } finally {
      setBuying(null);
    }
  }

  const run = m.run;
  const shownErr = err ?? (blocked && !busy ? blocked : null);
  const errCanBuy = shownErr?.code === "not_enough_credits" && !!account?.packs.length;
  const left = account ? formatCredits(account.balance) : "…";
  const summary = [
    colors.length ? `${colors.length} colour${colors.length === 1 ? "" : "s"}` : "Any colours",
    m.tab === "describe" && m.look ? GEN_LOOKS.find((l) => l.id === m.look)?.label : null,
    mode === "sketch" ? "Sketch" : "Vector",
    `${m.count} option${m.count === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="gen">
      <div className="gen-body">
        <div className="gen-modes" role="tablist" aria-label="How to generate">
          {(
            [
              ["describe", "Describe"],
              ["photo", "From a photo"],
              ["style", "Shop style"],
            ] as const
          ).map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={m.tab === t} className={m.tab === t ? "on" : ""} onClick={() => set({ tab: t })}>
              {label}
            </button>
          ))}
        </div>

        <p className="gen-for">
          <Shirt aria-hidden="true" />
          <span>
            For <b>{ed.gen.garment}</b>, {sides}
          </span>
        </p>

        {m.tab === "describe" ? (
          <div className="gen-field">
            <label htmlFor="gen-prompt">Describe the design</label>
            <textarea
              id="gen-prompt"
              rows={4}
              maxLength={1000}
              value={m.prompt}
              placeholder="e.g. Navy and gold, bold diagonal sash across the chest, thin pinstripes, halftone fade at the hem"
              onChange={(e) => set({ prompt: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !missing && !blocked) void generate();
              }}
            />
            <p className="cv-hint">Team names, numbers and logos are added by you afterwards, so leave them out.</p>
          </div>
        ) : null}

        {m.tab === "photo" ? <PhotoInput m={m} set={set} onError={(message) => setErr({ code: "bad_request", message })} /> : null}

        {m.tab === "style" ? <StylePicker m={m} set={set} onError={(message) => setErr({ code: "bad_request", message })} /> : null}

        <section className="gen-results" aria-label="Results" aria-busy={!!busy}>
          <h3>
            <span>Results</span>
            {busy ? (
              <span className="gen-meta">{Math.round((Date.now() - busy.started) / 1000)} s</span>
            ) : run && !run.earlier ? (
              <span className="gen-meta">{run.requested > 1 ? `${run.results.length} of ${run.requested} · ${run.seconds} s` : `${run.seconds} s`}</span>
            ) : run?.earlier ? (
              <span className="gen-meta">Earlier</span>
            ) : null}
          </h3>
          {busy ? (
            <div className="gen-grid">
              {Array.from({ length: extracting ? 1 : busy.n }, (_, i) => (
                <div key={i} className="gen-card loading">
                  <span>{extracting ? busy.stage ?? "Working…" : `Making option ${i + 1}…`}</span>
                </div>
              ))}
            </div>
          ) : run?.results.length ? (
            <div className="gen-grid" onMouseLeave={() => ed.gen.hover(null)}>
              {run.results.map((r, i) => (
                <ResultCard
                  key={r.item.id}
                  r={r}
                  i={i}
                  on={ed.gen.pinned === r.item.id}
                  reading={r.item.format === "svg" && !r.art}
                  onTry={(pin) => void tryOn(r, i, pin)}
                  onLeave={() => ed.gen.hover(null)}
                  onApply={() => void apply(r, i)}
                  onSimilar={() => void similar(r)}
                  canSimilar={!blocked && !r.traced}
                  onRedraw={r.traced && r.item.rasterPath ? () => void redraw(r) : undefined}
                  onFlat={r.item.rasterPath ? () => void api().system.openPath(r.item.rasterPath!) : undefined}
                />
              ))}
            </div>
          ) : (
            <p className="gen-empty">
              {extracting
                ? "Your design shows here as clean colour layers."
                : `Designs show here. Point at one to try it on the garment, then apply it to the ${sides}.`}
            </p>
          )}
          {!busy && run?.palette?.length ? (
            <ul className="gen-palette" aria-label="Colour layers">
              {run.palette.map((c) => (
                <li key={c.hex} title={c.hex.toUpperCase()}>
                  <span className="gen-sw" style={{ background: c.hex }} aria-hidden="true" />
                  {c.name}
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {(() => {
          const shown = new Set(run?.results.map((r) => r.item.id) ?? []);
          const earlier = kept.filter((k) => !shown.has(k.item.id));
          if (!earlier.length) return null;
          return (
            <section className="gen-results gen-history" aria-label="Earlier in this design">
              <h3>
                <span>Earlier in this design</span>
                <span className="gen-meta">{earlier.length}</span>
              </h3>
              <div className="gen-grid" onMouseLeave={() => ed.gen.hover(null)}>
                {earlier.map((r, i) => (
                  <ResultCard
                    key={r.item.id}
                    r={r}
                    i={i}
                    on={ed.gen.pinned === r.item.id}
                    reading={false}
                    onTry={(pin) => {
                      if (pin) reopen(r);
                      void tryOn(r, i, pin);
                    }}
                    onLeave={() => ed.gen.hover(null)}
                    onApply={() => void apply(r, i)}
                    onSimilar={() => void similar(r)}
                    canSimilar={!blocked && !r.traced && !busy}
                    onRedraw={r.traced && r.item.rasterPath && !busy ? () => void redraw(r) : undefined}
                    onForget={() => forget(r)}
                    when={r.at}
                  />
                ))}
              </div>
            </section>
          );
        })()}

        {single ? null : (
        <details className="gen-more">
          <summary>
            <span>Settings</span>
            <span className="gen-sum">{summary}</span>
          </summary>
          <div className="gen-more-body">
            <div>
              <div className="gen-row">
                <span className="gen-label" id="gen-colours">
                  Colours
                </span>
                <label className="gen-switch">
                  <span>From my design</span>
                  <input type="checkbox" role="switch" className="switch-input" checked={m.fromDesign} disabled={!palette.length} onChange={(e) => set({ fromDesign: e.target.checked, custom: m.custom.length ? m.custom : palette })} />
                  <span className="switch-track" aria-hidden="true" />
                </label>
              </div>
              <div className="gen-swatches" role="group" aria-labelledby="gen-colours">
                {m.fromDesign ? (
                  palette.length ? (
                    palette.map((c) => <span key={c} className="gen-sw" style={{ background: c }} title={c} />)
                  ) : (
                    <span className="cv-hint">This design has no colours yet.</span>
                  )
                ) : (
                  <>
                    {m.custom.map((c, i) => (
                      <span key={i} className="gen-sw edit" style={{ background: c }}>
                        <input type="color" aria-label={`Colour ${i + 1}`} value={c} onChange={(e) => set({ custom: m.custom.map((x, j) => (j === i ? e.target.value : x)) })} />
                        <button type="button" aria-label={`Remove colour ${i + 1}`} onClick={() => set({ custom: m.custom.filter((_, j) => j !== i) })}>
                          <X aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    {m.custom.length < MAX_COLORS ? (
                      <button type="button" className="gen-sw add" aria-label="Add a colour" onClick={() => set({ custom: [...m.custom, "#ffffff"] })}>
                        +
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            {m.tab === "describe" ? (
              <div>
                <span className="gen-label" id="gen-look">
                  Look
                </span>
                <div className="chip-row" role="group" aria-labelledby="gen-look">
                  {GEN_LOOKS.map((l) => (
                    <button key={l.id} type="button" className={m.look === l.id ? "chip on" : "chip"} aria-pressed={m.look === l.id} onClick={() => set({ look: m.look === l.id ? null : l.id })}>
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {m.tab === "describe" ? (
              <div role="radiogroup" aria-labelledby="gen-quality" className="gen-quality">
                <span className="gen-label" id="gen-quality">
                  Result
                </span>
                {(
                  [
                    ["vector", "Editable vector", "Layers you can recolour and edit", "describe"],
                    ["sketch", "Quick sketch", "Flat picture, for trying ideas", "sketch"],
                  ] as const
                ).map(([q, title, sub, costMode]) => (
                  <button key={q} type="button" role="radio" aria-checked={m.quality === q} className={m.quality === q ? "gen-q on" : "gen-q"} onClick={() => set({ quality: q })}>
                    <i aria-hidden="true" />
                    <span>
                      <strong>{title}</strong>
                      <span>{sub}</span>
                    </span>
                    <span className="gen-u">{formatCredits(costFor(costMode, account?.costs, 1))} credit{costFor(costMode, account?.costs, 1) === 1 ? "" : "s"} each</span>
                  </button>
                ))}
              </div>
            ) : null}

            <div className="gen-row">
              <span className="gen-label" id="gen-count">
                Options
              </span>
              <div className="gen-count" role="radiogroup" aria-labelledby="gen-count">
                {GEN_COUNTS.map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={m.count === n} className={m.count === n ? "on" : ""} onClick={() => set({ count: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </details>
        )}
      </div>

      <footer className="gen-foot">
        {shownErr ? (
          <div className={`gen-err ${shownErr.code}`} role="alert">
            <span>{shownErr.message}</span>
            {errCanBuy ? (
              <button type="button" className="link-btn" onClick={() => setBuyOpen(true)}>
                Buy credits
              </button>
            ) : null}
          </div>
        ) : bought ? (
          <p className="gen-note" role="status">
            Finish paying in your browser. Your credits show here when you come back.
          </p>
        ) : null}
        {account?.admin ? (
          <div className="gen-cost">
            <span>
              <b>Admin</b>: free, no daily limit
            </span>
          </div>
        ) : (
        <div className="gen-cost">
          <span>
            Uses <b>{formatCredits(cost)}</b> credit{cost === 1 ? "" : "s"}
          </span>
          <span className="gen-buy-wrap">
            {account ? (
              <span>
                <b>{left}</b> left
              </span>
            ) : null}
            {account?.packs.length ? (
              <button type="button" className="link-btn" aria-expanded={buyOpen} onClick={() => setBuyOpen((o) => !o)}>
                Buy credits
              </button>
            ) : null}
            {buyOpen && account ? <BuyPopover account={account} buying={buying} onBuy={(id) => void buy(id)} onClose={() => setBuyOpen(false)} /> : null}
          </span>
        </div>
        )}
        <button type="button" className="gen-go" disabled={!!busy || !!blocked || !!missing || !account} title={missing ?? blocked?.message ?? undefined} onClick={() => void generate()}>
          {busy ? (
            <>
              <Loader2 aria-hidden="true" className="spin" /> {extracting ? busy.stage ?? "Working…" : `Generating ${busy.n} design${busy.n === 1 ? "" : "s"}…`}
            </>
          ) : extracting ? (
            "Make design"
          ) : (
            `Generate ${m.count} design${m.count === 1 ? "" : "s"}`
          )}
        </button>
        {missing && !shownErr && !busy ? (
          <p className="gen-why">{missing}</p>
        ) : null}
      </footer>
    </div>
  );
}

function ResultCard({
  r,
  i,
  on,
  reading,
  onTry,
  onLeave,
  onApply,
  onSimilar,
  canSimilar,
  onRedraw,
  onFlat,
  onForget,
  when,
}: {
  r: Result;
  i: number;
  on: boolean;
  reading: boolean;
  onTry: (pin: boolean) => void;
  onLeave: () => void;
  onApply: () => void;
  onSimilar: () => void;
  canSimilar: boolean;
  /** From a photo: draws the layers again from the picture already here (no credits). */
  onRedraw?: () => void;
  /** Extract results: opens the flat artwork picture saved next to the SVG. */
  onFlat?: () => void;
  /** Earlier generations: takes it off the design's list. */
  onForget?: () => void;
  /** Earlier generations: when it was made. */
  when?: number;
}) {
  const made = when ? new Date(when).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
  return (
    <div
      className={on ? "gen-card on" : "gen-card"}
      tabIndex={0}
      role="group"
      aria-current={on || undefined}
      title={made ?? undefined}
      aria-label={
        made
          ? `Generated ${made}. Press Enter to keep it on the garment`
          : r.traced
          ? "Generated design. Press Enter to keep it on the garment"
          : `Option ${i + 1}${r.item.format === "webp" ? ", sketch" : ""}. Press Enter to keep it on the garment`
      }
      onMouseEnter={() => onTry(false)}
      onFocus={(e) => e.target === e.currentTarget && onTry(false)}
      onBlur={(e) => {
        // Keyboard users: the try-on goes when focus leaves the card (unless it was kept with Enter).
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onLeave();
      }}
      onClick={(e) => {
        if ((e.target as Element).closest("button")) return;
        onTry(true);
      }}
      onKeyDown={(e: KeyboardEvent) => {
        if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          onTry(true);
        }
      }}
    >
      <img src={r.url} alt="" draggable={false} />
      {r.traced || when ? null : <span className="gen-tag">{i + 1}</span>}
      {r.item.format === "webp" ? <span className="gen-kind">Sketch</span> : null}
      {reading ? <span className="gen-reading" aria-hidden="true" /> : null}
      <div className="gen-bar">
        <button type="button" className="primary" onClick={onApply} aria-haspopup={r.traced ? "dialog" : undefined}>
          {r.traced ? "Apply…" : "Apply"}
        </button>
        {onRedraw ? (
          <button type="button" onClick={onRedraw} title="Draw the layers again from the same picture. Uses no credits.">
            Redo free
          </button>
        ) : null}
        {r.traced ? null : (
          <button type="button" onClick={onSimilar} disabled={!canSimilar} title="Make more like this one">
            Similar
          </button>
        )}
      </div>
      {onForget ? (
        <button type="button" className="gen-flat gen-forget" onClick={onForget} aria-label="Remove from this design's list" title="Remove from this list">
          <Trash2 aria-hidden="true" />
        </button>
      ) : null}
      {onFlat ? (
        <button type="button" className="gen-flat" onClick={onFlat} aria-label="Open the flat picture" title="Open the flat picture the design was traced from">
          <ImageIcon aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function BuyPopover({ account, buying, onBuy, onClose }: { account: GenAccount; buying: string | null; onBuy: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!ref.current?.contains(t) && !t.closest?.(".gen-buy-wrap > .link-btn")) onClose();
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div className="gen-buy" ref={ref} role="dialog" aria-label="Buy credits">
      <p className="gen-buy-head">Buy credits</p>
      <ul>
        {account.packs.map((p) => (
          <li key={p.id}>
            <button type="button" disabled={!!buying} onClick={() => onBuy(p.id)}>
              <span>
                <strong>{p.name}</strong>
                <span>{formatCredits(p.credits)} credits</span>
              </span>
              <span className="gen-price">{buying === p.id ? <Loader2 aria-hidden="true" className="spin" /> : formatPeso(p.priceCentavos)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="cv-hint">You pay with PayMongo in your browser. The credits are added once the payment goes through.</p>
    </div>
  );
}

/** A picked photo's size (the crop boxes are in its pixels). */
function photoSize(src: string): Promise<{ w: number; h: number }> {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => ({ w: img.naturalWidth, h: img.naturalHeight }));
}

function PhotoInput({ m, set, onError }: { m: Memory; set: (p: Partial<Memory>) => void; onError: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [cropping, setCropping] = useState<CropStep | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const ready = m.crop && m.prep && m.prep.key === prepKey(m.crop);
  const small = m.crop && isSmallCrop(m.crop);

  // A quick picture of the box straight from the photo, shown until the prepared crop is ready.
  useEffect(() => {
    setThumb(null);
    if (!m.photo || !m.crop) return;
    let live = true;
    cropThumb(m.photo.original, m.crop).then((t) => live && setThumb(t), () => undefined);
    return () => {
      live = false;
    };
  }, [m.photo, m.crop]);

  const take = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return onError("Use a PNG, JPG or WEBP photo.");
    if (file.size > MAX_PHOTO_BYTES) return onError("That photo is too big. Use one under 8 MB.");
    readFile(file)
      .then(async (original) => {
        const { w, h } = await photoSize(original);
        // A new photo starts with no box and nothing painted; the crop opens straight away.
        set({ photo: { name: file.name, original, w, h }, crop: null, prep: null, strokes: [] });
        setCropping("crop");
      })
      .catch(() => onError("That photo couldn't be read. Try another."));
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };
  const shown = m.crop ? (ready ? m.prep!.dataUrl : thumb) : m.photo?.original;

  return (
    <>
      <div className="gen-field">
        <span className="gen-label">Reference photo</span>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            take(e.target.files?.[0]);
            // Picking the same file again starts again.
            e.target.value = "";
          }}
        />
        {m.photo ? (
          <>
            <div className="gen-photo">
              <span className="gen-photo-thumb">{shown ? <img src={shown} alt="" /> : null}</span>
              <span className="gen-photo-text">
                <span className="ellipsis" title={m.photo.name}>
                  {m.photo.name}
                </span>
                <span className="gen-meta">
                  {m.crop ? (ready ? "Cropped" : "Preparing the crop…") : "Crop it to the front panel"}
                </span>
                <span className="gen-photo-actions">
                  <button type="button" className="link-btn" onClick={() => setCropping("crop")}>
                    <Crop aria-hidden="true" className="gen-ico" /> Crop
                  </button>
                  <button type="button" className="link-btn" onClick={() => input.current?.click()}>
                    Change photo
                  </button>
                </span>
              </span>
              <button type="button" className="cv-tool" aria-label="Remove photo" onClick={() => set({ photo: null, crop: null, prep: null, strokes: [] })}>
                <X aria-hidden="true" />
              </button>
            </div>
            {small ? (
              <p className="gen-photo-warn">
                <AlertTriangle aria-hidden="true" /> Small crop: the design will be rough. Use a bigger photo.
              </p>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className={over ? "gen-drop over" : "gen-drop"}
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            <Upload aria-hidden="true" />
            <strong>Drop a photo of the printed garment</strong>
            <span>PNG, JPG or WEBP, up to 8 MB</span>
          </button>
        )}
      </div>


      {cropping && m.photo ? (
        <CropPhotoDialog
          key={m.photo.original.length + m.photo.name}
          src={m.photo.original}
          name={m.photo.name}
          crop={m.crop}
          strokes={m.strokes}
          step={cropping}
          brush={false}
          onDone={(crop, strokes) => {
            set({ crop, strokes });
            setCropping(null);
          }}
          onClose={() => setCropping(null)}
        />
      ) : null}
    </>
  );
}

function StylePicker({ m, set, onError }: { m: Memory; set: (p: Partial<Memory>) => void; onError: (message: string) => void }) {
  const [styles, setStyles] = useState<SavedStyle[]>(readStyles);
  const [making, setMaking] = useState(!styles.length);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [shown, setShown] = useState(24);
  const [learning, setLearning] = useState(false);
  const { list } = useTemplates();
  const usable = useMemo(() => list.filter((t) => !t.cloud || t.cloud.ready), [list]);
  const defaultName = `Shop style ${styles.length + 1}`;

  async function learn() {
    const chosen = picked.map((id) => usable.find((t) => t.id === id)).filter((t): t is DesignTemplate => !!t);
    if (!chosen.length) return;
    setLearning(true);
    try {
      const images = await Promise.all(chosen.map(templateImage));
      const styleName = name.trim() || defaultName;
      const r = await api().generator.style({ images, name: styleName });
      if (!r.ok) return onError(r.message);
      const next = [{ id: r.styleId, name: styleName, createdAt: new Date().toISOString(), from: chosen.map((t) => t.id) }, ...styles];
      localStorage.setItem(STYLES_KEY, JSON.stringify(next));
      setStyles(next);
      set({ styleId: r.styleId });
      setMaking(false);
      setPicked([]);
      setName("");
    } catch (e) {
      onError((e as Error).message || "The style couldn't be learned. Try again.");
    } finally {
      setLearning(false);
    }
  }

  return (
    <>
      {styles.length ? (
        <div className="gen-field">
          <span className="gen-label" id="gen-styles">
            Your shop styles
          </span>
          <div className="gen-styles" role="radiogroup" aria-labelledby="gen-styles">
            {styles.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={m.styleId === s.id} className={m.styleId === s.id ? "on" : ""} onClick={() => set({ styleId: s.id })}>
                {m.styleId === s.id ? <Check aria-hidden="true" /> : null}
                <span className="ellipsis">{s.name}</span>
                <span className="gen-meta">{s.from.length} template{s.from.length === 1 ? "" : "s"}</span>
              </button>
            ))}
            {!making ? (
              <button type="button" className="gen-new-style" onClick={() => setMaking(true)}>
                + New style from templates
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {making ? (
        <div className="gen-field gen-learn">
          <div className="gen-row">
            <span className="gen-label">Learn from these templates</span>
            <span className="gen-meta">
              {picked.length} / {MAX_STYLE_IMAGES}
            </span>
          </div>
          <div className="gen-tpls">
            {usable.slice(0, shown).map((t) => {
              const on = picked.includes(t.id);
              const full = !on && picked.length >= MAX_STYLE_IMAGES;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  disabled={full}
                  title={t.name}
                  aria-label={t.name}
                  className={on ? "on" : ""}
                  style={{ "--tpl-base": t.colors[0] } as CSSProperties}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                >
                  <TemplateThumb t={t} role="front" />
                  {on ? <Check aria-hidden="true" className="gen-tick" /> : null}
                </button>
              );
            })}
          </div>
          {shown < usable.length ? (
            <button type="button" className="link-btn gen-more-tpls" onClick={() => setShown((n) => n + 24)}>
              Show more templates
            </button>
          ) : null}
          <p className="cv-hint">Pick up to 10. New designs follow their shapes and line work.</p>
          <div className="gen-row gen-style-name">
            <input aria-label="Style name" value={name} maxLength={60} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
            <button type="button" className="btn" disabled={!picked.length || learning} onClick={() => void learn()}>
              {learning ? <Loader2 aria-hidden="true" className="spin" /> : null}
              {learning ? "Learning…" : "Learn style"}
            </button>
          </div>
          {styles.length ? (
            <button type="button" className="link-btn" onClick={() => setMaking(false)}>
              Cancel
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="gen-field">
        <label htmlFor="gen-style-prompt">Describe the design</label>
        <textarea id="gen-style-prompt" rows={2} maxLength={1000} value={m.stylePrompt} placeholder="e.g. Volleyball jersey, teal and white" onChange={(e) => set({ stylePrompt: e.target.value })} />
      </div>
    </>
  );
}
