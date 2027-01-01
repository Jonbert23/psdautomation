import type { CropRect } from "./crop";
import { DESIGN_FONTS } from "./design";
import type { GarmentProfile } from "./types";

/**
 * The design decisions a reel makes by itself, as a designer would: a font that suits the artwork, lettering that can
 * be read on what is printed behind it, and the shirt that goes with the layout.
 */

/* ---------- fonts ---------- */
/** Styles by the words in a template's name first, then by its group. Every font here reads well as a name and a number. */
const FONT_STYLES: [RegExp, string[]][] = [
  [/circuit|scope|\bhud\b|tech|cyber|pixel|hex/i, ["Orbitron", "Oxanium", "Audiowide", "Tektur", "Chakra Petch"]],
  [/grunge|splash|\bink\b|brush|graffiti|paint|texture/i, ["Protest Revolution", "Permanent Marker", "Knewave", "Protest Guerrilla"]],
  [/halftone|\bpop\b|comic/i, ["Bangers", "Bungee", "Lilita One", "Luckiest Guy"]],
  [/tribal|totem|glyph|ornament|kilim|mandala|\bgul\b/i, ["Germania One", "Skranji", "Protest Guerrilla"]],
  [/deco|art deco|skyline|throne/i, ["Righteous", "Staatliches", "Audiowide"]],
  [/armou?r|yoke|plate|shield|bulwark|camo|citadel/i, ["Black Ops One", "Saira Stencil", "Goldman", "Russo One"]],
  [/wave|flow|bloom|vine|organic|drip|marble|tide|\bwing/i, ["Fugaz One", "Righteous", "Contrail One"]],
  [/prism|facet|geometric|weave|cube/i, ["Russo One", "Goldman", "Tektur", "Oxanium"]],
  [/sash|split|stripe|diagonal|hoop|rush|chevron|streak/i, ["Racing Sans One", "Teko", "Contrail One", "Fugaz One"]],
  [/blade|claw|talon|shard|burst|bolt|strike|angle/i, ["Racing Sans One", "Squada One", "Russo One", "Contrail One"]],
];
const pickOf = <T,>(list: readonly T[], seed: string) => list[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];

/** The font (its label in the Studio) that suits a template; the same template always gets the same one. */
export function fontForTemplate(t: { id: string; name: string; group: string }): string {
  const style = FONT_STYLES.find(([re]) => re.test(t.name)) ?? FONT_STYLES.find(([re]) => re.test(t.group));
  return style ? pickOf(style[1], t.id) : "Racing Sans One";
}
export const fontByLabel = (label: string) => DESIGN_FONTS.find((f) => f.label.toLowerCase() === label.trim().toLowerCase());

