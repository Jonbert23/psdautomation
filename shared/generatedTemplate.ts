import type { DesignTemplate } from "./designTemplates";
import type { ReviewItem } from "./review";
import { designToTemplate, planTemplateLayers, type TemplateLayerPlan } from "./vectorImport/toLibrary";
import type { ArtGroup, DesignPart, Extraction } from "./vectorImport/extract";
import { colourName } from "./vectorImport/styleName";
import { categoryOf, type TemplateCategory } from "./templateCategories";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};

/** A path's bounds from the numbers in its data, as fractions of the artboard. */
function boxOf(d: string, vw: number, vh: number) {
  const n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? [];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < n.length; i += 2) {
    x0 = Math.min(x0, n[i]);
    x1 = Math.max(x1, n[i]);
    y0 = Math.min(y0, n[i + 1]);
    y1 = Math.max(y1, n[i + 1]);
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: x0 / vw, y: y0 / vh, w: Math.max(0, x1 - x0) / vw, h: Math.max(0, y1 - y0) / vh };
}

/** Most layers a generated template gets; past this, the smallest colours share a layer. */
export const MAX_GENERATED_LAYERS = 24;

/**
 * The design's layers: one per colour, named after it ("Navy", "Gold"), bottom first. A colour is split into
 * "Navy (2)" only where another colour is drawn over part of it in between, so the stack paints as the design does.
 */
export function generatedLayers(art: { vw: number; vh: number; groups: ArtGroup[] }): TemplateLayerPlan[] {
  const names = new Map<string, string>();
  const nameOf = (hex: string) => {
    let n = names.get(hex);
    if (!n) {
      const base = colourName(hex);
      const taken = [...names.values()].filter((v) => v === base || v.startsWith(`${base} `)).length;
      n = taken ? `${base} ${taken + 1}` : base;
      names.set(hex, n);
    }
    return n;
  };
  const parts = (groups: ArtGroup[], key: (g: ArtGroup) => string): DesignPart[] => groups.map((g) => ({ owner: key(g), groups: [g], box: boxOf(g.d, art.vw, art.vh) }));
  const card = (owner: string | null) => ({ key: owner ?? "", name: nameOf(owner ?? "#000000") });
  let plan = planTemplateLayers(parts(art.groups, (g) => g.color.toLowerCase()), card);
  if (plan.length > MAX_GENERATED_LAYERS) {
    // Too many to edit comfortably: the main colours keep their own layers, the rest go into "Details".
    const area = new Map<string, number>();
    for (const g of art.groups) area.set(g.color.toLowerCase(), (area.get(g.color.toLowerCase()) ?? 0) + areaOf(g.d));
    const keep = new Set([...area].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c));
    names.set("details", "Details");
    plan = planTemplateLayers(parts(art.groups, (g) => (keep.has(g.color.toLowerCase()) ? g.color.toLowerCase() : "details")), (o) => ({ key: o ?? "", name: o === "details" ? "Details" : nameOf(o ?? "#000000") }));
    // Still split up by the stacking: merge neighbours from the top until it fits (the top ones are the details).
    while (plan.length > MAX_GENERATED_LAYERS) {
      const last = plan.pop()!;
      plan[plan.length - 1] = { name: plan[plan.length - 1].name.startsWith("Details") ? plan[plan.length - 1].name : "Details", groups: [...plan[plan.length - 1].groups, ...last.groups] };
    }
  }
  return plan;
}

/** Rough area of a path: its bounding box, from the numbers in its data (enough to rank colours). */
function areaOf(d: string): number {
  const n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? [];
  if (n.length < 4) return 0;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < n.length; i += 2) {
    x0 = Math.min(x0, n[i]);
    x1 = Math.max(x1, n[i]);
    y0 = Math.min(y0, n[i + 1]);
    y1 = Math.max(y1, n[i + 1]);
  }
  return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
}

/**
 * The template colours of a design: its biggest colour as the main, the next two as accents, and a text colour that
 * reads on the main (white or near-black).
 */
export function colorsOfArt(groups: { color: string; d: string }[]): DesignTemplate["colors"] {
  const area = new Map<string, number>();
  for (const g of groups) {
    const c = g.color.toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(c)) area.set(c, (area.get(c) ?? 0) + areaOf(g.d));
  }
  const ranked = [...area].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const main = ranked[0] ?? "#1c1917";
  const a1 = ranked[1] ?? (lum(main) > 0.5 ? "#1c1917" : "#ffffff");
  const a2 = ranked[2] ?? a1;
  return [main, a1, a2, lum(main) > 0.55 ? "#1c1917" : "#ffffff"];
}

