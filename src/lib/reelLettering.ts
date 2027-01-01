import type { CropRect } from "@shared/crop";
import { DESIGN_FONTS, fontFamily, fontWeights, type Design, type DesignLayer, type FieldValues, type PartDesign, type TextLayer, textLayer } from "@shared/design";
import { documentColors } from "@shared/designTemplates";
import { mainParts } from "@shared/designTemplates";
import { fontByLabel, itemWords, contrast, READABLE, READABLE_SMALL, readableInk, rgbOf, roomFor, type PhotoItem, type Rgb, losesALetter, outlineFor } from "@shared/reelDesign";
import { layerBox, renderArtwork } from "@shared/render";
import type { GarmentProfile } from "@shared/types";

/** Measuring for the Reels studio, on real pixels: what is behind the lettering, where its ink falls, which font it is. */

const W = 600;
const sheet = (w: number, h: number) => { const c = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }); return { c, x: c.getContext("2d", { willReadFrequently: true })! }; };
const isBrand = (l: DesignLayer) => /^(Left|Right) chest logo$/.test(l.name);
export const isLettering = (l: DesignLayer) => l.kind === "text" || isBrand(l) || /^Name plate$/i.test(l.name);
type Images = (key: string) => CanvasImageSource | null;
const NONE = (() => null) as unknown as Images;

/** A part's artwork without its words and logos. */
export function artOnly(part: PartDesign, aspect: number, images: Images = NONE) {
  const { c, x } = sheet(W, W / aspect), size = { w: c.width, h: c.height };
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  renderArtwork(x, { ...part, layers: part.layers.filter((l) => !isLettering(l)) }, size, size, {}, images as never);
  return { c, x };
}
/** Colours inside a box (fractions of the panel), about 2000 of them. */
export function behind({ c, x }: { c: HTMLCanvasElement; x: CanvasRenderingContext2D }, b: { x: number; y: number; w: number; h: number }): Rgb[] {
  const l = Math.max(0, Math.floor(b.x * c.width)), t = Math.max(0, Math.floor(b.y * c.height)), w = Math.min(c.width - l, Math.ceil(b.w * c.width)), h = Math.min(c.height - t, Math.ceil(b.h * c.height));
  if (w < 1 || h < 1) return [];
  const d = x.getImageData(l, t, w, h).data, step = Math.max(1, Math.floor((w * h) / 2000)), out: Rgb[] = [];
  for (let i = 0; i < w * h; i += step) out.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  return out;
}

/** What measuring adds: how alike the best font is, and the fonts with the closest shapes, best first. */
export type Measured = PhotoItem & { score?: number; near?: string[] };

/** Words on one line; with `caps` the letters after a word's first are smaller capitals. Gives the width. */
export function drawWords(x: CanvasRenderingContext2D, text: string, caps: number | undefined, left: number, base: number, size: number, font: (px: number) => string, line = false): number {
  const put = (t: string, at: number) => { x.fillText(t, at, base); if (line) x.strokeText(t, at, base); return x.measureText(t).width; };
  if (!caps) { x.font = font(size); return put(text, left); }
  let at = left;
  for (const ch of text) { x.font = font(isLarge(ch) ? size : size * caps); at += put(ch.toUpperCase(), at); }
  return at - left;
}
/** In small capitals only what is written as a capital (or a figure) is tall. */
export const isLarge = (ch: string) => ch !== ch.toLowerCase() || !/\p{L}/u.test(ch);

/** Where a layer's ink falls, as fractions of the panel (its rotation left out). */
export function inkOf(layer: TextLayer, aspect: number, values: FieldValues) {
  const { c, x } = sheet(W, W / aspect), size = { w: c.width, h: c.height };
  // Drawn in the middle, so lettering near an edge isn't cut off.
  renderArtwork(x, { background: null, layers: [{ ...layer, rotation: 0, color: "#000000", x: 0.5 - layer.w / 2, y: 0.5 - layer.h / 2 }] }, size, size, values, NONE as never);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let l = c.width, t = c.height, r = -1, b = -1;
  for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 100) { const px = n % c.width, py = (n / c.width) | 0; if (px < l) l = px; if (px > r) r = px; if (py < t) t = py; if (py > b) b = py; }
  if (r < 0) return null;
  const w = (r - l + 1) / c.width, h = (b - t + 1) / c.height;
  return { x: l / c.width + layer.x + layer.w / 2 - 0.5, y: t / c.height + layer.y + layer.h / 2 - 0.5, w, h };
}

