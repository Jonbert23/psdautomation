import { contrast, rgbOf, type PhotoItem, type ReelPhoto, type Rgb } from "./reelDesign";

/**
 * From the photo to the print panels. A worn shirt shows its panel bent round the body: the chest is seen wider than it
 * is on the flat piece and the sides are squeezed. These rules were measured on the app's own 3D shirts (they agree to
 * about 2%), so what is placed with them looks on the 3D shirt the way it looks in the photo.
 */
export interface Box { x: number; y: number; w: number; h: number }
type Knots = readonly (readonly [number, number])[];
/** Straight pieces, not curves: a straight edge of the design stays straight on the flat panel. x: from the middle (0) to the side (1). */
const SHAPE: Record<"front" | "back", { x: Knots; y: Knots }> = {
  front: { x: [[0, 0], [0.6, 0.225], [0.85, 0.365], [1, 0.5]], y: [[0, 0.02], [0.5, 0.555], [1, 1.01]] },
  back: { x: [[0, 0], [0.6, 0.248], [0.85, 0.38], [1, 0.5]], y: [[0, 0.03], [1, 1.01]] },
};
type Body = keyof typeof SHAPE;
export const isBody = (s: string): s is Body => s === "front" || s === "back";
const along = (k: Knots, v: number, a: 0 | 1, b: 0 | 1) => { let i = 1; while (i < k.length - 1 && v > k[i][a]) i++; const p = k[i - 1], q = k[i]; return p[b] + ((v - p[a]) * (q[b] - p[b])) / (q[a] - p[a]); };

/** A point of the marked front or back (fractions of the box) as fractions of its panel. */
export function toPanel(side: Body, x: number, y: number): [number, number] {
  const s = SHAPE[side], r = x * 2 - 1;
  return [0.5 + Math.sign(r) * along(s.x, Math.abs(r), 0, 1), along(s.y, y, 0, 1)];
}
/** The other way round, for drawing the panel from the photo's design. Always inside the photo's box. `sx`: the design is that much narrower than the photo. */
export function fromPanel(side: Body, u: number, v: number, sx = 1): [number, number] {
  const s = SHAPE[side], x: Knots = s.x.map(([r, w], i, k) => [i === k.length - 1 ? 1 : Math.min(r * sx, 0.9 + i * 0.02), w]), clamp = (n: number) => Math.min(1, Math.max(0, n));
  return [0.5 + (Math.sign(u - 0.5) * clamp(along(x, Math.abs(u - 0.5), 1, 0))) / 2, clamp(along(s.y, v, 1, 0))];
}
export function boxToPanel(side: Body, b: Box): Box {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, [u, v] = toPanel(side, cx, cy), d = 0.02;
  const kx = (toPanel(side, cx + d, cy)[0] - toPanel(side, cx - d, cy)[0]) / (2 * d), ky = (toPanel(side, cx, cy + d)[1] - toPanel(side, cx, cy - d)[1]) / (2 * d);
  return { x: u - (b.w * kx) / 2, y: v - (b.h * ky) / 2, w: b.w * kx, h: b.h * ky };
}

/** The middle of what is seen of each sleeve from the front and from the back, and how tall the jersey's body is measured in that sleeve. */
const SLEEVE: Record<string, { left: [number, number]; right: [number, number]; v: number; body: number }> = {
  "crew-neck-tee": { left: [0.31, 0.7], right: [0.65, 0.33], v: 0.55, body: 2.95 },
  "v-neck-tee": { left: [0.34, 0.7], right: [0.67, 0.34], v: 0.55, body: 2.95 },
  polo: { left: [0.31, 0.71], right: [0.67, 0.33], v: 0.55, body: 2.7 },
  "chinese-collar": { left: [0.27, 0.74], right: [0.69, 0.29], v: 0.52, body: 2.75 },
  "raglan-tee": { left: [0.7, 0.26], right: [0.25, 0.85], v: 0.67, body: 1.7 },
  "long-sleeve": { left: [0.29, 0.71], right: [0.68, 0.33], v: 0.27, body: 1.12 },
};
/** Where an item goes on its own panel. `aspect`: the panel's width over its height. */
export function placeItem(i: PhotoItem, p: ReelPhoto, model: string, aspect: number): PhotoItem {
  if (isBody(i.side)) {
    const b = boxToPanel(i.side, i), k = i.h ? b.h / i.h : 1;
    return { ...i, ...b, ...(i.arc ? { arc: i.arc * k } : {}) };
  }
  const s = SLEEVE[model] ?? SLEEVE["crew-neck-tee"], crop = p.crops.front ?? { w: p.w, h: p.h }, shape = (i.w * crop.w) / (i.h * crop.h);
  const h = Math.min(0.42, i.h * s.body, (0.3 * aspect) / shape), w = (h * shape) / aspect;
  return { ...i, x: s[i.side][i.facing === "back" ? 1 : 0] - w / 2, y: s.v - h / 2, w, h };
}

