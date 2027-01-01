import type { CropRect } from "@shared/crop";
import { DESIGN_FONTS } from "@shared/design";
import { fontByLabel, type PhotoItem } from "@shared/reelDesign";
import { api } from "./api";
import { drawWords, heaviest, measureItem, spec, type Measured } from "./reelLettering";

/**
 * The last step of matching a photo's fonts: looking. The photo's own letters are drawn above the same words in the
 * closest Studio fonts, and Claude picks the one that looks most like them. Shapes compared pixel by pixel can't tell a
 * Victorian letter from a plain one at this size, and a font's name says little.
 */
const COLS = 3, CELL = 494, ROW = 132, HEAD = 190, WIDE = COLS * CELL + 20, OPTIONS = 12, BLOCKS = 8, AT_ONCE = 2;
/** Fonts that lean by themselves: worth a look for slanted letters. */
const LEANING = ["Racing Sans One", "Fugaz One"];

interface Style { lead: PhotoItem; options: string[] }
const lettersOf = (i: PhotoItem) => i.seen.replace(/\s/g, "").length;
/** Lines in one lettering are looked at once. */
const styleOf = (i: PhotoItem) => `${i.font} ${i.caps ? "caps" : ""}`;

/** The different letterings of a photo, the largest first, each with its fonts to choose from. */
export function stylesOf(found: readonly PhotoItem[], measured: readonly Measured[]): Map<string, Style> {
  const out = new Map<string, Style & { size: number }>();
  found.forEach((i, n) => {
    if (i.role === "logo" || !i.seen.trim()) return;
    // Long enough to show the shapes, and large enough in the photo to be seen.
    const key = styleOf(i), size = i.h * Math.min(1, lettersOf(i) / 5), old = out.get(key), m = measured[n];
    if (old && old.size >= size) return;
    const like = i.like ?? [i.font], kind = new Set(like.map((f) => fontByLabel(f)?.category));
    // The reader's three, the slanted ones for slanted letters, the closest shapes, and then more of the same kind.
    const more = DESIGN_FONTS.filter((f) => kind.has(f.category)).map((f) => f.label);
    out.set(key, { size, lead: m, options: [...new Set([...like, m.font, ...(i.leans ? LEANING : []), ...(m.near ?? []), ...more])].filter((f) => fontByLabel(f)).slice(0, OPTIONS) });
  });
  return new Map([...out].sort((a, b) => b[1].size - a[1].size).filter(([, s]) => s.options.length > 1).slice(0, BLOCKS));
}

