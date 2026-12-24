import { type Design, sampleFieldValues, defaultReferenceSizeId } from "@shared/design";
import { documentPlacements, layoutBounds, layoutPlacements } from "@shared/layout";
import { imageSource, renderArtwork } from "@shared/render";
import type { StudioPanel } from "@shared/studio";
import type { GarmentProfile } from "@shared/types";
import { mainParts } from "@shared/designTemplates";
import { loadImage } from "../studio/images";
import { api } from "./api";
import { ensureDesignFonts } from "../studio/fonts";

/**
 * Small pictures of a layout (its parts laid out as in Studio) and of a project (the same, with its artwork).
 * Drawn in the page from the layout's PNG presets, scaled down once per layout and kept in memory.
 */

/** Longest side of the garment picture, in CSS pixels, before device pixel ratio. */
const MAX_SIDE = 320;

/** Card pictures show the top of the front and back only (no sleeves), cut at this share of their height. */
const SHOWN_HEIGHT = 0.75;

/** The front and back, and the box around their top part, in sheet pixels. Falls back to every part. */
function cardView(profile: GarmentProfile, sheet: Sheet) {
  const { front, back } = mainParts(profile);
  const main = sheet.parts.filter((p) => p.panel.partId === front || p.panel.partId === back);
  const parts = main.length ? main : sheet.parts;
  if (!parts.length) return { parts, x: 0, y: 0, width: sheet.width, height: sheet.height };
  const left = Math.min(...parts.map((p) => p.x));
  const top = Math.min(...parts.map((p) => p.y));
  const right = Math.max(...parts.map((p) => p.x + p.panel.bounds.w));
  const bottom = Math.max(...parts.map((p) => p.y + p.panel.bounds.h));
  return { parts, x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, (bottom - top) * SHOWN_HEIGHT) };
}

interface Sheet {
  /** Each part shrunk to the sheet scale. */
  parts: { panel: StudioPanel; x: number; y: number; img: HTMLCanvasElement | null }[];
  width: number;
  height: number;
}

const sheets = new Map<string, Promise<Sheet>>();
const pictures = new Map<string, Promise<string>>();
/** Most pictures kept; the oldest are dropped (and their object URLs freed) past this. */
const MAX_PICTURES = 500;
function remember(key: string, job: Promise<string>) {
  pictures.set(key, job);
  job.catch(() => pictures.delete(key));
  while (pictures.size > MAX_PICTURES) {
    const [oldest, url] = pictures.entries().next().value as [string, Promise<string>];
    pictures.delete(oldest);
    // Freed a little later, so a card still showing it has time to swap to its new picture.
    url.then((u) => setTimeout(() => URL.revokeObjectURL(u), 60_000), () => undefined);
  }
}
const images = new Map<string, Promise<HTMLImageElement | null>>();

function sheetKey(profile: GarmentProfile) {
  return `${profile.id}:${profile.updatedAt}`;
}

/** At most two layouts load at once, so opening a long grid doesn't stall the page. */
let running = 0;
const queue: (() => void)[] = [];
function limited<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      running++;
      job()
        .then(resolve, reject)
        .finally(() => {
          running--;
          queue.shift()?.();
        });
    };
    if (running < 2) start();
    else queue.push(start);
  });
}

function shrink(img: HTMLImageElement, b: { x: number; y: number; w: number; h: number }, k: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(b.w * k));
  c.height = Math.max(1, Math.round(b.h * k));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
  return c;
}

function loadSheet(profile: GarmentProfile): Promise<Sheet> {
  const key = sheetKey(profile);
  const hit = sheets.get(key);
  if (hit) return hit;
  const made = limited(async () => {
    const sizeId = defaultReferenceSizeId(profile);
    const panels: StudioPanel[] = await api().studio.panels(profile, sizeId, sizeId);
    const placed = documentPlacements(layoutPlacements(profile.parts, panels.map((p) => ({ partId: p.partId, width: p.width, height: p.height }))));
    const bounds = layoutBounds(layoutPlacements(profile.parts, panels.map((p) => ({ partId: p.partId, width: p.width, height: p.height }))));
    const byId = new Map(panels.map((p) => [p.partId, p]));
    const k = (MAX_SIDE * 2) / Math.max(1, bounds.width, bounds.height);
    // Each preset is shrunk as soon as it loads and the full-size image is let go: a decoded preset can be
    // tens of megabytes, and the pictures (and their clipping masks) only ever need the small copy.
    const parts = await Promise.all(
      placed
        .map((pl) => ({ panel: byId.get(pl.partId)!, x: pl.x, y: pl.y }))
        .filter((pl) => pl.panel)
        .map(async (pl) => {
          const full = pl.panel.dataUrl ? await loadImage(pl.panel.dataUrl).catch(() => null) : null;
          // Decoded off the page's thread first; otherwise the first drawImage decodes the whole preset on it.
          await full?.decode().catch(() => undefined);
          return { ...pl, img: full ? shrink(full, pl.panel.bounds, k) : null };
        }),
    );
    return { parts, width: bounds.width, height: bounds.height };
  });
  made.catch(() => sheets.delete(key));
  sheets.set(key, made);
  return made;
}