/** Lettering that can't be read on its artwork gets a colour of the design that can. Returns the same design when all is well. */
export function readableDesign(design: Design, profile: GarmentProfile, aspects: Record<string, number>, values: FieldValues, images: Images = NONE): Design {
  const { front, back } = mainParts(profile), parts = { ...design.parts };
  const art = (d: Design): Design => ({ ...d, parts: Object.fromEntries(Object.entries(d.parts).map(([k, p]) => [k, { ...p, layers: p.layers.filter((l) => !isLettering(l)) }])) });
  const palette = documentColors(art(design)).slice(0, 8);
  let changed = false;
  for (const id of [front, back]) {
    const part = id && parts[id];
    if (!part) continue;
    const aspect = aspects[id] ?? 0.75, base = artOnly(part, aspect, images), size = { w: base.c.width, h: base.c.height };
    const box = (l: DesignLayer) => (l.kind === "text" ? inkOf(l, aspect, values) : null) ?? (() => { const b = layerBox(l, size, size); return { x: b.x / size.w, y: b.y / size.h, w: b.w / size.w, h: b.h / size.h }; })();
    const list = part.layers.filter((l) => l.kind === "text" || (isBrand(l) && l.kind === "vector")), seen = new Map(list.map((l) => [l.id, behind(base, box(l))]));
    const need = (l: DesignLayer) => (l.h > 0.15 ? READABLE : READABLE_SMALL);
    // One side's lettering stays one colour when that colour works everywhere on it.
    const texts = list.filter((l): l is TextLayer => l.kind === "text"), first = texts[0], together = first && texts.every((l) => l.color.toLowerCase() === first.color.toLowerCase()) && texts.every((l) => need(l) === need(first)) ? readableInk(first.color, texts.flatMap((l) => seen.get(l.id)!), palette) : null;
    const plated = part.layers.some((l) => /^Name plate$/i.test(l.name));
    if (plated) continue;
    parts[id] = { ...part, layers: part.layers.map((l): DesignLayer => {
      const px = seen.get(l.id);
      if (!px) return l;
      if (l.kind === "text") {
        let ink = together && !together.outline ? together : readableInk(l.color, px, palette, need(l));
        const b = box(l), strips = Array.from({ length: 12 }, (_, n) => behind(base, { ...b, x: b.x + (b.w * n) / 12, w: b.w / 12 }));
        if (!ink.outline && losesALetter(ink.color, strips)) ink = { ...ink, outline: outlineFor(ink.color, palette) };
        const clash = l.strokeWidth > 0 && contrast(rgbOf(ink.color), rgbOf(l.strokeColor)) < 2.5;
        if (ink.color === l.color && !ink.outline && !clash) return l;
        changed = true;
        return { ...l, color: ink.color, ...(ink.outline ? { strokeWidth: 0.07, strokeColor: ink.outline } : ink.color !== l.color || clash ? { strokeWidth: 0 } : {}) };
      }
      if (l.kind !== "vector") return l;
      const now = l.groups[0]?.color ?? "#ffffff", ink = readableInk(now, px, palette, READABLE);
      if (ink.color === now) return l;
      changed = true;
      return { ...l, groups: l.groups.map((g) => ({ ...g, color: ink.color })) };
    }) };
  }
  return changed ? { ...design, parts } : design;
}

