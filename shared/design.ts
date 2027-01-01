import type { AttributeDefinition, GarmentProfile, OrderItem, SizeDefinition } from "./types";
import { createId, nowIso } from "./ids";
import { enabledPartsSorted } from "./layout";
import { FONT_CATALOG, type FontCategory } from "./fontCatalog";

/**
 * A Studio design: artwork drawn on a garment layout's real panels.
 *
 * Layer boxes are stored as fractions (0..1) of the panel's visible area (the opaque pixels of the
 * part's PNG preset) at the design's reference size. That is the same area Photoshop stretches a
 * part's artwork into, so a design renders at every size the way a PSD does today.
 */
export type LayerSizing = "stretch" | "keep";
/**
 * A font's id in `DESIGN_FONTS`. Saved designs store it, so ids never change. Any string is allowed so
 * the 400+ catalogue fonts fit; an id the app doesn't know draws in Inter.
 */
export type DesignFontId = string;

interface LayerBase {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise, around the box centre. */
  rotation: number;
  /** Mirrored left to right / top to bottom, inside its own box. */
  flipX?: boolean;
  flipY?: boolean;
  /** 0..1 */
  opacity: number;
  /** stretch: follow the panel's shape at every size (Photoshop's behaviour). keep: scale evenly. */
  sizing: LayerSizing;
  hidden?: boolean;
  locked?: boolean;
  /** Only draw when an order field has this value (e.g. kit = away). */
  visibleWhen?: { key: string; equals: string };
  /** Drop shadow. Offsets and blur are fractions of the layer box height, so they scale with every size. */
  shadow?: { color: string; x: number; y: number; blur: number };
  /** Clipping mask: shown only inside the nearest unclipped layer below it in the same group (see layerOps.ts). */
  clip?: boolean;
  /** The group it belongs to (an id in its part's `groups`). Grouped layers sit next to each other. */
  groupId?: string;
  /** Eraser strokes, oldest first (see EraseStroke). They move, scale and turn with the layer. */
  erase?: EraseStroke[];
}

/**
 * One drag of the Eraser, kept as a stroke instead of cut pixels, so the artwork stays sharp at print size.
 * Points are fractions of the layer's box (0..1 across, 0..1 down) in its own unturned, unmirrored frame.
 */
export interface EraseStroke {
  /** Flat list of points: u0, v0, u1, v1, … */
  pts: number[];
  /** Brush radius, as a fraction of the longer side of the layer's box. */
  r: number;
  /** 0..1: 1 is a hard edge, 0 fades all the way from the centre (Photoshop's Hardness). */
  hardness: number;
  /** 0..1: how much one stroke erases (Photoshop's Opacity; a stroke never builds up past it). */
  opacity: number;
}

/** A named set of layers on one part, moved and selected together. */
export interface LayerGroup {
  id: string;
  name: string;
  hidden?: boolean;
  locked?: boolean;
  /** Folded up in the Layers panel. */
  collapsed?: boolean;
}

/** Text can carry a pattern too: it shows inside the letters, over `color` (the outline stays plain). */
export interface TextLayer extends LayerBase, PatternFill {
  kind: "text";
  /** May contain {field} tokens, filled per garment from the order row. */
  text: string;
  font: DesignFontId;
  weight: number;
  color: string;
  /** When set, a color field on the order row overrides `color`. */
  colorKey?: string;
  align: "left" | "center" | "right";
  /** Extra space between letters, in em. */
  letterSpacing: number;
  uppercase: boolean;
  /** Outline width in em (0 = none). */
  strokeWidth: number;
  strokeColor: string;
  /** Shrink long names so they stay inside the box. */
  shrinkToFit: boolean;
  /** Letters lean to the right by this much of their height (none = upright). */
  slant?: number;
  /** Letters are this much of their normal width (none = 1). */
  squeeze?: number;
}

export interface ImageLayer extends LayerBase {
  kind: "image";
  /** Absolute file path (or a data: URL in dev). */
  src: string;
  /** When set, an image field on the order row replaces `src`. */
  srcKey?: string;
  fit: "cover" | "contain" | "stretch";
  /** The part of the picture that shows, as fractions of its width and height (none = the whole picture). */
  crop?: { x: number; y: number; w: number; h: number };
}

export type PatternKind =
  | "gradient"
  | "stripes"
  | "pinstripes"
  | "chevrons"
  | "zigzag"
  | "waves"
  | "dots"
  | "halftone"
  | "checker"
  | "diamonds"
  | "crosshatch"
  | "triangles"
  | "camo"
  /** A soft round glow: `fill2` in the middle, fading to nothing at the edge (size = radius). */
  | "radial"
  /** Metal sheen: bands of `fill2` highlights over `fill`, across the pattern angle (size = band width). */
  | "metallic"
  /** A repeating tile from the pattern library (see `patternTile`). */
  | "tile";

