import type { MadeForId } from "./madeFor";
import type { GarmentProfile } from "./types";
import { enabledPartsSorted } from "./layout";
import { type Design, type DesignFontId, type DesignLayer, type PartDesign, type PatternFade, type ShapeLayer, shapeLayer, textLayer, type VectorLayer, vectorLayer } from "./design";
import { BACKGROUNDS, libraryPattern, PATTERNS, type PatternDef, SHAPES } from "./elements";
import { ESPORTS_TEMPLATE_GROUPS, ESPORTS_TEMPLATES } from "./esportsTemplates";
import { snapshotPart } from "./templateAdmin";
import { brandFront } from "./frontBrand";
import { MERGE_ABOVE, mergeByColour } from "./mergeLayers";

/**
 * Design templates: a finished look for a whole garment, built as a stack of library layers (bottom first)
 * plus the team name and number. The catalogue is empty for now; new templates go in DESIGN_TEMPLATES.
 */
export interface DesignTemplate {
  /** What it is made for (Esports, Office…); none yet means it shows only under "Everything". */
  madeFor?: MadeForId[];
  id: string;
  name: string;
  /** Panel group (a chip in the Templates panel). */
  group: string;
  /** Main, accent, second accent and text colours. */
  colors: [string, string, string, string];
  /** The template's library layers, bottom first. Sleeves take only the panel-wide ones. */
  layers: RecipeLayer[];
  /** The back's own layers (the front's mirror, with the name and number area kept clear). Default: `layers`. */
  back?: RecipeLayer[];
  /** Lettering: the fonts for the team name, the number and the player name. Default: Bebas Neue / Anton / Oswald. */
  type?: TemplateType;
  /** A placeholder team logo (a library crest id), shown until the team uploads its own. On the wearer's left chest. */
  crest?: string;
  /** A placeholder sponsor logo (a library crest id) on the other side of the chest. */
  sponsor?: string;
  /** A name plate (library shape id) behind the team name. */
  plate?: string;
  /**
   * Set once an admin has edited the template in the Studio: the exact layers of the front, the back and a sleeve,
   * used in place of the recipe. Text for the garment's name and number fields uses {@name} and {@number}.
   */
  snapshot?: { front: PartDesign; back: PartDesign; other: PartDesign };
  /** From the online library: until `ready`, only its name and preview image are on this computer. */
  cloud?: { version: number; thumbUrl: string; ready: boolean; updatedAt?: string };
}

export interface TemplateType {
  team: DesignFontId;
  teamWeight?: number;
  number: DesignFontId;
  numberWeight?: number;
  name: DesignFontId;
  nameWeight?: number;
  /** Extra letter spacing for the team name, in em. */
  teamSpacing?: number;
}

/** The placeholder words a template sets; the team types over them. */
export const PLACEHOLDER_TEAM = "TEAM NAME";

/** One layer of a recipe: a library shape (or a panel-wide rectangle) with an optional library pattern. */
export interface RecipeLayer {
  name?: string;
  /** A library shape id, "rect" or "ellipse". Default: a rectangle over the whole panel. */
  shape?: string;
  /**
   * Pen-drawn artwork: SVG path data in the box's 0–100 square (see shared/penArt's placeArt). Used instead of
   * `shape`; the layer is an ordinary Pen shape, so Edit points works on it.
   */
  path?: string;
  /** A smooth fade across the layer: from one colour (or a clear one, "#rrggbb00") to another, at an angle in degrees (0 = left to right, 90 = top to bottom). */
  gradient?: [string, string, number] | [string, string, number, [number, number]];
  /** x, y, w, h as fractions of the panel. Default: the shape's own placement, else the whole panel. */
  box?: [number, number, number, number];
  /** Solid fill. Default: none when there is a pattern, else the template's accent. */
  fill?: string;
  /** A library pattern id, drawn inside the shape in `ink`. */
  pattern?: string;
  ink?: string;
  /** Pattern size and angle; default the library preset's. */
  size?: number;
  angle?: number;
  fade?: [PatternFade["mode"], number];
  opacity?: number;
  /** Mirror left to right. */
  flip?: boolean;
  rotation?: number;
  stroke?: [string, number];
}

type Box = Partial<ShapeLayer> & { x: number; y: number; w: number; h: number };

