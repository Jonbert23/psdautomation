import type { MadeForId } from "./madeFor";
import type { Tex } from "./esportsArt";
import type { DesignTemplate, RecipeLayer, TemplateType } from "./designTemplates";
import { REF_DESIGNS, REF_SHAPES } from "./esportsElements";
import { ESPORTS_PATTERNS } from "./esportsLibrary";
import { ORIGINAL_DESIGNS } from "./esportsOriginals";
import { TEST_DESIGNS } from "./esportsTestDesigns";
import { categoryOf, TEMPLATE_CATEGORIES } from "./templateCategories";

/**
 * Esports & gaming templates: one per design drawn in scripts/art (its hero piece plus its own extra pieces, in its
 * own colours and texture). The library was cleared on 2026-12-13 to start over, so there are none until the first
 * new design is built. Templates follow the research (docs/esports-kb/SYNTHESIS.md): a dark or bold base, one accent
 * plus one secondary colour, the team name on the chest, and a back with the player's name and number kept readable.
 */

interface Palette {
  label: string;
  /** Base, accent, second accent, lettering. */
  c: [string, string, string, string];
}

const PALETTES: Palette[] = [
  { label: "Inferno", c: ["#141414", "#e0161c", "#f2741c", "#ffffff"] },
  { label: "Ice", c: ["#0e1e4a", "#2ab8e8", "#ffffff", "#ffffff"] },
  { label: "Toxic", c: ["#0f1511", "#3ae83a", "#0e6a24", "#ffffff"] },
  { label: "Royal violet", c: ["#141218", "#8a3ae8", "#c8b8f8", "#ffffff"] },
  { label: "Gold reserve", c: ["#141414", "#c9a04a", "#4a4236", "#f2e6c8"] },
  { label: "Arctic", c: ["#f2f2f2", "#1e4ae8", "#141414", "#141414"] },
  { label: "Ember", c: ["#161412", "#f2741c", "#ffd9b0", "#ffffff"] },
  { label: "Abyss", c: ["#0f1618", "#2ad1c8", "#0e5a58", "#ffffff"] },
  { label: "Synthwave", c: ["#120f1e", "#e82ab8", "#6a5ae8", "#ffffff"] },
  { label: "Crimson", c: ["#b8102a", "#141414", "#ffffff", "#ffffff"] },
  { label: "Volt", c: ["#121412", "#d8f21c", "#5a6a10", "#ffffff"] },
  { label: "Blood on bone", c: ["#f2f2f2", "#d41a1c", "#141414", "#141414"] },
  { label: "Cobalt", c: ["#1e3aa8", "#ffffff", "#f2741c", "#ffffff"] },
  { label: "Monochrome", c: ["#262626", "#a3a3a3", "#ffffff", "#ffffff"] },
  { label: "Amethyst", c: ["#5a2ab8", "#141414", "#e8d8ff", "#ffffff"] },
  { label: "Heritage green", c: ["#ece4c8", "#1e4a38", "#c9a46a", "#1e4a38"] },
  { label: "Blaze", c: ["#f2741c", "#141414", "#ffffff", "#141414"] },
  { label: "Heritage maroon", c: ["#ece4c8", "#6a1a1e", "#c9a46a", "#6a1a1e"] },
];

/** Lettering families from the research: angular display, tech, wide, stencil, condensed sport, college, gothic, brush. */
const TYPE: Record<string, TemplateType> = {
  angular: { team: "russo-one", number: "russo-one", name: "chakra-petch" },
  tech: { team: "orbitron", teamWeight: 900, number: "teko", numberWeight: 600, name: "orbitron", teamSpacing: 0.08 },
  wide: { team: "audiowide", number: "teko", numberWeight: 700, name: "audiowide", teamSpacing: 0.05 },
  military: { team: "black-ops-one", number: "saira-stencil", name: "black-ops-one" },
  condensed: { team: "teko", teamWeight: 700, number: "anton", numberWeight: 400, name: "teko", nameWeight: 600, teamSpacing: 0.06 },
  classic: { team: "bebas-neue", teamWeight: 400, number: "anton", numberWeight: 400, name: "oswald", teamSpacing: 0.08 },
  college: { team: "graduate", number: "graduate", name: "oswald" },
  gothic: { team: "pirata-one", number: "russo-one", name: "pirata-one", teamSpacing: 0.02 },
  brush: { team: "permanent-marker", number: "anton", numberWeight: 400, name: "permanent-marker", teamSpacing: 0.02 },
};