/** One picture: for every lettering the piece of the photo, and under it its words in each font, numbered. */
export async function fontSheet(photo: HTMLImageElement, crops: Partial<Record<string, CropRect>>, styles: readonly Style[]): Promise<HTMLCanvasElement> {
  const high = styles.map((s) => HEAD + Math.ceil(s.options.length / COLS) * ROW + 24), c = Object.assign(document.createElement("canvas"), { width: WIDE, height: high.reduce((a, v) => a + v, 0) }), x = c.getContext("2d")!;
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high";
  let top = 0;
  for (const [n, { lead: i, options }] of styles.entries()) {
    const crop = crops[i.side]!, bw = i.w * crop.w * 1.12, bh = i.h * crop.h * 1.3, k = Math.min((WIDE - 90) / bw, (HEAD - 24) / bh), w = bw * k, h = bh * k;
    x.fillStyle = "#000000"; x.font = "700 40px sans-serif"; x.textBaseline = "alphabetic"; x.fillText("ABCDEFGH"[n], 14, top + 52);
    x.save(); x.beginPath(); x.rect(64, top + 12, w, h); x.clip();
    x.translate(64 + w / 2, top + 12 + h / 2); x.scale(k, k); x.rotate((-i.rotation * Math.PI) / 180); x.translate(-(crop.x + (i.x + i.w / 2) * crop.w), -(crop.y + (i.y + i.h / 2) * crop.h));
    x.drawImage(photo, 0, 0); x.restore();
    for (const [m, label] of options.entries()) {
      const id = fontByLabel(label)!.id, as = await measureItem(photo, crop, { ...i, font: label, thick: undefined, weight: undefined, slant: undefined, squeeze: undefined, spacing: undefined }, [], true), f = (px: number) => spec(id, as.weight ?? heaviest(id), px), left = 10 + (m % COLS) * CELL, y = top + HEAD + Math.floor(m / COLS) * ROW;
      await document.fonts.load(f(64), i.seen).catch(() => undefined);
      x.strokeStyle = "#cccccc"; x.lineWidth = 1; x.strokeRect(left + 0.5, y + 0.5, CELL - 8, ROW - 8);
      x.fillStyle = "#c00000"; x.font = "700 20px sans-serif"; x.fillText(String(m + 1), left + 8, y + 24);
      x.save(); x.globalAlpha = 0; const narrow = as.squeeze ?? 1, gap = (px: number) => { (x as unknown as { letterSpacing: string }).letterSpacing = `${(as.spacing ?? 0) * px}px`; }; gap(100); const wide = drawWords(x, i.seen, i.caps, 0, 0, 100, f) * narrow; x.restore();
      const size = Math.min(84, ((CELL - 66) / wide) * 100);
      // As bold as the photo: that is how the reel will set it.
      x.fillStyle = x.strokeStyle = "#111111"; x.lineJoin = "miter"; x.lineWidth = (as.thick ?? 0) * 2 * size; 
      x.save(); x.translate(left + 44, y + 90); x.transform(narrow, 0, -(as.slant ?? 0), 1, 0, 0); gap(size); drawWords(x, i.seen, i.caps, 0, 0, size, f, !!as.thick); x.restore();
    }
    top += high[n];
  }
  return c;
}

/** One look can be off by a hair between two good fonts: the picks count together with the reader's own three, which win a tie. */
export function agreed({ lead, options }: Style, best: readonly number[]): string {
  if (!best.length) return "";
  const points = new Map<string, number>(), add = (f: string | undefined, n: number) => { if (f) points.set(f, (points.get(f) ?? 0) + n); };
  (lead.like ?? []).forEach((f, n) => add(f, [2, 1, 0.5][n] ?? 0));
  best.forEach((b, n) => add(options[b - 1], [3, 2, 1][n] ?? 0));
  return [...points].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/** The items with the fonts picked by eye. Without an answer (no sign-in, no usage left) the measured fonts stay. */
export async function lookAtFonts(photo: HTMLImageElement, crops: Partial<Record<string, CropRect>>, found: readonly PhotoItem[], measured: readonly Measured[], items: readonly PhotoItem[]): Promise<PhotoItem[]> {
  const styles = stylesOf(found, measured), list = [...styles.values()];
  if (!list.length) return [...items];
  // Two letterings to a picture, so the letters stay large enough to compare; the pictures are looked at together.
  const picks = (await Promise.all(Array.from({ length: Math.ceil(list.length / AT_ONCE) }, async (_, n) => {
    const some = list.slice(n * AT_ONCE, (n + 1) * AT_ONCE);
    try { const got = await api().reels.pickFonts((await fontSheet(photo, crops, some)).toDataURL("image/jpeg", 0.92), some.map((s) => ({ words: s.lead.seen, count: s.options.length }))); return some.map((s, m) => agreed(s, got[m] ?? [])); } catch { return some.map(() => ""); }
  }))).flat();
  const chosen = new Map([...styles.keys()].map((k, n) => [k, picks[n]])), out: PhotoItem[] = [];
  for (const [n, i] of items.entries()) {
    const font = i.role === "logo" ? undefined : chosen.get(styleOf(found[n]));
    if (!font || !crops[i.side]) { out.push(i); continue; }
    const { score: _s, near: _n, ...done } = await measureItem(photo, crops[i.side]!, { ...found[n], font }, found, true);
    out.push(done);
  }
  return out;
}