export interface PatternFade {
  mode: "opacity" | "size";
  angle: number;
}

/** One repeat of a library pattern: path data in a w × h cell; each row moves `shift` of a cell. */
export interface PatternTile {
  d: string;
  w: number;
  h: number;
  shift?: number;
}

/** A pattern or fade laid over a fill: on shapes, in the letters of text, and over a part's background. */
export interface PatternFill {
  /** Pattern or gradient drawn in `fill2`, on top of the fill. */
  pattern?: PatternKind;
  fill2?: string;
  /** Size of one repeat as a fraction of the box's shorter side. */
  patternScale?: number;
  /** Pattern direction in degrees. */
  patternAngle?: number;
  /** For a gradient: where its two colours sit along the gradient's line across the box, as fractions (default 0 and 1). */
  gradientSpan?: [number, number];
  /** The repeat, for pattern "tile". Stored on the layer, so a saved design never changes. */
  patternTile?: PatternTile;
  /** Which library pattern this came from (for showing it as chosen). */
  patternId?: string;
  /**
   * Makes the pattern die away across the shape, like the halftone and shard fades on sublimated kits.
   * opacity: the pattern fades out. size: each repeat shrinks to nothing (a density fade).
   * angle: the direction it fades towards, in degrees (0 = right, 90 = down, 270 = up).
   */
  patternFade?: PatternFade;
}

export interface ShapeLayer extends LayerBase, PatternFill {
  kind: "shape";
  /** "path": an SVG outline in a 0–100 square, stretched to the layer's box (see shared/elements.ts). */
  shape: "rect" | "ellipse" | "path";
  path?: string;
  fill: string;
  colorKey?: string;
  /** Corner radius as a fraction of the shorter side (rect only). */
  radius: number;
  strokeWidth: number;
  strokeColor: string;
  /**
   * What `strokeWidth` is a fraction of. Default: the shorter side of the layer's box. "part": the shorter side of
   * the part at its reference size, so a drawn line keeps its weight however long or thin the path is (Pen tool).
   */
  strokeUnit?: "part";
  /** Anchors and handles of a path drawn or edited with the Pen tool, in the 0–100 box (`path` is drawn from them). */
  pen?: import("./penPath").PenPath;
}

/** One colour of a vector layer. The optional parts come from imported EPS/SVG artwork. */
export interface VectorGroup {
  color: string;
  d: string;
  /** The colour it was traced or imported in (for "back to the original colours"). */
  original: string;
  /** Its share of the artwork (traced art), for ordering colour swatches. */
  share: number;
  /** 0..1, when the colour is see-through. */
  opacity?: number;
  /** Filled with the even-odd rule (holes where outlines overlap). */
  evenOdd?: boolean;
  /** An outline of this width, in drawing units, instead of a fill. */
  stroke?: number;
  /** Outlines it is clipped to, all of them (nested clips intersect). */
  clips?: string[];
  /** A repeated outline: drawn once more at each offset. */
  at?: [number, number][];
}

/** Flat colour shapes in a vw × vh drawing, fitted into the layer's box (traced pictures, imported EPS/SVG art). */
export interface VectorLayer extends LayerBase, PatternFill {
  kind: "vector";
  vw: number;
  vh: number;
  groups: VectorGroup[];
  /**
   * How the drawing fills the box. Default: fitted inside, proportions kept. "stretch": fills the box exactly (a
   * whole-panel design, like Photoshop artwork). "cover": fills the box with proportions kept, cropping the overflow.
   */
  fit?: "stretch" | "cover";
  /** Cropped: the drawing stops at the box edge (paths are kept whole, so cropping again can widen it). */
  cropped?: boolean;
  /** File it was traced from (for "trace again"). */
  source?: string;
}

export type DesignLayer = TextLayer | ImageLayer | ShapeLayer | VectorLayer;

export interface PartDesign {
  /** Fill behind the layers. null leaves the PNG preset visible. */
  background: string | null;
  backgroundKey?: string;
  /** A pattern over the whole part, on top of `background` and behind every layer. */
  backgroundPattern?: PatternFill;
  /** Bottom to top. */
  layers: DesignLayer[];
  /** Layer groups on this part (their layers carry the group's id). */
  groups?: LayerGroup[];
}