/** Lettering that would run off a narrow piece (a racer back, a deep armhole) is made to fit it. `solid`: the piece's own shape. */
export function fitLettering(part: PartDesign, solid: { data: Uint8ClampedArray; w: number; h: number }): PartDesign {
  const at = (x: number, y: number) => solid.data[(y * solid.w + x) * 4 + 3] > 128;
  return { ...part, layers: part.layers.map((l) => {
    if (l.kind !== "text" || l.rotation) return l;
    const mid = Math.round((l.x + l.w / 2) * solid.w);
    /** The widest band around the middle that is cloth on every row of the text, when it sits at `top`. */
    const band = (top: number): [number, number] => {
      let a = 0, b = solid.w;
      for (let y = Math.max(0, Math.floor(top * solid.h)); y < Math.min(solid.h, (top + l.h) * solid.h); y += 2) {
        if (!at(mid, y)) continue;
        let x = mid; while (x > a && at(x - 1, y)) x--; a = Math.max(a, x);
        x = mid; while (x < b - 1 && at(x + 1, y)) x++; b = Math.min(b, x + 1);
      }
      return [a / solid.w + 0.02, b / solid.w - 0.02];
    };
    let [left, right] = band(l.y), y = l.y;
    // A large number keeps its size: it moves down to where the piece is wide enough.
    if (l.h > 0.15) for (let top = l.y; right - left < Math.min(l.w, 0.55) && top - l.y < 0.22 && top + l.h < 0.95; top += 0.01) { const [p, q] = band(top); if (q - p > right - left) { [left, right] = [p, q]; y = top; } }
    if (right - left < 0.12 || (l.x >= left && l.x + l.w <= right)) return y === l.y ? l : { ...l, y };
    const half = Math.min(l.x + l.w / 2 - left, right - l.x - l.w / 2, l.w / 2);
    return { ...l, y, x: l.x + l.w / 2 - half, w: half * 2, shrinkToFit: true };
  }) };
}

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("The picture couldn't be read.")); i.src = src; });
export const loadPicture = load;
/** A logo as it goes on the kit: with a thin line around it when its edge would melt into the design. */
export async function readableLogo(src: string, on: readonly Rgb[], palette: readonly string[]): Promise<string> {
  const img = await load(src), k = 900 / Math.max(img.naturalWidth || 900, img.naturalHeight || 900), w = Math.round((img.naturalWidth || 900) * k), h = Math.round((img.naturalHeight || 900) * k), pad = 26;
  const { c, x } = sheet(w + pad * 2, h + pad * 2);
  x.imageSmoothingQuality = "high"; x.drawImage(img, pad, pad, w, h);
  const d = x.getImageData(0, 0, c.width, c.height).data, a = (i: number) => d[i * 4 + 3] ?? 0;
  const rim: Rgb[] = []; let solid = 0;
  for (let i = c.width; i < c.width * (c.height - 1); i++) if (a(i) > 200) { solid++; if ([i - 3, i + 3, i - c.width * 3, i + c.width * 3].some((n) => a(n) < 40)) rim.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); }
  // A picture without a see-through background brings its own.
  if (!rim.length || solid > w * h * 0.97) return src;
  const mean = on.length ? (on.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / on.length) as Rgb) : ([255, 255, 255] as Rgb);
  if (rim.filter((p) => contrast(p, mean) < 1.9).length < rim.length * 0.3) return src;
  const line = contrast(mean, [255, 255, 255]) >= 3 ? "#ffffff" : palette.find((p) => contrast(rgbOf(p), mean) >= 4.5) ?? "#111111";
  const flat = sheet(c.width, c.height);
  flat.x.drawImage(c, 0, 0); flat.x.globalCompositeOperation = "source-in"; flat.x.fillStyle = line; flat.x.fillRect(0, 0, c.width, c.height);
  const out = sheet(c.width, c.height);
  for (let i = 0; i < 48; i++) out.x.drawImage(flat.c, Math.cos((i / 48) * Math.PI * 2) * 17, Math.sin((i / 48) * Math.PI * 2) * 17);
  out.x.drawImage(c, 0, 0);
  return out.c.toDataURL("image/png");
}

/* ---------- lettering placed like the photo's ---------- */
export const spec = (font: string, weight: number, px: number) => `${weight} ${px}px "${fontFamily(font)}"`;
export const heaviest = (id: string) => Math.max(...fontWeights(id));
export async function readyFont(label: string): Promise<string> {
  const id = fontByLabel(label)?.id ?? "anton";
  await document.fonts.load(spec(id, heaviest(id), 64), "AZaz09").catch(() => undefined);
  return id;
}
/**
 * A text layer whose ink sits where the photo's does: same middle, same height, and no wider than the place allows.
 * `proportion`: a body in a photo is slimmer than its flat panel, so heights are matched to the panel's proportions.
 * `fit`: the box was already carried to the panel, so the lettering just fills it (a curved line: at its highest point).
 * `fields`: the layout's own name and number, so the order can change them per player.
 */
