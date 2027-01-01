import { fontFamily, textLayer, type TextLayer } from "@shared/design";
import { boxToPanel, changedColour, ends, far, fromPanel, isBody, mainColour, nearestOf, placeItem, strength } from "@shared/photoFit";
import { isLarge } from "./reelLettering";
import { contrast, logoFor, readableInk, rgbOf, READABLE_MARK as READABLE, type PhotoItem, type PhotoView, type ReelPhoto, type Rgb } from "@shared/reelDesign";

/** The flat design of a photo, laid on the print panel so that the 3D shirt looks like the photo; and logos in the kit's colours. */

type Pic = HTMLImageElement | HTMLCanvasElement;
const wide = (p: Pic) => ("naturalWidth" in p ? p.naturalWidth || 900 : p.width), high = (p: Pic) => ("naturalHeight" in p ? p.naturalHeight || 900 : p.height);
const sheet = (w: number, h: number) => { const c = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }); return { c, x: c.getContext("2d", { willReadFrequently: true })! }; };
const pixels = (p: Pic, w: number, h: number) => { const { x } = sheet(w, h); x.imageSmoothingQuality = "high"; x.drawImage(p, 0, 0, Math.round(w), Math.round(h)); return x.getImageData(0, 0, Math.round(w), Math.round(h)); };
const hexOf = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

export interface KitColour { hex: string; share: number }
/** Sorts pixels to the closest of a few colours; far ones belong to none. */
function groups(d: Uint8ClampedArray, palette: readonly Rgb[]) {
  const own = new Int8Array(d.length / 4).fill(-1), sum = palette.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < own.length; i++) {
    let best = 90;
    for (let k = 0; k < palette.length; k++) { const q = palette[k], s = Math.hypot(d[i * 4] - q[0], d[i * 4 + 1] - q[1], d[i * 4 + 2] - q[2]); if (s < best) { best = s; own[i] = k; } }
    if (own[i] >= 0) { const s = sum[own[i]]; s[0] += d[i * 4]; s[1] += d[i * 4 + 1]; s[2] += d[i * 4 + 2]; s[3]++; }
  }
  return { own, mean: sum.map((s): Rgb | null => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : null)), share: sum.map((s) => s[3] / own.length) };
}
/** The colours really in the front's design, with how much of it each one covers. */
export function kitColours(front: Pic, named: readonly { hex: string }[]): KitColour[] {
  const g = groups(pixels(front, 150, 220).data, named.map((c) => rgbOf(c.hex))), out: KitColour[] = [];
  g.mean.forEach((m, k) => { if (m && g.share[k] > 0.004 && !out.some((o) => far(rgbOf(o.hex), m) < 14)) out.push({ hex: hexOf(m), share: g.share[k] }); });
  return out.sort((a, b) => b.share - a.share);
}
/** The change picked for this kit: exact, or "the main colour becomes…". */
export const changeOf = (color: { from: string; to: string } | null, paint: string | null | undefined, kit: readonly KitColour[]) => {
  if (color) return { from: nearestOf(color.from, kit.map((k) => k.hex), 60) ?? color.from, to: color.to };
  const from = paint ? mainColour(kit) : null;
  return from && paint && from !== paint ? { from, to: paint } : null;
};