/** Pattern cells are a fraction of the box's shorter side; scale up inside small boxes. */
function patternInBox(def: PatternDef, box: Box): number {
  if (def.kind !== "tile" && def.kind !== "halftone") return def.scale;
  return Math.min(1, def.scale / Math.max(0.15, Math.min(1, box.w, box.h)));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** True when two colours are far enough apart in lightness to read on each other. */
function contrasts(a: string, b: string): boolean {
  return Math.abs(luminance(a) - luminance(b)) > 0.3;
}

/** One recipe layer as a shape layer. Throws on an unknown shape or pattern so a typo fails the tests. */
export function recipeLayer(r: RecipeLayer, accent: string): ShapeLayer | VectorLayer {
  // A built-in background (es-up-b-…) works like a combined element: whole-panel art, in place by default.
  const bg = r.shape?.startsWith("es-up-b-") ? BACKGROUNDS.find((b) => b.id === r.shape) : undefined;
  const lib = r.shape && r.shape !== "rect" && r.shape !== "ellipse" ? SHAPES.find((s) => s.id === r.shape) ?? (bg ? { id: bg.id, label: bg.label, group: bg.group, path: "", square: false, box: { x: 0, y: 0, w: 1, h: 1 }, art: bg.art } : undefined) : undefined;
  if (r.shape && r.shape !== "rect" && r.shape !== "ellipse" && !lib) throw new Error(`No library shape "${r.shape}"`);
  const def = r.pattern ? PATTERNS.find((p) => p.id === r.pattern) : undefined;
  if (r.pattern && !def) throw new Error(`No library pattern "${r.pattern}"`);
  const [x, y, w, h] = r.box ?? (lib?.box ? [lib.box.x, lib.box.y, lib.box.w, lib.box.h] : [0, 0, 1, 1]);
  const box: Box = { x, y, w, h };
  // A combined element (a family of pieces) is vector art: every piece keeps its place and see-through step. One-colour
  // families take the fill (default the accent), like any shape; families with their own colour steps keep them
  // unless the recipe gives a fill.
  if (lib?.art && !def) {
    const own = new Set(lib.art.groups.map((g) => g.color)).size > 1;
    const color = r.fill ?? (own ? undefined : accent);
    return vectorLayer(
      { vw: lib.art.vw, vh: lib.art.vh, groups: lib.art.groups.map((g) => (color ? { ...g, color } : { ...g })) },
      {
        name: r.name ?? lib.label,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        fit: "stretch",
        rotation: r.rotation ?? 0,
        ...(r.flip ? { flipX: true } : {}),
        opacity: r.opacity ?? 1,
      },
    );
  }
  const geometry: Partial<ShapeLayer> = r.path ? { shape: "path", path: r.path } : lib ? { shape: "path", path: lib.path } : { shape: r.shape === "ellipse" ? "ellipse" : "rect" };
  const name = r.name ?? ([lib?.label, def?.label].filter(Boolean).join(" · ") || (r.path ? "Pen shape" : "Panel"));
  const common = {
    ...box,
    ...geometry,
    name,
    rotation: r.rotation ?? 0,
    ...(r.flip ? { flipX: true } : {}),
    opacity: r.opacity ?? 1,
    ...(r.stroke ? { strokeColor: r.stroke[0], strokeWidth: r.stroke[1] } : { strokeWidth: 0 }),
  };
  if (r.gradient) return shapeLayer({ ...common, fill: r.gradient[0], pattern: "gradient", fill2: r.gradient[1], patternAngle: r.gradient[2], ...(r.gradient[3] ? { gradientSpan: r.gradient[3] } : {}) });
  if (!def) return shapeLayer({ ...common, fill: r.fill ?? accent });
  const base = libraryPattern(def, r.ink ?? "#ffffff");
  return {
    ...base,
    ...common,
    fill: r.fill ?? "#00000000",
    fill2: r.ink ?? base.fill2,
    patternScale: r.size ?? patternInBox(def, box),
    patternAngle: r.angle ?? def.angle,
    ...(r.fade ? { patternFade: { mode: r.fade[0], angle: r.fade[1] } } : {}),
  };
}

/** The design of one part: its role decides the text, the template decides the rest. */
export function templatePart(
  t: DesignTemplate,
  role: "front" | "back" | "other",
  fields: { name?: { key: string; label: string } | null; number?: { key: string; label: string } | null },
  /** The panel's width ÷ height, so the crest comes out round rather than stretched. */
  aspect = 0.8,
): PartDesign {
  if (t.snapshot) {
    const part = snapshotPart(t.snapshot[role], fields);
    return role === "front" ? brandFront(part, t.colors[3]) : part;
  }
  const [main, accent, , ink] = t.colors;
  const sleeve = role === "other";
  let layers: DesignLayer[] = [];
  // Sleeves take the panel-wide layers only; placed graphics are drawn for a body panel.
  const recipe = role === "back" && t.back ? t.back : t.layers;
  for (const r of recipe) if (!sleeve || (!r.shape && !r.box)) layers.push(recipeLayer(r, accent));
  // Long stacks of pieces are merged by colour, so the Layers panel lists colours rather than dozens of pieces.
  if (layers.length > MERGE_ABOVE) layers = mergeByColour(layers, aspect);
  // Measured artwork can be dozens of pieces (fades are opacity steps): fold it into one collapsed group so the
  // Layers panel stays usable. It still opens to edit any piece.
  const art = layers.length;
  if (sleeve) layers.push(shapeLayer({ name: "Cuff", x: 0, y: 0.86, w: 1, h: 0.05, fill: accent }));

  // The text crosses the graphics, so its outline must stand out from the text colour.
  const outline = contrasts(ink, accent) ? accent : main;
  const type = t.type ?? { team: "bebas-neue", number: "anton", name: "oswald" };
  const numberStyle = { font: type.number, weight: type.numberWeight ?? 700, color: ink, strokeWidth: 0.035, strokeColor: outline };
  const teamOutline = contrasts(ink, accent) ? {} : { strokeWidth: 0.03, strokeColor: main };
  const logo = (id: string | undefined, label: string, cx: number, y: number, w: number): DesignLayer[] => {
    if (!id) return [];
    const def = SHAPES.find((s) => s.id === id);
    if (!def) throw new Error(`No library shape "${id}"`);
    const at = { shape: "path" as const, path: def.path, x: cx - w / 2, y, w, h: w * aspect, sizing: "keep" as const };
    // A halo in the base colour underneath, so the logo reads on any graphic it sits on.
    return [
      shapeLayer({ ...at, name: `${label} outline`, fill: main, strokeColor: main, strokeWidth: 0.09 }),
      shapeLayer({ ...at, name: label, fill: ink, strokeWidth: 0 }),
    ];
  };
  const { name, number } = fields;
  if (role === "front") {
    if (t.crest) {
      // Esports layout: the team logo on the wearer's left chest, a sponsor logo opposite, the team name under them.
      const size = 0.17;
      const y = 0.08;
      layers.push(...logo(t.crest, "Team logo (placeholder)", 0.75, y, size));
      layers.push(...logo(t.sponsor, "Sponsor logo (placeholder)", 0.25, y, size));
      const top = y + size * aspect + 0.035;
      let color = ink;
      if (t.plate) {
        const def = SHAPES.find((s) => s.id === t.plate);
        if (!def) throw new Error(`No library shape "${t.plate}"`);
        layers.push(shapeLayer({ name: "Name plate", shape: "path", path: def.path, x: 0.14, y: top - 0.012, w: 0.72, h: 0.099, fill: accent, strokeWidth: 0 }));
        if (!contrasts(ink, accent)) color = main;
      }
      layers.push(textLayer({ name: "Team name", text: PLACEHOLDER_TEAM, font: type.team, weight: type.teamWeight ?? 700, x: 0.18, y: top, w: 0.64, h: 0.075, color, letterSpacing: type.teamSpacing ?? 0.04, ...(t.plate ? {} : teamOutline) }));
    } else {
      if (number) layers.push(textLayer({ name: number.label, text: `{${number.key}}`, x: 0.32, y: 0.3, w: 0.36, h: 0.22, ...numberStyle }));
      layers.push(textLayer({ name: "Team name", text: "TEAM", font: type.team, weight: type.teamWeight ?? 400, x: 0.2, y: 0.13, w: 0.6, h: 0.1, color: ink, letterSpacing: type.teamSpacing ?? 0.06, ...teamOutline }));
    }
  }
  if (role === "back") {
    if (name) layers.push(textLayer({ name: name.label, text: `{${name.key}}`, font: type.name, weight: type.nameWeight ?? 700, uppercase: true, letterSpacing: 0.04, x: 0.15, y: 0.11, w: 0.7, h: 0.08, color: ink, strokeWidth: 0.03, strokeColor: main }));
    if (number) layers.push(textLayer({ name: number.label, text: `{${number.key}}`, x: 0.2, y: 0.24, w: 0.6, h: 0.38, ...numberStyle }));
  }
  // The front carries the shop's own name and logos instead of the template's lettering.
  const finish = (part: PartDesign) => (role === "front" ? brandFront(part, ink) : part);
  if (art > ART_GROUP_MIN) {
    const groupId = "g-artwork";
    return finish({ background: main, layers: layers.map((l, i) => (i < art ? ({ ...l, groupId } as DesignLayer) : l)), groups: [{ id: groupId, name: "Artwork", collapsed: true }] });
  }
  return finish({ background: main, layers });
}

/** More artwork layers than this on a part go into one "Artwork" group. */
export const ART_GROUP_MIN = 8;

/** Every template in the library. */
export const DESIGN_TEMPLATES: DesignTemplate[] = [...ESPORTS_TEMPLATES];

/** Group order for the panel; a group shows once it has templates. */
export const TEMPLATE_GROUPS: string[] = [...ESPORTS_TEMPLATE_GROUPS];

/** Templates whose name, group or pattern tags contain every word of `query`, optionally in one group. */
export function findTemplates(query: string, group?: string | null, list: readonly DesignTemplate[] = DESIGN_TEMPLATES): DesignTemplate[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((t) => {
    if (group && t.group !== group) return false;
    const tags = t.layers.map((r) => PATTERNS.find((d) => d.id === r.pattern)).map((p) => (p ? `${p.category} ${p.tags}` : "")).join(" ");
    const text = `${t.name} ${t.group} ${tags}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

function fieldKey(profile: GarmentProfile, number: boolean): { key: string; label: string } | null {
  const attrs = [...profile.attributes].sort((a, b) => a.sortOrder - b.sortOrder);
  const hit = attrs.find((a) => (number ? a.type === "number" : a.type === "text"));
  return hit ? { key: hit.key, label: hit.displayName } : null;
}

/** Which parts are the front and back: by name first, else the first two enabled parts. */
export function mainParts(profile: GarmentProfile): { front?: string; back?: string; others: string[] } {
  const parts = enabledPartsSorted(profile.parts);
  const find = (re: RegExp) => parts.find((p) => re.test(`${p.name} ${p.photoshopLayer}`))?.id;
  const front = find(/front|harap/i) ?? parts[0]?.id;
  const back = find(/back|likod/i) ?? parts.find((p) => p.id !== front)?.id;
  return { front, back, others: parts.map((p) => p.id).filter((id) => id !== front && id !== back) };
}

/**
 * The template's design on the garment's parts. With `onlyParts`, just those parts change and every other
 * part keeps its own design; without it, every part is replaced.
 */
export function applyTemplate(design: Design, profile: GarmentProfile, t: DesignTemplate, onlyParts?: string[], aspects?: Record<string, number>): Design {
  const { front, back } = mainParts(profile);
  const fields = { name: fieldKey(profile, false), number: fieldKey(profile, true) };
  const chosen = onlyParts ? new Set(onlyParts) : null;
  const parts: Record<string, PartDesign> = chosen ? { ...design.parts } : {};
  for (const p of enabledPartsSorted(profile.parts)) {
    if (chosen && !chosen.has(p.id)) continue;
    const part = templatePart(t, p.id === front ? "front" : p.id === back ? "back" : "other", fields, aspects?.[p.id]);
    // Generated designs are one flat artwork: on the left side (sleeve or panel) it is mirrored, as on the back.
    const leftSide = t.id.startsWith("itpl_gen-") && p.id !== front && p.id !== back && /\bleft\b/i.test(p.name);
    parts[p.id] = leftSide ? { ...part, layers: part.layers.map((l) => (l.kind === "vector" || l.kind === "image" ? { ...l, flipX: !l.flipX } : l)) } : part;
  }
  return { ...design, parts };
}

export const DEFAULT_COLORS = [
  "#000000", "#545454", "#737373", "#a6a6a6", "#d9d9d9", "#ffffff",
  "#7f1d1d", "#dc2626", "#f87171", "#c2410c", "#f97316", "#fdba74",
  "#a16207", "#facc15", "#fef08a", "#166534", "#22c55e", "#86efac",
  "#065f46", "#14b8a6", "#99f6e4", "#1d3a8a", "#2563eb", "#93c5fd",
  "#4c1d95", "#8b5cf6", "#c4b5fd", "#9d174d", "#ec4899", "#f9a8d4",
];

/** Every solid colour already used in a design, most used first (Canva's "Document colours"). */
export function documentColors(design: Design): string[] {
  const counts = new Map<string, number>();
  const add = (c?: string | null) => {
    if (!c || !/^#[0-9a-f]{6}$/i.test(c)) return;
    const k = c.toLowerCase();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  };
  for (const part of Object.values(design.parts)) {
    add(part.background);
    for (const l of part.layers) {
      if (l.kind === "text") {
        add(l.color);
        if (l.strokeWidth > 0) add(l.strokeColor);
      } else if (l.kind === "vector") {
        // Only the colour most of the art is in: a fade's dozens of steps would bury the others.
        const share = new Map<string, number>();
        for (const g of l.groups) share.set(g.color.toLowerCase(), (share.get(g.color.toLowerCase()) ?? 0) + (g.share || 0));
        add([...share.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]);
      } else if (l.kind === "shape") {
        add(l.fill);
        if (l.pattern) add(l.fill2);
        if (l.strokeWidth > 0) add(l.strokeColor);
      }
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