/** The front's artwork running on into the collar's panel, or a picture of its own (sizes are fractions of the panel). */
export type CollarPanelArt =
  | { kind: "front" }
  | { kind: "image"; /** As ImageLayer.src. */ src: string; /** Width, as a fraction of the panel's. */ size: number; /** Middle, from the panel's top (0) to its point (1). */ y: number };

export interface Design {
  id: string;
  name: string;
  profileId: string;
  /** Size the designer worked at; "keep proportions" layers are measured against it. */
  referenceSizeId: string;
  parts: Record<string, PartDesign>;
  /** Collar colour on the 3D preview (#rrggbb). Unset: the collar follows the front's background. Never printed. */
  collarColor?: string;
  /** Second colour of a two-colour collar (piping, insert, panel) on the 3D preview. Unset: follows the front. Never printed. */
  collarAccent?: string;
  /** What the angular collars show in the panel between their ends, over `collarAccent`. Unset: just the colour. Never printed. */
  collarPanel?: CollarPanelArt;
  createdAt: string;
  updatedAt: string;
  /** Set on a working copy an admin opened to edit a design template; "Save template" writes it back. */
  templateDraft?: { templateId: string; returnTo?: string };
}

export interface DesignFont {
  id: DesignFontId;
  family: string;
  weights: number[];
  label: string;
  category: FontCategory;
  /** True for the first 15 fonts, bundled through @fontsource imports in src/studio/fonts.ts. */
  core?: boolean;
}

/** The original fonts (ids are stored in saved designs: never rename them). */
export const CORE_FONTS: DesignFont[] = [
  { id: "inter", family: "Inter", weights: [400, 600, 700, 800], label: "Inter", category: "sans", core: true },
  { id: "oswald", family: "Oswald", weights: [400, 500, 600, 700], label: "Oswald", category: "condensed", core: true },
  { id: "anton", family: "Anton", weights: [400], label: "Anton", category: "condensed", core: true },
  { id: "bebas-neue", family: "Bebas Neue", weights: [400], label: "Bebas Neue", category: "condensed", core: true },
  { id: "montserrat", family: "Montserrat", weights: [400, 600, 700, 800, 900], label: "Montserrat", category: "sans", core: true },
  // Esports and sports display faces (SIL OFL / Apache 2.0, bundled through Fontsource).
  { id: "russo-one", family: "Russo One", weights: [400], label: "Russo One", category: "sport", core: true },
  { id: "orbitron", family: "Orbitron", weights: [700, 900], label: "Orbitron", category: "tech", core: true },
  { id: "audiowide", family: "Audiowide", weights: [400], label: "Audiowide", category: "tech", core: true },
  { id: "black-ops-one", family: "Black Ops One", weights: [400], label: "Black Ops One", category: "stencil", core: true },
  { id: "teko", family: "Teko", weights: [500, 600, 700], label: "Teko", category: "condensed", core: true },
  { id: "saira-stencil", family: "Saira Stencil One", weights: [400], label: "Saira Stencil", category: "stencil", core: true },
  { id: "graduate", family: "Graduate", weights: [400], label: "Graduate", category: "sport", core: true },
  { id: "pirata-one", family: "Pirata One", weights: [400], label: "Pirata One", category: "gothic", core: true },
  { id: "permanent-marker", family: "Permanent Marker", weights: [400], label: "Permanent Marker", category: "script", core: true },
  { id: "chakra-petch", family: "Chakra Petch", weights: [600, 700], label: "Chakra Petch", category: "tech", core: true },
];

/** Every font a design can use: the core fonts first, then the catalogue (shared/fontCatalog.ts) by name. */
export const DESIGN_FONTS: DesignFont[] = [...CORE_FONTS, ...FONT_CATALOG];

let fontIndex: Map<string, DesignFont> | null = null;
export function findDesignFont(id: DesignFontId): DesignFont | undefined {
  fontIndex ??= new Map(DESIGN_FONTS.map((f) => [f.id, f]));
  return fontIndex.get(id);
}

export function fontFamily(id: DesignFontId): string {
  return findDesignFont(id)?.family ?? "Inter";
}

/** Nearest weight the bundled font actually has, so the browser never fakes bold. */
export function fontWeight(id: DesignFontId, weight: number): number {
  const weights = findDesignFont(id)?.weights ?? [400];
  return weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), weights[0]);
}

/** The weights a font offers; Inter's for an unknown id (it draws in Inter). */
export function fontWeights(id: DesignFontId): number[] {
  return (findDesignFont(id) ?? CORE_FONTS[0]).weights;
}