/** The redraw is never exactly on the photo: finds how it has to be moved and stretched to lie on it. */
function lieOn(photo: Pic, art: Pic, p: ReelPhoto, side: "front" | "back"): { sx: number; sy: number; ty: number } {
  const W = 48, H = 72, c = p.crops[side]!, cut = sheet(W, H), none = { sx: 1, sy: 1, ty: 0 };
  cut.x.imageSmoothingQuality = "high"; cut.x.drawImage(photo, c.x, c.y, c.w, c.h, 0, 0, W, H);
  const a = cut.x.getImageData(0, 0, W, H).data, b = pixels(art, W, H).data, use: number[] = [];
  // Lettering and logos are gone from the design, and the corners of the photo show what is around the shirt.
  for (let y = 3; y < H - 3; y++) for (let x = 6; x < W - 6; x++) if (!p.items.some((i) => i.side === side && (x + 0.5) / W > i.x - 0.02 && (x + 0.5) / W < i.x + i.w + 0.02 && (y + 0.5) / H > i.y - 0.02 && (y + 0.5) / H < i.y + i.h + 0.02)) use.push(y * W + x);
  const cost = (m: typeof none) => {
    let s = 0;
    for (const n of use) {
      const x = Math.floor((0.5 + (((n % W) + 0.5) / W - 0.5) * m.sx) * W), y = Math.floor(((((n / W) | 0) + 0.5) / H * m.sy + m.ty) * H), q = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4;
      s += Math.min(120, Math.abs(a[n * 4] - b[q]) + Math.abs(a[n * 4 + 1] - b[q + 1]) + Math.abs(a[n * 4 + 2] - b[q + 2]));
    }
    return s + use.length * 6 * (Math.abs(m.sx - 1) + Math.abs(m.sy - 1) + Math.abs(m.ty));
  };
  let best = none, low = cost(none) * 0.96;
  if (use.length < 300) return none;
  for (let sx = 0.88; sx < 1.13; sx += 0.03) for (let sy = 0.9; sy < 1.11; sy += 0.02) for (let ty = -0.08; ty < 0.081; ty += 0.01) { const m = { sx, sy, ty }, s = cost(m); if (s < low) { low = s; best = m; } }
  return best;
}

/** The colour change on a finished panel picture (for the preview; in the reel the shapes themselves change). */
export function repaint(c: HTMLCanvasElement, change: { from: string; to: string } | null, kit: readonly KitColour[]): HTMLCanvasElement {
  if (!change) return c;
  const x = c.getContext("2d", { willReadFrequently: true })!, img = x.getImageData(0, 0, c.width, c.height), list = [change.from, ...kit.map((k) => k.hex).filter((h) => h !== change.from)].map(rgbOf), { own } = groups(img.data, list), a = list[0], b = rgbOf(change.to);
  for (let i = 0; i < own.length; i++) if (own[i] === 0) for (let n = 0; n < 3; n++) img.data[i * 4 + n] += b[n] - a[n];
  x.putImageData(img, 0, 0);
  return c;
}

const star = (x: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.4 : 1; x.lineTo(cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry); } x.closePath(); x.fill(); };