export async function itemLayer(i: PhotoItem, brief: Parameters<typeof itemWords>[1], aspect: number, fields: { name: string | null; number: string | null }, values: FieldValues, proportion = 1, all: readonly PhotoItem[] = [], fit = false): Promise<TextLayer | null> {
  const field = i.role === "name" ? fields.name : i.role === "number" ? fields.number : null, words = itemWords(i, brief);
  if (i.role === "logo" || !words.trim()) return null;
  const font = await readyFont(i.font), weight = fit && i.weight && fontWeights(font).includes(i.weight) ? i.weight : heaviest(font);
  if (weight !== heaviest(font)) await document.fonts.load(spec(font, weight, 64), "AZaz09").catch(() => undefined);
  // Words of another length keep the height, until they would leave their place on the chest or the back.
  if (fit && i.arc) i = { ...i, h: Math.max(i.h * 0.3, i.h - Math.abs(i.arc)), y: i.arc < 0 ? i.y + Math.min(i.h * 0.7, Math.abs(i.arc)) : i.y };
  const room = fit ? { grow: 1, most: 1, down: 0 } : roomFor(i, all, proportion), tall = i.h * room.grow, most = fit ? (i.role === "name" ? Math.max(i.w, 0.45) : i.w) : Math.min(room.most, Math.max(i.w, i.role === "number" ? 0.62 : i.role === "name" ? 0.7 : i.role === "team" ? 0.52 : i.role === "tagline" ? Math.min(0.4, i.w * 1.5) : i.w));
  let l = textLayer({ name: field ? (i.role === "name" ? "Name" : "Number") : words.slice(0, 24), text: field ? `{${field}}` : words, font, weight, color: i.color, ...(fit && i.edge ? { strokeWidth: 0.03, strokeColor: i.edge } : fit && i.thick ? { strokeWidth: i.thick, strokeColor: i.color } : {}), uppercase: i.role === "name" || (fit && !!i.caps), rotation: i.rotation, shrinkToFit: false, x: 0, y: 0, w: 1, h: Math.min(0.9, tall * 1.35), ...(fit ? { letterSpacing: i.spacing ?? 0, ...(i.slant ? { slant: i.slant } : {}), ...(i.squeeze ? { squeeze: i.squeeze } : {}) } : {}) });
  const count = [...words].length;
  // Small capitals are set letter by letter later: their width is added up here, not measured on the one large line.
  const caps = fit && i.caps ? (() => { const { x } = sheet(8, 8); return drawWords(x, words, i.caps, 0, 0, 100, (px) => spec(font, weight, px)) / 100 + (i.spacing ?? 0) * (count - 1); })() : 0;
  const ink = (l: TextLayer) => { const k = inkOf(l, aspect, values); if (!k || !caps) return k; const w = (caps * (l.squeeze ?? 1) * l.h) / aspect; return { ...k, w, x: l.x + l.w / 2 - w / 2 }; };
  for (let n = 0; n < 4; n++) {
    const k = ink(l);
    if (!k) return null;
    // A team name in fewer or slimmer letters fills the photo's width, up to a quarter taller.
    const wide = i.role === "team" && !fit ? Math.min(1.25, Math.max(1, i.w / (k.w * (tall / k.h)))) : 1;
    l = { ...l, h: l.h * Math.min((tall * wide) / k.h, most / k.w) };
  }
  // Same words as the photo: the letters are spread to the photo's own width.
  if (words.toLowerCase() === i.seen.toLowerCase() && count > 1 && !caps) l = { ...l, letterSpacing: Math.max(-0.04, Math.min(0.35, l.letterSpacing + ((i.w - ink(l)!.w) * aspect) / (count - 1) / l.h)) };
  const k = ink(l)!;
  l = { ...l, x: i.x + i.w / 2 - 0.5 + (l.x + l.w / 2 - k.x - k.w / 2), y: l.y + i.y + room.down + i.h / 2 - k.y - k.h / 2 };
  // The box ends close to the letters; a longer name of another player shrinks into it.
  const w = Math.min(0.96, Math.max(k.w * 1.06, field ? most : 0)), mid = l.x + l.w / 2;
  return { ...l, x: mid - w / 2, w, shrinkToFit: true };
}

/** The letters of a crop as a black and white picture, stretched to one size, with their real proportion. */
const GW = 96, GH = 40;
function squash(mask: Uint8Array, w: number, h: number): { grid: Float32Array; ratio: number; box: [number, number, number, number] } | null {
  const rows = new Float32Array(h), cols = new Float32Array(w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { rows[y]++; cols[x]++; }
  const edge = (v: Float32Array, min: number) => { let a = 0, b = v.length - 1; while (a < b && v[a] < min) a++; while (b > a && v[b] < min) b--; return [a, b]; };
  const [t, b] = edge(rows, Math.max(1, w * 0.012)), [l, r] = edge(cols, Math.max(1, h * 0.03)), bw = r - l + 1, bh = b - t + 1;
  if (bw < 4 || bh < 4) return null;
  const grid = new Float32Array(GW * GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const x0 = l + (x * bw) / GW, x1 = Math.max(x0 + 1, l + ((x + 1) * bw) / GW), y0 = t + (y * bh) / GH, y1 = Math.max(y0 + 1, t + ((y + 1) * bh) / GH);
    let n = 0, s = 0;
    for (let yy = Math.floor(y0); yy < y1 && yy < h; yy++) for (let xx = Math.floor(x0); xx < x1 && xx < w; xx++) { n++; s += mask[yy * w + xx]; }
    grid[y * GW + x] = n ? s / n : 0;
  }
  return { grid, ratio: bw / bh, box: [l, t, bw, bh] };
}
const alike = (a: Float32Array, b: Float32Array) => { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += Math.min(a[i], b[i]); any += Math.max(a[i], b[i]); } return any ? both / any : 0; };