/** Background textures: every repeat pattern that works tone-on-tone, so no two templates share one. */
const TEXTURES = ESPORTS_PATTERNS.filter((p) => !p.fade && !["gradient", "radial", "metallic"].includes(p.kind)).map((p) => p.id);

interface Ctx {
  a: string;
  b: string;
  main: string;
  /** The same colours under the short names reference pieces use: m (base), l (lettering), t (a tone of the base). */
  m: string;
  l: string;
  t: string;
}

/** The base colour moved a little toward white (dark bases) or black (light ones): a tone-on-tone ink. */
function tone(hex: string): string {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const dark = v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114 < 128;
  return "#" + v.map((c) => Math.round(dark ? c + (255 - c) * 0.1 : c * 0.9).toString(16).padStart(2, "0")).join("");
}

type Box = [number, number, number, number];

const BLADES = "Blades & claws";
const YOKES = "Yokes & armour";
const SASHES = "Sashes & splits";
const TECH = "Tech & HUD";

type Entry = [name: string, group: string, type: string, layers: (c: Ctx) => RecipeLayer[]];


/* ───────── Studied designs: one template per reference element (designs 1–100), each with its own support piece ───────── */

const GROUP_OF: Record<string, string> = {
  "Blades & swooshes": BLADES,
  "Side panels & frames": YOKES,
  "Splits & sashes": SASHES,
  "HUD & tech": TECH,
};
const TYPE_OF: Record<string, string[]> = {
  [BLADES]: ["angular", "wide", "condensed"],
  [YOKES]: ["classic", "college", "tech"],
  [SASHES]: ["condensed", "classic", "angular"],
  [TECH]: ["tech", "wide", "military"],
};

type Def = (typeof REF_SHAPES)[number];
const boxOf = (d: Def): Box => [d.box!.x, d.box!.y, d.box!.w, d.box!.h];
/** A side piece (drawn against the left seam) is placed with its mirror; anything else once. */
const isSide = (b: Box) => b[0] < 0.05 && b[0] + b[2] <= 0.55;
const regions = (b: Box): Box[] => (isSide(b) ? [b, [1 - b[0] - b[2], b[1], b[2], b[3]]] : [b]);
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
const place = (d: Def, fill: string, mirror?: boolean, opacity?: number): RecipeLayer[] => {
  const b = boxOf(d);
  const l: RecipeLayer = { shape: d.id, box: b, fill, ...(opacity !== undefined ? { opacity } : {}) };
  return (mirror ?? isSide(b)) ? [l, { ...l, box: [1 - b[0] - b[2], b[1], b[2], b[3]], flip: true }] : [l];
};

/** Templates made from a reference design keep that design's colours, when recorded. */
const OWN_COLORS = new Map<string, [string, string, string, string]>();
/** An original's own "Made for" kinds, by name (others are esports). */
const OWN_MADE_FOR = new Map<string, MadeForId[]>();
/**
 * …and its own background texture: [pattern, scale, opacity, ink colour (default white on dark, black on light),
 * band centre]. With a band centre (panel units, 0-125) the texture only shows in a band two tiles tall around it,
 * strongest in the middle and fading out up and down.
 */