/** One view's design as its print panel gets it. `kit`: the front's colours, which the other pieces take over. */
export function panelArt(o: { view: PhotoView; art: Pic; photo: Pic; p: ReelPhoto; aspect: number; kit: readonly KitColour[]; width?: number }): HTMLCanvasElement {
  const body = o.view !== "sleeve" ? o.view : null, w = o.width ?? Math.min(1400, Math.max(900, wide(o.art))), h = Math.round(w / o.aspect), { c, x } = sheet(w, h);
  if (!body) {
    // Half a sleeve is seen in a photo, so a design of flat shapes is drawn out over the whole piece, cuff at the bottom. A textured one only a little.
    const wants = o.aspect / (wide(o.art) / high(o.art)), flat = groups(pixels(o.art, 120, 180).data, o.kit.map((k) => rgbOf(k.hex))).share.reduce((a, b) => a + b, 0) > 0.85, part = wants <= 1 ? 1 : flat ? 1 : Math.min(1, 1.5 / wants);
    x.imageSmoothingQuality = "high"; x.drawImage(o.art, 0, high(o.art) * (1 - part), wide(o.art), high(o.art) * part, 0, 0, w, h);
  }
  else {
    const m = lieOn(o.photo, o.art, o.p, body), sw = Math.min(1600, wide(o.art)), sh = Math.round((sw * high(o.art)) / wide(o.art)), s = pixels(o.art, sw, sh).data, out = x.createImageData(w, h), d = out.data;
    const at = (v: number, n: number) => Math.min(n - 1.001, Math.max(0, v * n - 0.5));
    const X = Array.from({ length: w }, (_, i) => at(fromPanel(body, (i + 0.5) / w, 0.5, m.sx)[0], sw)), Y = Array.from({ length: h }, (_, i) => at(fromPanel(body, 0.5, (i + 0.5) / h)[1] * m.sy + m.ty, sh));
    for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < w; i++, n += 4) {
      const x0 = X[i] | 0, y0 = Y[j] | 0, fx = X[i] - x0, fy = Y[j] - y0, q = (y0 * sw + x0) * 4, r = q + sw * 4;
      for (let k = 0; k < 3; k++) d[n + k] = (s[q + k] * (1 - fx) + s[q + 4 + k] * fx) * (1 - fy) + (s[r + k] * (1 - fx) + s[r + 4 + k] * fx) * fy;
      d[n + 3] = 255;
    }
    x.putImageData(out, 0, 0);
  }
  if (o.view !== "front" && o.kit.length) {
    // Each piece is drawn by itself, so its red is never quite the front's red: it takes the front's.
    const img = x.getImageData(0, 0, w, h), d = img.data, to = o.kit.map((k) => rgbOf(k.hex)), g = groups(d, to);
    const move = to.map((t, k) => (g.mean[k] && g.share[k] > 0.01 ? t.map((v, n) => v - g.mean[k]![n]) : [0, 0, 0]));
    for (let i = 0; i < g.own.length; i++) if (g.own[i] >= 0) for (let n = 0; n < 3; n++) d[i * 4 + n] += move[g.own[i]][n];
    x.putImageData(img, 0, 0);
  }
  if (body) for (const m of [...(o.p.marks ?? [])].sort((a, b) => (a.kind === "patch" ? 0 : 1) - (b.kind === "patch" ? 0 : 1))) {
    if (m.side !== body) continue;
    const b = boxToPanel(body, m), px = { x: b.x * w, y: b.y * h, w: b.w * w, h: b.h * h }, kit = o.kit.map((k) => k.hex), mine = kit.find((k) => far(rgbOf(k), rgbOf(m.color)) < 60) ?? m.color;
    // Already in the design: a second one would never lie exactly on it.
    const d = x.getImageData(Math.max(0, px.x), Math.max(0, px.y), Math.max(1, px.w), Math.max(1, px.h)).data;
    let same = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.hypot(d[i] - rgbOf(m.color)[0], d[i + 1] - rgbOf(m.color)[1], d[i + 2] - rgbOf(m.color)[2]) < 70) same++;
    if (same / (d.length / 4) > (m.kind === "patch" ? 0.45 : 0.12)) continue;
    if (m.kind === "patch") {
      const line = Math.max(2, px.h * 0.035), r = px.h * 0.06;
      x.fillStyle = m.border ? kit.find((k) => far(rgbOf(k), rgbOf(m.border!)) < 60) ?? m.border : mine; x.beginPath(); x.roundRect(px.x, px.y, px.w, px.h, r); x.fill();
      x.fillStyle = mine; x.beginPath(); x.roundRect(px.x + line, px.y + line, px.w - line * 2, px.h - line * 2, r * 0.7); x.fill();
    } else {
      const ry = px.h * 0.53, rx = Math.min((ry * m.h * o.p.crops[body]!.h * b.w * w) / (m.w * o.p.crops[body]!.w * px.h), (px.w / m.count) * 0.55), step = m.count > 1 ? (px.w - rx * 2) / (m.count - 1) : 0;
      x.fillStyle = mine;
      for (let i = 0; i < m.count; i++) star(x, m.count > 1 ? px.x + rx + step * i : px.x + px.w / 2, px.y + px.h * 0.53, rx, ry);
    }
  }
  return c;
}

/** The photo's items on their panels, in the kit's new colours. `quick`: the ones the video passes over faster. */
export function placedItems(p: ReelPhoto, model: string, aspects: Record<PhotoItem["side"], number>, change: { from: string; to: string } | null, kit: readonly KitColour[]): (PhotoItem & { fit: true; quick?: 1 })[] {
  const palette = kit.map((k) => k.hex), firsts = new Set<string>();
  let logos = 0;
  return p.items.filter((i) => isBody(i.side) ? !!p.crops[i.side] : !!aspects[i.side]).map((i) => {
    const first = i.role === "logo" ? logoFor(i) === "none" || (isBody(i.side) && ++logos <= 2) : !firsts.has(i.side) && !!firsts.add(i.side);
    return { ...placeItem(i, p, model, aspects[i.side]), color: changedColour(i.color, change, palette), ...(i.edge ? { edge: changedColour(i.edge, change, palette) } : {}), fit: true as const, ...(first || i.role === "name" || i.role === "number" ? {} : { quick: 1 as const }) };
  });
}