function loadLayerImage(src: string): Promise<HTMLImageElement | null> {
  let hit = images.get(src);
  if (!hit) {
    hit = api()
      .studio.image(src)
      .then(loadImage)
      .catch(() => null);
    images.set(src, hit);
  }
  return hit;
}

/** Lets the page handle input and paint before the next piece of drawing. */
function yieldToPage(): Promise<void> {
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (sched?.yield) return sched.yield();
  return new Promise((r) => setTimeout(r, 0));
}

/** Pictures are drawn one at a time, so a long grid never draws dozens at once on the page's only thread. */
let drawing = Promise.resolve();
function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const run = drawing.then(job, job);
  drawing = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * Draws the garment: every part's preset, and the project's artwork when a design is given.
 * Returns an object URL of a PNG sized to fit `box` (CSS pixels) at `dpr`.
 *
 * Kept light for the page: images and fonts are loaded before drawing so each picture is painted once; the
 * clipping mask is the small preset copy, not the full-size file; the page gets a turn between parts; and the
 * PNG is encoded off the page's thread (toBlob) instead of as a long base64 string.
 */
async function draw(profile: GarmentProfile, design: Design | null, box: { w: number; h: number }, dpr: number): Promise<string> {
  const sheet = await loadSheet(profile);
  const view = cardView(profile, sheet);
  const k = Math.min(box.w / view.width, box.h / view.height) * dpr;
  const values = design ? sampleFieldValues(profile) : {};

  // Pictures placed on the design, and its fonts, load first.
  const ready = new Map<string, HTMLImageElement>();
  if (design) {
    const wanted = new Set<string>();
    for (const { panel } of view.parts) for (const l of design.parts[panel.partId]?.layers ?? []) if (l.kind === "image") wanted.add(imageSource(l, values));
    wanted.delete("");
    await Promise.all(
      [...wanted].map(async (src) => {
        const img = await loadLayerImage(src);
        if (img) ready.set(src, img);
      }),
    );
    if (hasText(design)) await ensureDesignFonts(design).catch(() => undefined);
  }

  return oneAtATime(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(view.width * k));
    canvas.height = Math.max(1, Math.round(view.height * k));
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    for (const { panel, x: px, y: py, img } of view.parts) {
      const x = px - view.x;
      const y = py - view.y;
      const b = panel.bounds;
      if (img) ctx.drawImage(img, Math.round(x * k), Math.round(y * k), Math.round(b.w * k), Math.round(b.h * k));
      const art = design?.parts[panel.partId];
      if (!art || (!art.layers.length && !art.background && !art.backgroundPattern)) continue;
      await yieldToPage();
      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.ceil(b.w * k));
      off.height = Math.max(1, Math.ceil(b.h * k));
      const o = off.getContext("2d")!;
      o.scale(k, k);
      renderArtwork(o, art, { w: b.w, h: b.h }, { w: panel.refBounds.w, h: panel.refBounds.h }, values, (src) => ready.get(src));
      const part = profile.parts.find((p) => p.id === panel.partId);
      if (part?.clippingMask && img) {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.globalCompositeOperation = "destination-in";
        o.drawImage(img, 0, 0, img.width, img.height, 0, 0, off.width, off.height);
      }
      ctx.drawImage(off, Math.round(x * k), Math.round(y * k));
    }
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("The picture couldn't be made.");
    return URL.createObjectURL(blob);
  });
}

function hasText(design: Design) {
  return Object.values(design.parts).some((p) => p.layers.some((l) => l.kind === "text"));
}

/** A layout's parts as one picture (cached until the layout changes). */
export function layoutPicture(profile: GarmentProfile, box: { w: number; h: number }, dpr = window.devicePixelRatio || 1): Promise<string> {
  const key = `L:${sheetKey(profile)}:${box.w}x${box.h}@${dpr}`;
  let hit = pictures.get(key);
  if (!hit) {
    hit = draw(profile, null, box, dpr);
    remember(key, hit);
  }
  return hit;
}

/** A project's garment with its artwork (cached until the project or its layout changes). */
export function projectPicture(profile: GarmentProfile, design: Design, box: { w: number; h: number }, dpr = window.devicePixelRatio || 1): Promise<string> {
  const key = `P:${design.id}:${design.updatedAt}:${sheetKey(profile)}:${box.w}x${box.h}@${dpr}`;
  let hit = pictures.get(key);
  if (!hit) {
    hit = draw(profile, design, box, dpr);
    remember(key, hit);
  }
  return hit;
}

/** Each part's panel width ÷ height at the reference size, so a template's crest is drawn round on the real panel. */
export async function panelAspects(profile: GarmentProfile): Promise<Record<string, number>> {
  const sheet = await loadSheet(profile);
  return Object.fromEntries(sheet.parts.map(({ panel }) => [panel.partId, panel.width / panel.height]));
}
