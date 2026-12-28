import { artToSvg, templateFrontSvg, tileToSvg } from "@shared/vectorImport/svgOut";
import type { ReviewItem } from "@shared/review";

/**
 * Small pictures of review items for the Review cards. Drawing a big import as live SVG on every card (and on every
 * click) is what made the page freeze, so each item is drawn once into a small WebP, kept beside its batch, and
 * shown as an image from then on. One is drawn at a time, with the page getting a turn between them.
 */

/** Longest side of a preview, in pixels (cards are at most about 260 CSS pixels wide, at 2x). */
const SIDE = 480;

/** The item as one SVG: a template's front, a pattern's repeat, or the artwork. */
function itemSvg(item: ReviewItem): { svg: string; w: number; h: number } | null {
  if (item.kind === "template" && item.template) {
    const svg = templateFrontSvg(item.template.snapshot?.front, item.template.colors[0]);
    const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
    return { svg, w: m ? +m[1] : 800, h: m ? +m[2] : 1000 };
  }
  if (item.kind === "pattern" && item.tile) {
    const size = Math.max(item.tile.w, item.tile.h) * 4;
    return { svg: tileToSvg(item.tile, "#1c1917", size, size, "none"), w: size, h: size };
  }
  if (item.art) return { svg: artToSvg(item.art), w: item.art.vw, h: item.art.vh };
  return null;
}

async function draw(item: ReviewItem): Promise<string | null> {
  const src = itemSvg(item);
  if (!src) return null;
  const url = URL.createObjectURL(new Blob([src.svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const k = SIDE / Math.max(src.w, src.h);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(src.w * k));
    canvas.height = Math.max(1, Math.round(src.h * k));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL("image/webp", 0.86);
    return out.startsWith("data:image/webp") ? out : canvas.toDataURL("image/png");
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

let chain: Promise<unknown> = Promise.resolve();
const made = new Map<string, Promise<string | null>>();

/** The item's preview, drawn after any already asked for (the same item is drawn once). */
export function reviewPreview(key: string, item: ReviewItem): Promise<string | null> {
  const hit = made.get(key);
  if (hit) return hit;
  const job = chain.then(async () => {
    await new Promise((r) => setTimeout(r, 0));
    return draw(item);
  });
  chain = job.catch(() => undefined);
  made.set(key, job);
  job.then((v) => !v && made.delete(key), () => made.delete(key));
  return job;
}