/** A line bent over an arch (a smile below zero), one layer per letter. `height`: its rise as a share of the panel's height, 0 for a straight line. `caps`: small capitals of that height after each large letter. */
export function bentLine(line: TextLayer, height: number, aspect: number, id: string, caps = 0): TextLayer[] {
  const H = 2000, PW = H * aspect, size = line.h * H, x = document.createElement("canvas").getContext("2d")!, text = line.uppercase ? line.text.toUpperCase() : line.text, chars = [...text];
  const set = (px: number) => { x.font = `${line.weight} ${px}px "${fontFamily(line.font)}"`; (x as unknown as { letterSpacing: string }).letterSpacing = `${line.letterSpacing * size}px`; };
  // The case as it was typed tells which letters are large.
  const share = caps ? [...line.text].map((ch) => (isLarge(ch) ? 1 : caps)) : chars.map(() => 1), narrow = line.squeeze ?? 1, wide = share.map((k, n) => { set(size * k); return x.measureText(chars[n]).width * narrow; });
  set(size);
  const box = x.measureText("H"), base = (((box.fontBoundingBoxAscent ?? size * 0.8) - (box.fontBoundingBoxDescent ?? size * 0.2)) / 2);
  const upTo = (n: number) => (caps ? wide.slice(0, n).reduce((a, v) => a + v, 0) : x.measureText(chars.slice(0, n).join("")).width * narrow), gap = line.letterSpacing * size * narrow, total = upTo(chars.length) - gap, way = height < 0 ? -1 : 1;
  const sag = Math.max(0.001, Math.abs(height) * H), half = total / 2, R = (half * half + sag * sag) / (2 * sag), cx = (line.x + line.w / 2) * PW, top = (line.y + line.h / 2) * H;
  return chars.flatMap((ch, n) => {
    if (ch === " ") return [];
    const k = share[n], own = wide[n] - gap, a = (upTo(n) + own / 2 - half) / R, w = (own + size * 0.5) / PW, drop = base * (1 - k), px = cx + R * Math.sin(a) - drop * (Math.sin(way * a) + (line.slant ?? 0)), py = top + way * R * (1 - Math.cos(a)) + drop * Math.cos(a);
    return [{ ...textLayer({ ...line, name: ch, text: ch, letterSpacing: 0, h: line.h * k, strokeWidth: line.strokeWidth / k, w, x: px / PW - w / 2, y: py / H - (line.h * k) / 2, rotation: (way * a * 180) / Math.PI, shrinkToFit: false }), id: `${id}_${n}` }];
  });
}

/** What lies under the letters themselves, along their curve; not what lies under the box round it. */
export function under({ c, x }: { c: HTMLCanvasElement; x: CanvasRenderingContext2D }, i: Pick<PhotoItem, "x" | "y" | "w" | "h" | "arc">, by = 0): Rgb[] {
  const d = x.getImageData(0, 0, c.width, c.height).data, arc = i.arc ?? 0, tall = Math.max(i.h - Math.abs(arc), i.h * 0.25), out: Rgb[] = [];
  for (let n = 0; n <= 100; n++) for (let m = 0; m <= 8; m++) {
    const t = n / 50 - 1, px = Math.floor((i.x + (i.w * n) / 100) * c.width), py = Math.floor((i.y + by + (arc >= 0 ? arc * t * t : -arc * (1 - t * t)) + (tall * m) / 8) * c.height), q = (py * c.width + px) * 4;
    if (px >= 0 && py >= 0 && px < c.width && py < c.height) out.push([d[q], d[q + 1], d[q + 2]]);
  }
  return out;
}
/** The redraw is never exactly the photo: a line that would touch a shape in its own colour moves a little up or down until it stands clear, as a designer would place it. */
export function settle(s: { c: HTMLCanvasElement; x: CanvasRenderingContext2D }, i: PhotoItem): PhotoItem {
  if (i.rotation || i.role === "logo") return i;
  const ink = rgbOf(i.color), pad = i.h * 0.12, room = { ...i, y: i.y - pad, h: i.h + pad * 2 }, clash = (by: number) => { const u = under(s, room, by); return u.length ? u.filter((q) => Math.hypot(q[0] - ink[0], q[1] - ink[1], q[2] - ink[2]) < 60).length / u.length : 1; };
  const now = clash(0);
  // Mostly on its own colour already: moving it won't help, another colour will.
  if (now < 0.01 || now > 0.5) return i;
  let best = 0, least = now;
  for (let n = 1; n <= 12; n++) for (const by of [-n / 400, n / 400]) { const v = clash(by); if (v < least - 0.01) { least = v; best = by; } }
  return best ? { ...i, y: i.y + best } : i;
}