/* ---------- colours ---------- */
export const far = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The palette's colour closest to this one, unless none is close. */
export function nearestOf(hex: string, palette: readonly string[], most = 80): string | null {
  const c = rgbOf(hex);
  let best: string | null = null, d = most;
  for (const p of palette) { const k = far(c, rgbOf(p)); if (k < d) { d = k; best = p; } }
  return best;
}
/** A colour read from the photo, after the kit's colour change: shadows and folds make it a little different from the design's own. */
export function changedColour(hex: string, change: { from: string; to: string } | null, palette: readonly string[]): string {
  return change && nearestOf(hex, [change.from, ...palette.filter((p) => far(rgbOf(p), rgbOf(change.from)) > 12)]) === change.from ? change.to : hex;
}
export const strength = (hex: string) => { const c = rgbOf(hex), m = Math.max(...c); return m ? (m - Math.min(...c)) / m : 0; };
/** The kit's own colour: the one that is both strong and large. `share`: how much of the design each colour covers. */
export function mainColour(palette: readonly { hex: string; share: number }[]): string | null {
  const score = (p: { hex: string; share: number }) => strength(p.hex) * Math.sqrt(p.share) * (Math.max(...rgbOf(p.hex)) < 45 ? 0.2 : 1);
  const best = [...palette].sort((a, b) => score(b) - score(a))[0];
  return best && strength(best.hex) > 0.25 ? best.hex : null;
}
/** The palette's darkest and lightest colours, for a badge. */
export function ends(palette: readonly string[]): { dark: string; light: string } {
  const by = [...palette].sort((a, b) => contrast(rgbOf(b), [0, 0, 0]) - contrast(rgbOf(a), [0, 0, 0])), light = by[0] ?? "#ffffff", dark = by[by.length - 1] ?? "#111111";
  return contrast(rgbOf(light), rgbOf(dark)) >= 4.5 ? { dark, light } : { dark: "#111111", light: "#ffffff" };
}

/* ---------- logos and words ---------- */
/**
 * Every logo place of the photo gets a logo: on the chest the left one or the right one by its place (a single crest in
 * the middle is the right one), everywhere else the left one, which is the simple mark that also works small.
 */
export function placeLogos(items: readonly PhotoItem[]): PhotoItem[] {
  const chest = items.filter((i) => i.role === "logo" && i.side === "front").sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 2);
  return items.map((i) => {
    if (i.role !== "logo") return i;
    const n = chest.indexOf(i), mid = i.x + i.w / 2;
    if (n < 0) return { ...i, text: "left" };
    if (chest.length === 1) return { ...i, text: mid < 0.4 ? "left" : "right" };
    return { ...i, text: mid <= chest[1 - n].x + chest[1 - n].w / 2 ? "left" : "right" };
  });
}
/** SHUZEE's own words, for lines the reading gave no new words for. */
const WORDS = ["DESIGN", "PRINT", "YOUR KIT", "MADE IN SHUZEE", "SEEN IN 3D FIRST", "DESIGN · PREVIEW · PRINT", "FROM PHOTO TO PRINT FILE"];
/** The one closest in length that isn't used yet. */
export function ownWords(seen: string, used: Set<string>): string {
  const left = WORDS.filter((w) => !used.has(w)), list = left.length ? left : WORDS, best = [...list].sort((a, b) => Math.abs(a.length - seen.length) - Math.abs(b.length - seen.length))[0];
  used.add(best);
  return best;
}