/** Lines set in one font in the photo stay in one font: the one that matched its letters best decides. */
export function sameFonts(before: readonly PhotoItem[], after: readonly Measured[]): PhotoItem[] {
  const set = (i: PhotoItem) => `${i.side} ${i.font}`, best = new Map<string, { score: number; font: string }>();
  // Two or three letters say little about a font.
  before.forEach((i, n) => { const s = (after[n].score ?? 0) * Math.min(1, i.seen.replace(/\s/g, "").length / 5); if (i.role !== "logo" && s > (best.get(set(i))?.score ?? -1)) best.set(set(i), { score: s, font: after[n].font }); });
  const out = after.map(({ score, near: _near, ...i }, n) => (i.role === "logo" ? { i, score: 0 } : { i: { ...i, font: best.get(set(before[n]))?.font ?? i.font, ...(best.get(set(before[n])) && best.get(set(before[n]))!.font !== i.font ? { thick: undefined, weight: undefined, squeeze: undefined, spacing: undefined } : {}) }, score: best.get(set(before[n]))?.score ?? 0 }));
  // The same words on the front and the back are the same lettering.
  return out.map(({ i }) => { const twin = i.role === "logo" ? undefined : out.filter((o) => o.i.role !== "logo" && o.i.seen.toLowerCase() === i.seen.toLowerCase()).sort((a, b) => b.score - a.score)[0]; if (!twin) return i; const { thick: _t, weight: _w, ...rest } = i; return { ...rest, font: twin.i.font, ...(twin.i.thick ? { thick: twin.i.thick } : {}), ...(twin.i.weight ? { weight: twin.i.weight } : {}) }; });
}

/** The curve a line of letters stands on: the middle of the ink in a dozen upright strips, fitted with a parabola. */
export function riseOf(mask: Uint8Array, w: number, h: number): { sag: number; tall: number; mid: number; a: number } | null {
  const pts: [number, number][] = [], talls: number[] = [], N = 14;
  let l = w, r = -1;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { const x = i % w; if (x < l) l = x; if (x > r) r = x; }
  if (r - l < 20) return null;
  for (let n = 0; n < N; n++) {
    const x0 = Math.round(l + ((r - l) * n) / N), x1 = Math.round(l + ((r - l) * (n + 1)) / N), rows: number[] = [];
    for (let y = 0; y < h; y++) { let c = 0; for (let x = x0; x < x1; x++) c += mask[y * w + x]; if (c > (x1 - x0) * 0.08) rows.push(y); }
    if (rows.length > 2) { const t = rows[0], b = rows[rows.length - 1]; pts.push([(x0 + x1) / 2, (t + b) / 2]); talls.push(b - t + 1); }
  }
  if (pts.length < 8) return null;
  const tall = [...talls].sort((a, b) => a - b)[talls.length >> 1], use = pts.filter((_, i) => talls[i] > tall * 0.6), mid = (l + r) / 2, half = (r - l) / 2;
  // y = a·x² + b·x + c, x from -1 to 1 over the line.
  let s = [0, 0, 0, 0, 0], q = [0, 0, 0];
  for (const [px, y] of use) { const x = (px - mid) / half; s = s.map((v, n) => v + x ** n); q = q.map((v, n) => v + y * x ** n); }
  const D = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const A = [[s[0], s[1], s[2]], [s[1], s[2], s[3]], [s[2], s[3], s[4]]], det = D(A);
  if (Math.abs(det) < 1e-6) return null;
  const a = D(A.map((row, n) => [row[0], row[1], q[n]])) / det;
  return { sag: a, tall, mid, a: a / (half * half) };
}
/** Moves every column back to one height. */
function straighten(mask: Uint8Array, w: number, h: number, r: { mid: number; a: number }) {
  const from = mask.slice(); mask.fill(0);
  for (let x = 0; x < w; x++) { const by = Math.round(r.a * (x - r.mid) ** 2); for (let y = 0; y < h; y++) { const q = y + by; if (q >= 0 && q < h) mask[y * w + x] = from[q * w + x]; } }
}
/** The height of the letters in the middle of a line, inside its box. */
export function middleHeight(mask: Uint8Array, w: number, [l, t, bw, bh]: readonly [number, number, number, number]): number {
  let a = -1, b = -1;
  for (let y = t; y < t + bh; y++) { let n = 0; for (let x = Math.round(l + bw * 0.3); x < l + bw * 0.7; x++) n += mask[y * w + x]; if (n > bw * 0.02) { if (a < 0) a = y; b = y; } }
  return a < 0 ? bh : Math.max(bh * 0.5, b - a + 1);
}
function inkBox(mask: Uint8Array, w: number, h: number): [number, number, number, number] | null { return squash(mask, w, h)?.box ?? null; }