export function defaultReferenceSizeId(profile: GarmentProfile): string {
  const enabled = profile.sizes.filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  const middle = enabled[Math.floor((enabled.length - 1) / 2)];
  return profile.layoutReferenceSizeId && enabled.some((s) => s.id === profile.layoutReferenceSizeId)
    ? profile.layoutReferenceSizeId
    : middle?.id ?? profile.sizes[0]?.id ?? "";
}

/**
 * A new design starts with the layout's text fields already placed on the parts their mappings name,
 * so "Pick a garment, then design" opens on something useful instead of a blank canvas.
 */
export function emptyDesign(profile: GarmentProfile, name = ""): Design {
  const stamp = nowIso();
  const parts: Record<string, PartDesign> = {};
  for (const part of enabledPartsSorted(profile.parts)) parts[part.id] = { background: null, layers: [] };

  const textFields = profile.attributes.filter((a) => a.type === "text" || a.type === "number");
  const perPart = new Map<string, AttributeDefinition[]>();
  for (const attr of textFields) {
    const partId = attr.mapping?.partId;
    if (!partId || !parts[partId]) continue;
    perPart.set(partId, [...(perPart.get(partId) ?? []), attr]);
  }
  for (const [partId, attrs] of perPart) {
    attrs.forEach((attr, index) => {
      const big = attr.type === "number";
      parts[partId].layers.push(
        textLayer({
          name: attr.displayName,
          text: `{${attr.key}}`,
          y: big ? 0.3 : 0.12 + index * 0.02,
          h: big ? 0.3 : 0.09,
          font: big ? "oswald" : "oswald",
          weight: 700,
        }),
      );
    });
  }

  return {
    id: createId("dsn"),
    name: name || `${profile.name || "Garment"} design`,
    profileId: profile.id,
    referenceSizeId: defaultReferenceSizeId(profile),
    parts,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

const layerDefaults = {
  rotation: 0,
  opacity: 1,
  sizing: "stretch" as LayerSizing,
};

export function textLayer(partial: Partial<TextLayer> = {}): TextLayer {
  return {
    id: createId("lyr"),
    name: "Text",
    kind: "text",
    x: 0.15,
    y: 0.35,
    w: 0.7,
    h: 0.12,
    ...layerDefaults,
    text: "Text",
    font: "inter",
    weight: 700,
    color: "#1c1917",
    align: "center",
    letterSpacing: 0,
    uppercase: false,
    strokeWidth: 0,
    strokeColor: "#ffffff",
    shrinkToFit: true,
    ...partial,
  };
}

export function shapeLayer(partial: Partial<ShapeLayer> = {}): ShapeLayer {
  return {
    id: createId("lyr"),
    name: "Shape",
    kind: "shape",
    x: 0.3,
    y: 0.3,
    w: 0.4,
    h: 0.2,
    ...layerDefaults,
    shape: "rect",
    fill: "#c2410c",
    radius: 0,
    strokeWidth: 0,
    strokeColor: "#1c1917",
    ...partial,
  };
}

export function vectorLayer(art: { vw: number; vh: number; groups: VectorLayer["groups"] }, partial: Partial<VectorLayer> = {}): VectorLayer {
  return {
    id: createId("lyr"),
    name: "Traced art",
    kind: "vector",
    x: 0.3,
    y: 0.3,
    w: 0.4,
    h: 0.3,
    ...layerDefaults,
    sizing: "keep",
    vw: art.vw,
    vh: art.vh,
    groups: art.groups,
    ...partial,
  };
}

export function imageLayer(src: string, partial: Partial<ImageLayer> = {}): ImageLayer {
  return {
    id: createId("lyr"),
    name: "Image",
    kind: "image",
    x: 0.3,
    y: 0.2,
    w: 0.4,
    h: 0.3,
    ...layerDefaults,
    sizing: "keep",
    src,
    fit: "contain",
    ...partial,
  };
}

/** Values for {key} tokens: every layout field by key, plus {size}. */
export type FieldValues = Record<string, string>;

export function fieldValuesForRow(profile: GarmentProfile, row: Pick<OrderItem, "attributeValues" | "sizeId">): FieldValues {
  const values: FieldValues = {};
  for (const attr of profile.attributes) {
    const raw = row.attributeValues[attr.id];
    values[attr.key] = raw === null || raw === undefined ? "" : String(raw);
  }
  values.size = profile.sizes.find((s) => s.id === row.sizeId)?.label ?? "";
  return values;
}

/** Stand-in values for the editor, so {name} shows as a believable name. */
export function sampleFieldValues(profile: GarmentProfile, size?: SizeDefinition): FieldValues {
  const values: FieldValues = {};
  for (const attr of profile.attributes) {
    const fallback =
      attr.type === "number"
        ? "23"
        : attr.type === "color"
          ? "#1d4ed8"
          : attr.type === "select"
            ? attr.options[0]?.value ?? ""
            : /name/i.test(attr.key)
              ? "SANTOS"
              : attr.displayName.toUpperCase();
    const def = attr.defaultValue;
    values[attr.key] = def !== null && def !== undefined && String(def) !== "" ? String(def) : attr.placeholder || fallback;
  }
  values.size = size?.label ?? "";
  return values;
}

export function fillTokens(text: string, values: FieldValues): string {
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => (key in values ? values[key] : match));
}

export function designTokens(design: Design): string[] {
  const keys = new Set<string>();
  for (const part of Object.values(design.parts)) {
    for (const layer of part.layers) {
      if (layer.kind === "text") for (const m of layer.text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)) keys.add(m[1]);
      if ((layer.kind === "text" || layer.kind === "shape") && layer.colorKey) keys.add(layer.colorKey);
      if (layer.kind === "image" && layer.srcKey) keys.add(layer.srcKey);
      if (layer.visibleWhen) keys.add(layer.visibleWhen.key);
    }
    if (part.backgroundKey) keys.add(part.backgroundKey);
  }
  return [...keys];
}