/* ---------- colours that can be read ---------- */
export type Rgb = [number, number, number];
export const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const lum = ([r, g, b]: Rgb) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export function contrast(a: Rgb, b: Rgb): number { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** How well a colour stands out on the worst eighth of what is behind it. */
export function standsOut(ink: string, behind: readonly Rgb[]): number {
  if (!behind.length) return 21;
  const c = rgbOf(ink), all = behind.map((p) => contrast(c, p)).sort((a, b) => a - b);
  return all[Math.floor(all.length / 8)];
}
/** Whether a letter disappears although the word as a whole can be read. `strips`: what is behind the word, from left to right. */
export function losesALetter(ink: string, strips: readonly (readonly Rgb[])[]): boolean {
  const c = rgbOf(ink);
  return strips.some((s) => s.length > 0 && s.filter((p) => contrast(c, p) < 2).length > s.length * 0.3);
}
const HEX = /^#[0-9a-f]{6}$/i;
/** Below these, lettering starts to disappear: large numbers need less than names. */
export const READABLE = 3, READABLE_SMALL = 4.5;
/** Lettering in the colour pair the photo itself has: the kit's own look counts for more, as long as it can be read. */
export const READABLE_KIT = 3, READABLE_MARK = 2.4;
/**
 * The lettering colour for what is printed behind it: the design's own when it can be read, else the design colour
 * (or black or white) that stands out best. On a busy background it also gets an outline.
 */
export function readableInk(now: string, behind: readonly Rgb[], palette: readonly string[], need = READABLE_SMALL): { color: string; outline: string | null } {
  if (HEX.test(now) && standsOut(now, behind) >= need) return { color: now, outline: null };
  const own = palette.filter((c) => HEX.test(c)).map((c) => c.toLowerCase()), all = [...new Set([...own, "#ffffff", "#111111"])];
  // Past 9:1 more contrast isn't seen; there the design's own colour is the better choice.
  const score = (c: string) => Math.min(9, standsOut(c, behind)) * (own.includes(c) ? 1.2 : 1);
  const best = all.reduce((a, b) => (score(b) > score(a) ? b : a));
  if (standsOut(best, behind) >= need) return { color: best, outline: null };
  const middle = (c: string) => { const s = behind.map((p) => contrast(rgbOf(c), p)).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  // The design's colour stays if most of it can be read: the outline does the rest.
  const color = HEX.test(now) && middle(now) >= need ? now : [...own, "#ffffff", "#111111"].reduce((a, b) => (Math.min(9, middle(b)) > Math.min(9, middle(a)) * 1.2 ? b : a));
  return { color, outline: outlineFor(color, own) };
}
/** An outline that separates the lettering from anything: the design colour furthest from it, else black or white. */
export function outlineFor(ink: string, palette: readonly string[]): string {
  const c = rgbOf(ink), far = palette.filter((p) => HEX.test(p) && contrast(c, rgbOf(p)) >= 7);
  return far[0] ?? (contrast(c, [17, 17, 17]) > contrast(c, [255, 255, 255]) ? "#111111" : "#ffffff");
}

/* ---------- layouts ---------- */
/** The order fields a layout has for the player's name and number. */
export function layoutFields(p: Pick<GarmentProfile, "attributes">): { name: string | null; number: string | null } {
  const list = [...p.attributes].sort((a, b) => a.sortOrder - b.sortOrder), is = (re: RegExp) => list.find((a) => re.test(a.key))?.key ?? null;
  return { name: is(/^name$/i) ?? is(/name/i), number: list.find((a) => a.type === "number")?.key ?? is(/^number$/i) ?? is(/back.*number/i) ?? is(/number/i) };
}
/** "" when a reel can be recorded with the layout, else what it still needs. */
export function layoutProblem(p: GarmentProfile): string {
  const on = p.parts.filter((x) => x.enabled).map((x) => x.name.toLowerCase()), f = layoutFields(p);
  if (!on.some((x) => x.includes("front")) || !on.some((x) => x.includes("back"))) return "needs a front and a back";
  if (!f.name || !f.number) return "needs Name and Number fields";
  if (!p.sizes.some((s) => s.enabled) || !p.presetAssignments.length) return "needs its sizes and preset files";
  return "";
}
/** The 3D shirt for a layout: long sleeves and raglan have their own, the rest wear the usual one. */
export function shirtFor(layout: string, usual: string): string {
  if (/long\s?sleeve/i.test(layout)) return "long-sleeve";
  if (/raglan/i.test(layout)) return "raglan-tee";
  return usual === "long-sleeve" ? "chinese-collar" : usual;
}

/* ---------- a design made from a photo ---------- */
export type PhotoView = "front" | "back" | "sleeve";
export const PHOTO_VIEWS: { id: PhotoView; label: string }[] = [{ id: "front", label: "Front" }, { id: "back", label: "Back" }, { id: "sleeve", label: "Sleeve" }];
export type ItemRole = "team" | "tagline" | "name" | "number" | "text" | "logo";
/** One text or logo seen in the photo. The box is where its ink is, as fractions of the panel. */
export interface PhotoItem {
  id: string;
  role: ItemRole;
  /** The panel; the sleeves are the wearer's left and right. */
  side: "front" | "back" | "left" | "right";
  /** The words in the photo (used to find the font). */
  seen: string;
  /** For a logo: which one goes there ("left", "right", "none"; empty follows its place). What the reel prints there; team, tagline, name and number take the reel's own words instead. */
  text: string;
  x: number; y: number; w: number; h: number;
  /** Degrees, clockwise. */
  rotation: number;
  color: string;
  /** A Studio font's label. */
  font: string;
  /** A line bent over an arch: how much higher its middle is than its ends, as a share of the height (below zero: a smile). */
  arc?: number;
  /** The photo's letters are bolder than the font: a line of their own colour round them, as a share of their size. */
  thick?: number;
  /** The weight of the font that is closest to the photo's letters; empty: its boldest. */
  weight?: number;
  /** Large first letters with small capitals: how tall those are beside the first letter. */
  caps?: number;
  /** A thin line in another colour round the letters. */
  edge?: string;
  /** The letters lean to the right. */
  leans?: boolean;
  /** How much they lean, how narrow they are beside the font's own letters, and the extra space between them (em). */
  slant?: number;
  squeeze?: number;
  spacing?: number;
  /** Studio fonts the reader found closest, best first. */
  like?: string[];
  /** On a sleeve: seen from the front or from the back. There w and h are shares of the marked front. */
  facing?: "front" | "back";
  /** The logo stands on a filled shield or patch. */
  badge?: boolean;
}
/** Small shapes around the lettering that go with it: a row of stars, or the filled patch behind small words. */
export interface PhotoMark { kind: "stars" | "patch"; side: "front" | "back"; x: number; y: number; w: number; h: number; count: number; color: string; border: string | null }
export interface PhotoArt { file: string; colours: { name: string; hex: string }[]; style: "geometric" | "organic" | "mixed" }
export interface ReelPhoto {
  file: string; name: string; w: number; h: number;
  crops: Partial<Record<PhotoView, CropRect>>;
  /** The flat design made from each crop. */
  art: Partial<Record<PhotoView, PhotoArt>>;
  items: PhotoItem[];
  marks?: PhotoMark[];
  collar?: string | null;
  /** The colour the kit's main colour should become, picked before the design's own colours are known. */
  paint?: string | null;
  /** The photo has been read for its texts and logos. */
  read: boolean;
}
/** Which of the reel's two logos a logo spot gets. */
export const logoFor = (i: PhotoItem): "left" | "right" | "none" => (i.text === "left" || i.text === "right" || i.text === "none" ? i.text : i.x + i.w / 2 < 0.5 ? "left" : "right");
/** How much taller and how wide an item may get before it touches its neighbours, and how far it steps down to stay clear of the line above. `tall`: what its own proportions ask for. */
export function roomFor(i: PhotoItem, items: readonly PhotoItem[], tall: number): { grow: number; most: number; down: number } {
  let grow = tall, most = 1, down = 0;
  const cx = i.x + i.w / 2, cy = i.y + i.h / 2;
  for (const o of items) {
    if (o.id === i.id || o.side !== i.side || (o.role === "logo" && logoFor(o) === "none")) continue;
    const dx = Math.abs(o.x + o.w / 2 - cx), dy = Math.abs(o.y + o.h / 2 - cy);
    if (dy < ((i.h + o.h) / 2) * 0.8) most = Math.min(most, 2 * (dx - o.w / 2 - 0.02));
    else if (dx < (i.w + o.w) / 2) {
      grow = Math.min(grow, (dy * 0.9) / ((i.h + o.h) / 2));
      // Lines that touch in the photo would hide each other with other words.
      if (o.role !== "logo" && o.y + o.h / 2 < cy) down = Math.max(down, ((i.h + o.h) / 2) * 1.12 - dy);
    }
  }
  return { grow: Math.max(1, grow), most: Math.max(i.w * 0.85, most), down };
}
export const itemWords = (i: PhotoItem, b: { team: string; tagline: string; players: { name: string; number: string }[] }) =>
  i.role === "team" ? b.team : i.role === "tagline" ? b.tagline : i.role === "name" ? b.players[0]?.name ?? "" : i.role === "number" ? b.players[0]?.number ?? "" : i.text;

const num = (v: unknown, a: number, b: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const words = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").slice(0, max) : "");
const FILE = /^(photo|art)-[a-z0-9]+\.(png|jpg|webp)$/;
export function cleanPhoto(x: unknown): ReelPhoto | null {
  const p = (x && typeof x === "object" ? x : null) as Partial<ReelPhoto> | null;
  if (!p || !FILE.test(p.file ?? "")) return null;
  const w = Math.round(num(p.w, 1, 20000, 1)), h = Math.round(num(p.h, 1, 20000, 1)), crops: ReelPhoto["crops"] = {}, art: ReelPhoto["art"] = {};
  for (const { id } of PHOTO_VIEWS) {
    const c = p.crops?.[id], a = p.art?.[id];
    if (c) { const cw = Math.round(num(c.w, 1, w, w)), ch = Math.round(num(c.h, 1, h, h)); crops[id] = { x: Math.round(num(c.x, 0, w - cw, 0)), y: Math.round(num(c.y, 0, h - ch, 0)), w: cw, h: ch }; }
    if (a && FILE.test(a.file ?? "")) art[id] = { file: a.file, style: a.style === "geometric" || a.style === "organic" ? a.style : "mixed", colours: (Array.isArray(a.colours) ? a.colours : []).filter((q) => HEX.test(q?.hex ?? "")).slice(0, 10).map((q) => ({ name: words(q.name, 24) || q.hex, hex: q.hex.toLowerCase() })) };
  }
  const roles: ItemRole[] = ["team", "tagline", "name", "number", "text", "logo"];
  const items = (Array.isArray(p.items) ? p.items : []).slice(0, 26).map((i, n): PhotoItem => {
    const iw = num(i?.w, 0.01, 1, 0.2), ih = num(i?.h, 0.005, 1, 0.05);
    return { id: /^[a-z0-9]{1,12}$/.test(i?.id ?? "") ? i.id : `i${n}`, role: roles.includes(i?.role) ? i.role : "text", side: i?.side === "back" || i?.side === "left" || i?.side === "right" ? i.side : "front", seen: words(i?.seen, 40), text: words(i?.text, 40), x: num(i?.x, -0.2, 1.2 - iw, 0.4), y: num(i?.y, -0.2, 1.2 - ih, 0.4), w: iw, h: ih, rotation: num(i?.rotation, -180, 180, 0), color: HEX.test(i?.color ?? "") ? i.color.toLowerCase() : "#ffffff", font: fontByLabel(words(i?.font, 60))?.label ?? "Anton",
      ...(typeof i?.arc === "number" && Math.abs(i.arc) > 0.002 ? { arc: num(i.arc, -0.2, 0.2, 0) } : {}), ...(i?.facing === "back" || i?.facing === "front" ? { facing: i.facing } : {}), ...(typeof i?.thick === "number" && i.thick > 0 ? { thick: num(i.thick, 0, 0.08, 0) } : {}), ...(typeof i?.weight === "number" ? { weight: Math.round(num(i.weight, 100, 900, 700) / 100) * 100 } : {}), ...(typeof i?.caps === "number" && i.caps > 0 ? { caps: num(i.caps, 0.5, 0.95, 0.78) } : {}), ...(HEX.test(i?.edge ?? "") ? { edge: i!.edge!.toLowerCase() } : {}), ...(Array.isArray(i?.like) && i.like.length ? { like: i.like.slice(0, 3).flatMap((f) => fontByLabel(words(f, 60))?.label ?? []) } : {}), ...(i?.leans === true ? { leans: true } : {}), ...(typeof i?.slant === "number" && i.slant > 0 ? { slant: num(i.slant, 0, 0.5, 0) } : {}), ...(typeof i?.squeeze === "number" && i.squeeze < 1 ? { squeeze: num(i.squeeze, 0.6, 1, 1) } : {}), ...(typeof i?.spacing === "number" && i.spacing > 0 ? { spacing: num(i.spacing, 0, 0.4, 0) } : {}), ...(i?.badge === true ? { badge: true } : {}) };
  });
  const colour = (v: unknown) => (HEX.test(String(v ?? "")) ? String(v).toLowerCase() : null);
  const marks = (Array.isArray(p.marks) ? p.marks : []).slice(0, 10).map((m): PhotoMark => {
    const mw = num(m?.w, 0.01, 1, 0.1), mh = num(m?.h, 0.005, 1, 0.03);
    return { kind: m?.kind === "patch" ? "patch" : "stars", side: m?.side === "back" ? "back" : "front", x: num(m?.x, 0, 1 - mw, 0), y: num(m?.y, 0, 1 - mh, 0), w: mw, h: mh, count: Math.round(num(m?.count, 1, 9, 1)), color: colour(m?.color) ?? "#111111", border: colour(m?.border) };
  });
  return { file: p.file!, name: words(p.name, 80), w, h, crops, art, items, marks, collar: colour(p.collar), paint: colour(p.paint), read: p.read === true };
}
/** What a photo reel still needs, in plain words. */
export function photoProblem(p: ReelPhoto | null): string | null {
  if (!p) return "Add a photo of the jersey first.";
  if (!p.crops.front) return "Mark the front of the jersey in the photo.";
  const left = PHOTO_VIEWS.filter((v) => p.crops[v.id] && !p.art[v.id]);
  if (left.length) return `Make the flat design first (${left.map((v) => v.label.toLowerCase()).join(", ")}).`;
  return null;
}