/** Takes out shapes that run off the sheet and are long, or lie outside the letters' own box (`gx`, `gy`: the space left round it): a stripe of the design in the letters' colour, not a letter. */
export function dropRunners(mask: Uint8Array, w: number, h: number, gx = 0, gy = 0): void {
  const seen = new Uint8Array(w * h);
  for (let n = 0; n < mask.length; n++) {
    if (!mask[n] || seen[n]) continue;
    const blob = [n]; seen[n] = 1;
    let l = w, r = 0, off = false, out = 0;
    for (let z = 0; z < blob.length; z++) {
      const c = blob[z], x = c % w, y = (c - x) / w;
      l = Math.min(l, x); r = Math.max(r, x); off ||= x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (x < gx || y < gy || x >= w - gx || y >= h - gy) out++;
      for (const [q, ok] of [[c - 1, x > 0], [c + 1, x < w - 1], [c - w, y > 0], [c + w, y < h - 1]] as const) if (ok && mask[q] && !seen[q]) { seen[q] = 1; blob.push(q); }
    }
    if (off && (r - l > w * 0.2 || out > blob.length * 0.5)) for (const c of blob) mask[c] = 0;
  }
}
/** How wide the upright strokes of some letters are, as a share of their height: the middle of all runs of ink across, away from the top and bottom bars. */
export function strokeOf(mask: Uint8Array, w: number, [l, t, bw, bh]: readonly [number, number, number, number]): number {
  const runs: number[] = [];
  for (let y = Math.round(t + bh * 0.22); y < t + bh * 0.78; y++) for (let x = l, run = 0; x <= l + bw; x++) if (x < l + bw && mask[y * w + x]) run++; else { if (run > 1 && run < bh * 0.7) runs.push(run); run = 0; }
  return runs.length ? runs.sort((a, b) => a - b)[runs.length >> 1] / bh : 0;
}
/** Fonts that lean by themselves, and how much. */
const LEAN: Record<string, number> = { Bangers: 0.18, "Carter One": 0.08, "Contrail One": 0.1, "Emblema One": 0.15, "Faster One": 0.18, "Fugaz One": 0.17, Knewave: 0.32, Metal: 0.19, "Racing Sans One": 0.22, "Trade Winds": 0.27 };
/** Moves the rows of leaning letters until they stand upright. */
function upright(mask: Uint8Array, w: number, h: number, lean: number) {
  const from = mask.slice(); mask.fill(0);
  for (let y = 0; y < h; y++) { const by = Math.round(lean * (h / 2 - y)); for (let x = 0; x < w; x++) { const q = x + by; if (q >= 0 && q < w) mask[y * w + x] = from[y * w + q]; } }
}
/** How far letters lean, as a share of their height: upright strokes stand in the fewest columns. */
export function leanOf(mask: Uint8Array, w: number, h: number): number {
  let best = 0, most = -1;
  for (let lean = 0; lean <= 0.42; lean += 0.02) {
    const cols = new Float32Array(w + h);
    for (let y = 0; y < h; y++) { const by = Math.round(lean * (h / 2 - y)); for (let x = 0; x < w; x++) if (mask[y * w + x]) cols[x - by + (h >> 1)]++; }
    const v = cols.reduce((a, c) => a + c * c, 0);
    if (v > most * 1.002) { most = v; best = lean; }
  }
  return best;
}
/** Tightens an item's box to its real letters and finds the Studio font with the same shapes. */
/** `sure`: the item's font is settled; only its boldness is measured. */
export async function measureItem(photo: HTMLImageElement, crop: CropRect, i: PhotoItem, all: readonly PhotoItem[] = [], sure = false): Promise<Measured> {
  const grow = 0.18, bw = i.w * crop.w, bh = i.h * crop.h, gx = Math.max(bh * grow, 3), gy = Math.max(bh * grow, 3), k = Math.min(6, 640 / (bw + gx * 2)), w = Math.round((bw + gx * 2) * k), h = Math.round((bh + gy * 2) * k);
  const { x } = sheet(w, h);
  x.fillStyle = "#808080"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high";
  // Turned upright around its own middle.
  x.translate(w / 2, h / 2); x.scale(k, k); x.rotate((-i.rotation * Math.PI) / 180); x.translate(-(crop.x + (i.x + i.w / 2) * crop.w), -(crop.y + (i.y + i.h / 2) * crop.h));
  x.drawImage(photo, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  // What surrounds the letters is the ground; the letters are what is nearer to their own colour.
  const ring: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) if (y < gy * k * 0.6 || y > h - gy * k * 0.6 || q < gx * k * 0.6 || q > w - gx * k * 0.6) for (let c = 0; c < 3; c++) ring[c].push(d[(y * w + q) * 4 + c]);
  const ground = ring.map((v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 128) as Rgb, ink = rgbOf(i.color), far = (a: Rgb, r: number, g: number, b: number) => Math.hypot(a[0] - r, a[1] - g, a[2] - b);
  if (Math.hypot(ground[0] - ink[0], ground[1] - ink[1], ground[2] - ink[2]) < 40) return i;
  const mask = new Uint8Array(w * h);
  for (let n = 0; n < w * h; n++) mask[n] = far(ink, d[n * 4], d[n * 4 + 1], d[n * 4 + 2]) < far(ground, d[n * 4], d[n * 4 + 1], d[n * 4 + 2]) * 0.9 ? 1 : 0;
  if (i.role !== "logo") dropRunners(mask, w, h, gx * k, gy * k);
  // What belongs to the line above or below isn't part of these letters.
  if (!i.rotation) for (const o of all) if (o.id !== i.id && o.side === i.side && !o.rotation && o.role !== "logo" && Math.min(i.y + i.h, o.y + o.h) - Math.max(i.y, o.y) < i.h * 0.3) {
    const above = o.y < i.y, edge = Math.round(((above ? Math.max(i.y, o.y + o.h) : Math.min(i.y + i.h, o.y)) - i.y) * crop.h * k + gy * k);
    if (Math.min(i.x + i.w, o.x + o.w) > Math.max(i.x, o.x)) mask.fill(0, above ? 0 : Math.max(0, edge) * w, above ? Math.min(h, Math.max(0, edge)) * w : undefined);
  }
  // Curved lettering: how far its middle rises above its ends is measured on the letters, which are then set straight to compare them.
  let arc = i.arc ?? 0;
  const whole = mask.slice();
  // Taller first letters look like a curve; there only the reader can tell.
  if (i.role !== "logo" && [...i.seen].length > 4 && !(i.caps && !i.arc)) {
    const rise = riseOf(mask, w, h), min = arc ? 0.12 : 0.5;
    if (rise && Math.abs(rise.sag) > rise.tall * min) { arc = rise.sag / k / crop.h; straighten(mask, w, h, rise); } else if (rise) arc = 0;
  }
  const curved = arc ? { arc } : {};
  if (!arc && i.arc) { i = { ...i }; delete i.arc; }
  // Leaning letters are set upright, so they can be compared with upright fonts.
  const lean = i.leans && i.role !== "logo" ? leanOf(mask, w, h) : 0;
  if (lean) upright(mask, w, h, lean);
  const box = arc || lean ? inkBox(whole, w, h) : null, seen = squash(mask, w, h);
  if (!seen) return i;
  // The outer letters of an arch are tilted and make the line look taller than its letters: the upright ones in the middle tell.
  const over = arc ? Math.max(1, seen.box[3] / middleHeight(mask, w, seen.box)) : 1;
  seen.ratio *= over;
  const [l, t, mw, mh] = box ?? seen.box, next = { x: i.x + (l / k - gx) / crop.w, y: i.y + (t / k - gy) / crop.h, w: mw / k / crop.w, h: mh / k / crop.h };
  // A measured box far from the first one has caught something else: the first one stays.
  const near = Math.abs(next.w - i.w) < i.w * 0.25 && Math.abs(next.h - i.h) < i.h * 0.35, at = near ? next : { x: i.x, y: i.y, w: i.w, h: i.h };
  if (i.role === "logo" || !i.seen.trim() || !near) return { ...i, ...at, ...curved };

  // Letters with slabs are only compared with letters with slabs, and the other way round.
  const hint = fontByLabel(i.font), slab = (f: { label: string; category: string }) => f.category === "slab" || /slab|graduate|bevan/i.test(f.label), stencil = (f: { label: string }) => /stencil/i.test(f.label), plain = ["sport", "condensed", "tech"], kinds: string[] = hint ? [hint.category, ...(i.like ?? []).flatMap((f) => fontByLabel(f)?.category ?? [])] : plain, own = (f: { label: string }) => !!i.like?.includes(f.label);
  const pool = sure ? [] : DESIGN_FONTS.filter((f) => f === hint || own(f) || (stencil(f) === (!!hint && stencil(hint)) && (hint && slab(hint) ? slab(f) : !slab(f) && (kinds.includes(f.category) || (plain.includes(f.category) && !["script", "handwriting", "gothic"].includes(kinds[0]))))));
  let best = { score: -1, font: i.font };
  const kin: { font: string; score: number }[] = [];
  const t0 = sheet(900, 150);
  const set = (id: string, weight: number, line = 0) => {
    t0.x.clearRect(0, 0, 900, 150); t0.x.font = spec(id, weight, 80); t0.x.textBaseline = "alphabetic"; t0.x.lineJoin = "miter"; t0.x.lineWidth = line * 160; drawWords(t0.x, i.seen, i.caps, 20, 105, 80, (px) => spec(id, weight, px), !!line);
    const q = t0.x.getImageData(0, 0, 900, 150).data, m = new Uint8Array(900 * 150);
    for (let z = 0; z < m.length; z++) m[z] = q[z * 4 + 3] > 110 ? 1 : 0;
    const s = squash(m, 900, 150);
    return s && { ...s, m };
  };
  const written = (f: { category: string }) => ["script", "handwriting", "gothic"].includes(f.category);
  /** Narrower than the font: squeezed. Wider: spaced out, as a designer would. */
  const width = (f: (typeof DESIGN_FONTS)[number], weight: number) => {
    const s = set(f.id, weight), n = [...i.seen].length, by = s ? seen.ratio / s.ratio : 1;
    return !s || (by > 0.96 && by < 1.06) ? {} : by < 1 ? { squeeze: Math.max(written(f) ? 0.85 : 0.68, by) } : n > 1 && !written(f) ? { spacing: Math.min(0.3, ((by - 1) * s.box[2]) / (n - 1) / 80) } : {};
  };
  const draw = (id: string, weight: number) => { const s = set(id, weight); return s ? alike(seen.grid, s.grid) - Math.min(0.35, Math.abs(Math.log(s.ratio / seen.ratio)) * 0.3) : -1; };
  /** The font as bold as in the photo: one of its own weights, or its boldest with a line round the letters. Told by the width of the strokes beside the height, so narrow and wide letters are judged alike. */
  const w0 = w;
  const boldness = async (f: (typeof DESIGN_FONTS)[number]) => {
    const own = fontWeights(f.id).filter((w) => w >= 400), most = heaviest(f.id), want = strokeOf(mask, w0, seen.box) * over, off = (w: number, line = 0) => { const s = set(f.id, w, line); return s ? Math.abs(strokeOf(s.m, 900, s.box) * by - want) : 9; }, by = width(f, most).squeeze ?? 1;
    await Promise.all(own.map((w) => document.fonts.load(spec(f.id, w, 80), i.seen).catch(() => undefined)));
    let least = off(most) - 0.006, thick = 0, weight = 0;
    for (const w of own) if (w !== most) { const d = off(w); if (d < least) { least = d; weight = w; } }
    // A line would fill striped, open and written letters, and blur in a small photo only looks like boldness.
    if (!["script", "handwriting", "gothic", "stencil"].includes(f.category) && !/inline|outline|hairline|shadow|sketch|shade|monoton|mono?fett/i.test(f.label) && (seen.box[3] / k) > 16) for (const line of [0.01, 0.02, 0.03, 0.04, 0.05]) { const d = off(most, line); if (d < least) { least = d; thick = line; weight = 0; } }
    return { top: draw(f.id, weight || most), thick, weight };
  };
  for (let n = 0; n < pool.length; n += 24) {
    const some = pool.slice(n, n + 24);
    await Promise.all(some.map((f) => document.fonts.load(spec(f.id, heaviest(f.id), 80), i.seen).catch(() => undefined)));
    for (const f of some) { const score = draw(f.id, heaviest(f.id)); kin.push({ font: f.label, score }); if (score > best.score) best = { score, font: f.label }; }
  }
  // The reader tells the kind of letter (slab, stencil, rounded) better than shapes compared at this size: its font stays unless another is clearly closer.
  const named = hint ? await boldness(hint) : null;
  if (hint && named && best.score < named.top + (i.like?.length ? 0.3 : 0.15)) best = { score: named.top, font: hint.label };
  const font = best.score > 0.3 || best.font === hint?.label ? fontByLabel(best.font) : hint, { thick, weight } = font ? (font === hint ? named! : await boldness(font)) : { thick: 0, weight: 0 };
  const natural = LEAN[font?.label ?? ""] ?? 0, slant = !lean || !font || written(font) || lean - natural < 0.05 ? 0 : lean - natural;
  return { ...i, ...at, ...curved, ...(slant ? { slant } : {}), ...(font ? width(font, weight || heaviest(font.id)) : {}), ...(thick ? { thick } : {}), ...(weight ? { weight } : {}), font: font?.label ?? i.font, score: best.score, near: kin.sort((a, b) => b.score - a.score).slice(0, 24).map((n) => n.font) };
}