/**
 * An approved generated design as a design template: the artwork over the whole panel (mirrored on the back), with
 * the usual team name and number on top, like an imported design template.
 */
export function generatedTemplate(item: ReviewItem, meta: { id: string; name: string; group?: string }): DesignTemplate | null {
  if (!item.art?.groups.length) return null;
  const ex = { design: item.art, colors: colorsOfArt(item.art.groups) } as unknown as Extraction;
  return designToTemplate(ex, { id: meta.id, name: meta.name, group: categoryOf(meta.group ?? item.group, guessCategory(item.art)), lettering: true, layers: generatedLayers(item.art) });
}

/**
 * A first guess at a generated design's template category, from how it is drawn (the reviewer can change it in
 * Asset review): many small pieces read as texture, mostly curves as flowing or organic, sharp narrow pieces as
 * shards, the rest as geometric.
 */
export function guessCategory(art: { groups: { d: string }[] }): TemplateCategory {
  let curves = 0;
  let lines = 0;
  for (const g of art.groups) {
    curves += (g.d.match(/[CcSsQqTtAa]/g) ?? []).length;
    lines += (g.d.match(/[LlHhVv]/g) ?? []).length;
  }
  const curvy = curves / Math.max(1, curves + lines);
  if (art.groups.length > 120) return "Grunge & texture";
  if (curvy > 0.75) return art.groups.length > 6 ? "Organic & flow" : "Waves & flow";
  if (curvy < 0.25) return lines > 60 ? "Shards & bursts" : "Geometric";
  return "Geometric";
}

/** The background group an approved generated design joins, from its template category. */
export function backgroundGroupFor(category: string): string {
  if (category === "Grunge & texture" || category === "Halftone & pop") return "Brush & grunge";
  if (category === "Tribal & ornament") return "Tribal & ornaments";
  if (category === "Art deco & lines" || category === "Organic & flow") return "Marks & ornaments";
  return "Geometric";
}

const MOTIFS: Record<string, string[]> = {
  "Blades & claws": ["Talon", "Claw", "Blade", "Fang"],
  "Yokes & armour": ["Plate", "Shield", "Bulwark", "Crest"],
  "Sashes & splits": ["Sash", "Split", "Stripe", "Lane"],
  "Tech & HUD": ["Circuit", "Grid", "Signal", "Scope"],
  Geometric: ["Prism", "Facet", "Lattice", "Angle"],
  "Shards & bursts": ["Shard", "Burst", "Bolt", "Spark"],
  "Waves & flow": ["Wave", "Tide", "Current", "Swell"],
  "Organic & flow": ["Leaf", "Vine", "Bloom", "Grove"],
  "Tribal & ornament": ["Totem", "Mandala", "Weave", "Glyph"],
  "Grunge & texture": ["Brush", "Grit", "Splatter", "Smoke"],
  "Halftone & pop": ["Dot", "Pop", "Halftone", "Pulse"],
  "Art deco & lines": ["Deco", "Line", "Arch", "Gilded"],
};
const ENDINGS = ["Rise", "Surge", "Drift", "Strike", "Rush", "Ascent", "Sweep", "Crown", "Edge", "Storm", "Run", "Flare"];
const PLAIN = new Set(["White", "Silver", "Grey", "Charcoal", "Black"]);

/** True for the placeholder names generated designs used to get. */
export const isPlaceholderName = (name: string) => /^generated design( \d+)?$/i.test(name.trim());

/**
 * A template-style name for a generated design, like the built-in ones ("Crimson Shard Rise"): its most telling
 * colour, a motif word from its category and an ending. Picked from `seed`, so the same design keeps its name; the
 * next free combination is used when one is `taken` (compared case-insensitively).
 */
export function generatedName(art: { groups: { color: string; d: string }[] }, category: string, taken: ReadonlySet<string>, seed: string): string {
  const ranked = colorsOfArt(art.groups).slice(0, 3).map(colourName);
  const colour = ranked.find((c) => !PLAIN.has(c)) ?? ranked[0] ?? "Onyx";
  const motifs = MOTIFS[category] ?? MOTIFS.Geometric;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h >>>= 0;
  const lower = new Set([...taken].map((t) => t.toLowerCase()));
  const total = motifs.length * ENDINGS.length;
  for (let k = 0; k < total; k++) {
    const n = (h + k * 7) % total;
    const name = `${colour} ${motifs[n % motifs.length]} ${ENDINGS[Math.floor(n / motifs.length)]}`;
    if (!lower.has(name.toLowerCase())) return name;
  }
  return `${colour} ${motifs[0]} ${ENDINGS[0]} ${(h % 90) + 10}`;
}
