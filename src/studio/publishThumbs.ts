import { fontFamily, type DesignLayer, type TextLayer } from "@shared/design";
import { libraryBackground, libraryElement, libraryPattern, type BackgroundDef, type PatternDef, type ShapeDef } from "@shared/elements";
import { templatePart, type DesignTemplate } from "@shared/designTemplates";
import { renderArtwork } from "@shared/render";
// Registers the bundled fonts in this page, so template lettering can use any of them.
import "./fonts";
import { fitBox } from "./editor/ElementThumb";
import type { CloudAssetKind } from "@shared/libraryCloud";

/**
 * Preview images for the online library, drawn by the same renderer as the editor: what subscribers see on a card
 * until they use the item. webp where the browser can write it (Electron can), else png.
 */

const ASSET_PX = 256;
const SAMPLE = { name: { key: "name", label: "Name" }, number: { key: "number", label: "Number" } };
const VALUES = { name: "SANTOS", number: "23" };

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d")! };
}

/** Base44 refuses a record field much over ~17,000 characters, so a preview must fit in this many. */
export const THUMB_BUDGET = 16_000;
const QUALITIES = [0.86, 0.74, 0.62, 0.5, 0.4];

/**
 * The canvas as a data URL that fits THUMB_BUDGET: lower webp quality first, then a smaller copy, until it fits.
 * Busy artwork (grunge, halftone, two-sided templates) needs it; simple shapes stay at full quality.
 */
export function encode(c: HTMLCanvasElement, budget = THUMB_BUDGET): string {
  let src = c;
  for (let round = 0; round < 6; round += 1) {
    for (const q of QUALITIES) {
      const webp = src.toDataURL("image/webp", q);
      const url = webp.startsWith("data:image/webp") ? webp : src.toDataURL("image/jpeg", q);
      if (url.length <= budget) return url;
    }
    const next = document.createElement("canvas");
    next.width = Math.max(16, Math.round(src.width * 0.8));
    next.height = Math.max(16, Math.round(src.height * 0.8));
    const ctx = next.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, next.width, next.height);
    src = next;
  }
  return "";
}

/** An element, background or pattern, as its panel card shows it (patterns on a light swatch). */
export function assetThumb(kind: CloudAssetKind, def: ShapeDef | BackgroundDef | PatternDef): string {
  const { c, ctx } = canvas(ASSET_PX, ASSET_PX);
  const size = { w: ASSET_PX, h: ASSET_PX };
  let layer: DesignLayer;
  let background: string | null = null;
  if (kind === "element") {
    const l = libraryElement(def as ShapeDef, 1);
    const art = (def as ShapeDef).art;
    const ratio = art ? art.vw / art.vh : (l.w || 1) / (l.h || 1);
    layer = { ...l, ...fitBox(ratio), rotation: 0 } as DesignLayer;
  } else if (kind === "background") {
    layer = libraryBackground(def as BackgroundDef);
  } else {
    background = "#f5f5f4";
    layer = { ...libraryPattern(def as PatternDef, "#1c1917"), opacity: 0.75 };
  }
  renderArtwork(ctx, { background, layers: [layer] }, size, size, {}, () => undefined);
  return encode(c);
}

/** A template's front and back side by side, as the Templates panel shows it. */
export async function templateThumb(t: DesignTemplate): Promise<string> {
  // Load the template's jersey fonts first: a font is only fetched once something asks for it, so without this the
  // preview would be drawn in a fallback face.
  const texts = (["front", "back"] as const).flatMap((role) => templatePart(t, role, SAMPLE, 0.75).layers.filter((l): l is TextLayer => l.kind === "text"));
  await Promise.all(texts.map((l) => document.fonts?.load(`${l.weight ?? 400} 40px "${fontFamily(l.font)}"`).catch(() => undefined)));
  await document.fonts?.ready;
  const W = 240;
  const H = 320;
  const gap = 8;
  const { c, ctx } = canvas(W * 2 + gap, H);
  for (const [i, role] of (["front", "back"] as const).entries()) {
    ctx.save();
    ctx.translate(i * (W + gap), 0);
    renderArtwork(ctx, templatePart(t, role, SAMPLE, W / H), { w: W, h: H }, { w: W, h: H }, VALUES, () => undefined);
    ctx.restore();
  }
  return encode(c);
}