const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
/** One of SHUZEE's own logos in the kit's colours: its strong colour becomes the kit's, its dark parts stay dark wherever that can be seen. */
export async function kitLogo(src: string, on: readonly Rgb[], colour: string, kit: readonly string[]): Promise<HTMLCanvasElement> {
  const img = await load(src), k = 900 / Math.max(wide(img), high(img)), { c, x } = sheet(wide(img) * k, high(img) * k);
  x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
  const all = x.getImageData(0, 0, c.width, c.height), d = all.data, strong = (i: number) => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
  let solid = 0, vivid = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { solid++; if (strong(i) > 90) vivid++; }
  const two = vivid > solid * 0.02, seen = (hex: string, need: number) => !on.length || readableInk(hex, on, [], need).color === hex;
  const plain = two ? (seen("#17171a", READABLE) ? null : rgbOf(readableInk("#17171a", on, kit, READABLE).color)) : rgbOf(readableInk(colour, on, kit, READABLE).color);
  const vividOf = [colour, ...kit].filter((h) => strength(h) > 0.45 && seen(h, 1.9)).sort((a, b) => strength(b) - strength(a))[0], accent = vividOf ? rgbOf(vividOf) : null;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const t = two ? Math.min(1, Math.max(0, (strong(i) - 20) / 70)) : 0, shade = Math.min(1.15, Math.max(d[i], d[i + 1], d[i + 2]) / 215);
    for (let n = 0; n < 3; n++) { const a = plain ? plain[n] : d[i + n], b = accent ? Math.min(255, accent[n] * shade) : d[i + n]; d[i + n] = a * (1 - t) + b * t; }
  }
  x.putImageData(all, 0, 0);
  return c;
}
/** A mark on a filled shield, for the places where the photo has a badge. */
export function badgeOf(mark: HTMLCanvasElement, dark: string, light: string, ring: string): HTMLCanvasElement {
  const { c, x } = sheet(700, 860), shape = (m: number) => { x.beginPath(); x.moveTo(60 + m, 40 + m); x.lineTo(350, 10 + m); x.lineTo(640 - m, 40 + m); x.lineTo(665 - m, 110 + m); x.lineTo(665 - m, 600); x.quadraticCurveTo(640 - m, 760 - m, 350, 850 - m * 1.2); x.quadraticCurveTo(60 + m, 760 - m, 35 + m, 600); x.lineTo(35 + m, 110 + m); x.closePath(); x.fill(); };
  x.fillStyle = ring; shape(0); x.fillStyle = dark; shape(22);
  const k = Math.min(430 / mark.width, 520 / mark.height);
  x.drawImage(mark, 350 - (mark.width * k) / 2, 370 - (mark.height * k) / 2, mark.width * k, mark.height * k);
  x.fillStyle = light; for (const q of [-90, 0, 90]) star(x, 350 + q, q ? 690 : 712, 30, 30);
  return c;
}
/** The logo as it is uploaded for a place: SHUZEE's own in the kit's colours, another one as it is. */
export async function logoPicture(src: string, standard: boolean, i: PhotoItem, on: readonly Rgb[], kit: readonly string[]): Promise<string | null> {
  if (!standard) return null;
  if (!i.badge || isBody(i.side)) return (await kitLogo(src, on, i.color, kit)).toDataURL("image/png");
  const { dark, light } = ends(kit), ring = kit.filter((c) => contrast(rgbOf(c), rgbOf(dark)) > 2.5 && c !== light)[0] ?? light;
  return badgeOf(await kitLogo(src, [rgbOf(dark)], light, [light]), dark, light, ring).toDataURL("image/png");
}