export function layerIsShown(layer: DesignLayer, values: FieldValues): boolean {
  if (layer.hidden) return false;
  if (!layer.visibleWhen) return true;
  return (values[layer.visibleWhen.key] ?? "") === layer.visibleWhen.equals;
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A color field's value wins when it is a valid hex color. */
export function resolveColor(base: string, key: string | undefined, values: FieldValues): string {
  const v = key ? (values[key] ?? "").trim() : "";
  return v && HEX.test(v) ? v : base;
}

export interface DesignIssue {
  message: string;
  partId?: string;
  layerId?: string;
}

/** A library pattern whose repeat is missing or unreadable. */
function brokenTile(p: PatternFill): boolean {
  return p.pattern === "tile" && (!p.patternTile || !isSvgPath(p.patternTile.d) || !(p.patternTile.w > 0) || !(p.patternTile.h > 0));
}

/** Problems that would make a run fail or come out wrong. */
export function validateDesign(design: Design, profile: GarmentProfile): DesignIssue[] {
  const issues: DesignIssue[] = [];
  if (design.profileId !== profile.id) issues.push({ message: "This design belongs to a different layout." });
  if (!design.name.trim()) issues.push({ message: "Give the design a name." });
  const keys = new Set([...profile.attributes.map((a) => a.key), "size"]);
  for (const key of designTokens(design)) {
    if (!keys.has(key)) issues.push({ message: `The design uses {${key}}, which is not a field on this layout.` });
  }
  const partIds = new Set(enabledPartsSorted(profile.parts).map((p) => p.id));
  for (const [partId, part] of Object.entries(design.parts)) {
    if (!partIds.has(partId) && part.layers.length) {
      issues.push({ message: "A part this design draws on is no longer on the layout.", partId });
    }
    if (part.backgroundPattern && brokenTile(part.backgroundPattern)) issues.push({ message: "The background pattern is damaged. Choose it again.", partId });
    for (const layer of part.layers) {
      if (layer.kind === "image" && !layer.src && !layer.srcKey) {
        issues.push({ message: `Image layer "${layer.name}" has no picture.`, partId, layerId: layer.id });
      }
      if (layer.kind === "vector" && (!layer.groups.length || layer.groups.some((g) => !isSvgPath(g.d)))) {
        issues.push({ message: `Traced art "${layer.name}" is empty or damaged. Trace it again.`, partId, layerId: layer.id });
      }
      if (layer.kind === "shape" && layer.shape === "path" && !isSvgPath(layer.path ?? "")) {
        issues.push({ message: `Shape "${layer.name}" has a broken outline.`, partId, layerId: layer.id });
      }
      if ((layer.kind === "shape" || layer.kind === "text" || layer.kind === "vector") && brokenTile(layer)) {
        issues.push({ message: `The pattern on "${layer.name}" is damaged. Choose it again.`, partId, layerId: layer.id });
      }
      if (layer.w <= 0 || layer.h <= 0) issues.push({ message: `Layer "${layer.name}" has no size.`, partId, layerId: layer.id });
    }
  }
  return issues;
}

/** Accepts the SVG path commands the element library uses (absolute and relative, any whitespace). */
export function isSvgPath(d: string): boolean {
  return /^\s*[Mm][\s\d.,eE+\-MmLlHhVvCcSsQqTtAaZz]*$/.test(d) && /\d/.test(d);
}