const OWN_TEXTURE = new Map<string, Tex[]>();

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function studied(): Entry[] {
  const used = new Set<string>();
  const heroes = REF_SHAPES.filter((s) => /^es-ref-\d{3}$/.test(s.id));
  return heroes.map((hero, i) => {
    const ref = REF_DESIGNS[Number(hero.id.slice(-3))];
    const pieces = ref?.pieces ?? [];
    const hb = regions(boxOf(hero));
    let support = heroes[(i + 1) % heroes.length];
    for (let j = 1; j < heroes.length; j++) {
      const c = heroes[(i + j * 37) % heroes.length];
      if (c === hero || c.group === hero.group) continue;
      const cb = regions(boxOf(c));
      const clash = hb.some((a) => cb.some((b) => overlap(a, b) > 0.15 * Math.min(a[2] * a[3], b[2] * b[3])));
      if (!clash) {
        support = c;
        break;
      }
    }
    // Art groups with no template group of their own (their old groups were deleted) go under Blades & claws.
    const group = GROUP_OF[hero.group] ?? BLADES;
    let name = hero.label.replace(/\b\w/g, (m) => m.toUpperCase());
    while (used.has(name)) name += " II";
    used.add(name);
    const types = TYPE_OF[group] ?? ["angular"];
    if (ref?.colors) OWN_COLORS.set(name, ref.colors);
    if (ref?.texture) OWN_TEXTURE.set(name, (Array.isArray(ref.texture[0]) ? ref.texture : [ref.texture]) as Tex[]);
    // A design with its own extra pieces is rebuilt from them (the second-accent pieces go underneath);
    // otherwise the hero gets a supporting piece from another design.
    const layers =
      pieces.length > 1
        ? (c: Ctx) => pieces.flatMap((p) => place(REF_SHAPES.find((s) => s.id === p.id)!, (p.role.startsWith("#") ? p.role : c[p.role as keyof Ctx]) ?? c.a, p.mirror, p.opacity))
        : (c: Ctx) => [...place(hero, c.a), ...place(support, c.b)];
    return [name, group, types[i % types.length], layers] as Entry;
  });
}


/**
 * Designs composed from the Design Knowledge Library: their own colours, no automatic background texture. Each sits in
 * its own style category (`group`, e.g. "Tech & HUD"); older ones still say "Original designs".
 */
function originals(): Entry[] {
  return ORIGINAL_DESIGNS.map((o) => {
    OWN_COLORS.set(o.name, o.colors);
    OWN_TEXTURE.set(o.name, [["none", 0, 0]]);
    if (o.madeFor?.length) OWN_MADE_FOR.set(o.name, o.madeFor);
    return [o.name, categoryOf(o.group), o.type, () => o.layers] as Entry;
  });
}

/** Style categories used by originals beyond the built-in ones, in first-use order. */
const ORIGINAL_CATEGORIES = [...new Set(ORIGINAL_DESIGNS.map((o) => categoryOf(o.group)))];

/** Test designs: last, so the templates before them keep their palettes and textures. */
function tests(): Entry[] {
  return TEST_DESIGNS.map((o) => {
    OWN_COLORS.set(o.name, o.colors);
    OWN_TEXTURE.set(o.name, [["none", 0, 0]]);
    return [o.name, categoryOf(o.group), o.type, () => o.layers] as Entry;
  });
}

const ALL: Entry[] = [...originals(), ...studied(), ...tests()];

/**
 * No two templates share a surface: when a texture (pattern, angle and size) is already taken, it is turned
 * another 15 degrees until it is free, so a pattern used by several designs reads differently on each.
 */
const takenSurfaces = new Set<string>();
/**
 * A texture in a band around `centre` (panel units): two boxes, each exactly one tile tall, so their tiles line up
 * across the join; the upper one fades out upwards, the lower one downwards. (A box's tile is its size times its
 * shorter side, which here is its height: size 1 keeps the tile at the full-panel scale.)
 */
function bandOf(surface: RecipeLayer, scale: number, centre: number, tiles = 1): RecipeLayer[] {
  const t = (tiles * scale * 100) / 125;
  const c = centre / 125;
  return [
    { ...surface, box: [0, c - t, 1, t], size: 1 / tiles, fade: ["opacity", 270] },
    { ...surface, box: [0, c, 1, t], size: 1 / tiles, fade: ["opacity", 90] },
  ];
}

