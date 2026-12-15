import { ART_ELEMENTS, ART_TILES, type Tex } from "./esportsArt";
import type { PatternDef, ShapeDef } from "./elements";
import { fitPath } from "./esportsGeometry";

/**
 * The studied esports set: one element per reference design 1–100 (docs/esports-kb) and 20 seamless
 * textures. The artwork is original, painted in scripts/art, vectorized with the image-to-svg skill and
 * refit as smooth curves (see scripts/art/vectorkit.py). Regenerate with scripts/art/build.py.
 *
 * Side pieces are drawn for the left side only; templates place a mirrored copy on the right.
 */

const ESPORTS = ["esports" as const];
const PANEL_ASPECT = 0.8;

function bounds(d: string) {
  const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const xs = nums.map((p) => p[0]);
  const ys = nums.map((p) => p[1]);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

/** The artwork holds thousands of long paths: each one is refit the first time it is read, not at startup. */
function lazyPath(shape: Omit<ShapeDef, "path">, d: string, square: boolean): ShapeDef {
  let path: string | undefined;
  return Object.defineProperty(shape, "path", { enumerable: true, get: () => (path ??= fitPath(d, square)) }) as ShapeDef;
}

export const REF_SHAPES: ShapeDef[] = ART_ELEMENTS.map((a) => {
  let { w, h } = a.box;
  if (w === undefined || h === undefined) {
    const { w: bw, h: bh } = bounds(a.d);
    const aspect = bw / bh;
    w ??= ((h ?? 0.3) * aspect) / PANEL_ASPECT;
    h ??= (w * PANEL_ASPECT) / aspect;
  }
  return lazyPath(
    {
      madeFor: ESPORTS,
      id: `es-ref-${a.id}`,
      label: a.label,
      group: a.group,
      box: { x: a.box.x, y: a.box.y, w: Math.min(1, w), h: Math.min(1, h) },
      square: a.square,
    },
    a.d,
    a.square,
  );
});

/** Per reference design: its own palette (if recorded) and the ids of its extra pieces, in drawing order. */
export interface RefPiece {
  id: string;
  /** Colour role in the design's template: a, b (accents), m (base), l (lettering), t (a tone of the base). */
  role: string;
  z: number;
  /** Also place a flipped copy on the other side; undefined means only pieces drawn against the seam. */
  mirror?: boolean;
  /** See-through pieces (shading, line patterns); opaque when absent. */
  opacity?: number;
}
export const REF_DESIGNS: Record<number, { colors?: [string, string, string, string]; texture?: Tex | Tex[]; pieces: RefPiece[] }> = {};
for (const a of ART_ELEMENTS) {
  const r = (REF_DESIGNS[a.n] ??= { pieces: [] });
  if (a.colors) r.colors = a.colors;
  if (a.texture) r.texture = a.texture;
  r.pieces.push({ id: `es-ref-${a.id}`, role: a.role, z: a.z, mirror: a.mirror, ...(a.opacity !== undefined ? { opacity: a.opacity } : {}) });
}
for (const r of Object.values(REF_DESIGNS)) r.pieces.sort((p, q) => p.z - q.z);

/**
 * A family: the pieces one reference design was cut into that make one motif (the same name but for a step or fade
 * number, like "Pale streak fade 1…72"). The library offers each family as one finished element, drawn as in the
 * design; its pieces stay defined for the templates that draw with them.
 */
export function familyStem(label: string): string {
  return label
    .replace(/\s*\d+%$/, "")
    .replace(/\s+(fade|step|level)?\s*\d+$/i, "")
    .replace(/\s+(fade|step|level)$/i, "")
    .trim();
}

const PAIR = /(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g;
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Panel units: the esports pieces were measured on a panel 100 wide and 125 tall. */
const PW = 100;
const PH = 100 / PANEL_ASPECT;

function roleColor(role: string, colors: [string, string, string, string] | undefined): string {
  if (role.startsWith("#")) return role;
  if (!colors) return "#c2410c";
  const [main, a, b, l] = colors;
  return ({ a, b, m: main, t: main, l } as Record<string, string>)[role] ?? a;
}

function combinedShape(stem: string, members: { a: (typeof ART_ELEMENTS)[number]; s: ShapeDef }[]): ShapeDef {
  const boxes = members.map((m) => m.s.box!);
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const vw = r2((x1 - x0) * PW);
  const vh = r2((y1 - y0) * PH);
  const colors = members.find((m) => m.a.colors)?.a.colors ?? REF_DESIGNS[members[0].a.n]?.colors;
  const fades = members.some((m) => /\b(fade|step|level)\b|\d+%$/i.test(m.a.label));
  let art: ShapeDef["art"];
  let path: string | undefined;
  const build = () => {
    const groups = [...members]
      .sort((p, q) => p.a.z - q.a.z)
      .map(({ a, s }) => {
        const b = s.box!;
        // The piece as the templates place it: its outline fitted to its box, then moved into the family's frame.
        const d = s.path.replace(PAIR, (_m, x: string, y: string) => `${r2((b.x - x0) * PW + (Number(x) / 100) * b.w * PW)} ${r2((b.y - y0) * PH + (Number(y) / 100) * b.h * PH)}`);
        const color = roleColor(a.role, colors);
        return { color, original: color, share: 1 / members.length, d, ...(a.opacity !== undefined && a.opacity < 1 ? { opacity: a.opacity } : {}) };
      });
    art = { vw, vh, groups };
    path = fitPath(groups.map((g) => g.d).join(""), false);
  };
  const def = {
    madeFor: ESPORTS,
    id: `es-set-${members[0].a.id}`,
    label: fades && !/fade|shading|glow|wash/i.test(stem) ? `${stem} fade` : stem,
    group: members[0].s.group,
    box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
    square: false,
  } as ShapeDef;
  Object.defineProperty(def, "art", { enumerable: true, get: () => (art ?? build(), art) });
  Object.defineProperty(def, "path", { enumerable: true, get: () => (path ?? build(), path!) });
  return def;
}

/** Each family of two or more pieces as one element, and the ids of the pieces it stands for. */
export const REF_SETS: ShapeDef[] = [];
export const REF_SET_MEMBERS = new Set<string>();
/** For each family element, where it goes in the library: just before its first piece. */
export const REF_SET_BEFORE = new Map<string, ShapeDef>();
{
  const families = new Map<string, { a: (typeof ART_ELEMENTS)[number]; s: ShapeDef }[]>();
  ART_ELEMENTS.forEach((a, i) => {
    const key = `${a.n}|${familyStem(a.label)}`;
    const list = families.get(key) ?? [];
    list.push({ a, s: REF_SHAPES[i] });
    families.set(key, list);
  });
  for (const [key, members] of families) {
    if (members.length < 2) continue;
    const set = combinedShape(key.slice(key.indexOf("|") + 1), members);
    REF_SETS.push(set);
    REF_SET_BEFORE.set(members[0].s.id, set);
    for (const m of members) REF_SET_MEMBERS.add(m.s.id);
  }
}

export const REF_SHAPE_GROUPS = [...new Set(ART_ELEMENTS.map((a) => a.group))];

export const REF_PATTERNS: PatternDef[] = ART_TILES.map((t) => ({
  madeFor: ESPORTS,
  id: `es-tx-${t.id}`,
  label: t.label,
  category: t.category,
  tags: `esports gaming ${t.tags}`,
  kind: "tile",
  scale: t.scale,
  angle: t.angle,
  tile: { d: t.d, w: 100, h: 100 },
}));

export const REF_PATTERN_GROUPS = [...new Set(ART_TILES.map((t) => t.category))];