function claimSurface(l: RecipeLayer): RecipeLayer {
  const key = (x: RecipeLayer) => `${x.pattern} ${x.angle ?? ""} ${x.size ?? ""}`;
  let out = l;
  for (let turn = 1; takenSurfaces.has(key(out)) && turn < 12; turn++) out = { ...l, angle: ((l.angle ?? 0) + turn * 15) % 180 };
  takenSurfaces.add(key(out));
  return out;
}


/**
 * The back, seen from behind: a piece that starts on the front's left carries on from the back's right, as on a
 * sublimated kit that wraps the body. Every piece keeps its full colour.
 */
function backOf(layers: RecipeLayer[]): RecipeLayer[] {
  return layers.map((l) => {
    if (!l.box) return l;
    const [x, y, w, h] = l.box;
    const mirrored: RecipeLayer = { ...l, box: [1 - x - w, y, w, h], flip: !l.flip, ...(l.rotation ? { rotation: -l.rotation } : {}) };
    return mirrored;
  });
}

function isDark(hex: string): boolean {
  return parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114 < 128;
}

function build(): DesignTemplate[] {
  const ids = new Set<string>();
  return ALL.map(([name, group, type, layers], i) => {
    const own = OWN_COLORS.get(name);
    const p = own ? { label: "", c: own } : PALETTES[(i * 7) % PALETTES.length];
    const [main, a, b] = p.c;
    const dark = isDark(main);
    // Tone-on-tone texture: white on a dark base, black on a light one, kept soft. Each template has its own.
    // Past the end of the list a texture comes round again, turned and scaled so it reads as a different surface.
    const again = i >= TEXTURES.length;
    const texture: RecipeLayer | undefined = TEXTURES.length
      ? { pattern: TEXTURES[i % TEXTURES.length], ink: dark ? "#ffffff" : "#000000", opacity: dark ? 0.09 : 0.07, ...(again ? { angle: 45, size: Math.min(0.5, (ESPORTS_PATTERNS.find((q) => q.id === TEXTURES[i % TEXTURES.length])?.scale ?? 0.05) * 1.8) } : {}) }
      : undefined;
    // A design's own textures, bottom to top: [pattern, scale, opacity, ink, band centre, band half-height in tiles].
    const ownTex = OWN_TEXTURE.get(name)?.filter((x) => x[0] !== "none");
    const surfaces: RecipeLayer[] = ownTex
      ? ownTex.flatMap((x) => {
          const s: RecipeLayer = { pattern: x[0], ink: x[3] ?? (dark ? "#ffffff" : "#000000"), opacity: x[2], size: x[1] };
          return x[4] !== undefined ? bandOf(s, x[1], x[4], x[5] ?? 1) : ownTex.length === 1 ? [claimSurface(s)] : [s];
        })
      : texture
        ? [texture]
        : [];
    const front = [...surfaces, ...layers({ a, b, main, m: main, l: p.c[3], t: tone(main) })];
    return {
      madeFor: OWN_MADE_FOR.get(name) ?? ["esports"],
      id: (() => {
        let id = `es-${slug(name)}`;
        while (ids.has(id)) id += "-b";
        ids.add(id);
        return id;
      })(),
      name: p.label ? `${p.label} ${name}` : name,
      group,
      colors: p.c,
      layers: front,
      back: backOf(front),
      type: TYPE[type],
    };
  });
}

export const ESPORTS_TEMPLATE_GROUPS = [
  ...new Set([BLADES, YOKES, SASHES, TECH, ...TEMPLATE_CATEGORIES.filter((c) => ORIGINAL_CATEGORIES.includes(c) || TEST_DESIGNS.some((t) => t.group === c)), ...ORIGINAL_CATEGORIES]),
];

export const ESPORTS_TEMPLATES: DesignTemplate[] = build();
