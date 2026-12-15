import { type DesignLayer, type VectorGroup, type VectorLayer, vectorLayer } from "./design";
import { boxOf, emptyBox, type Box } from "./vectorImport/geom";
import { pieceNames } from "./vectorImport/styleName";
import { normalisePath } from "./vectorImport/svgIn";

/**
 * Merging a template's artwork by colour, so a design made from a template has a short, readable layer list.
 *
 * Solid pieces of one colour become one vector layer (each piece keeps its own see-through step as a group
 * opacity). Patterns, outlined shapes and multi-colour art stay as they are. A piece only joins a colour's layer when
 * nothing between them in the stack overlaps it, so the merged design paints exactly what the separate layers did.
 */

/** Artwork with more layers than this is merged by colour. */
export const MERGE_ABOVE = 10;

/** Drawing units: the panel is U tall and U × aspect wide, so turned pieces keep their angles. */
const U = 1000;

type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

/** Base units of the layer's box (0..bw, 0..bh) to panel drawing units: as drawLayer places, turns and mirrors it. */
function frame(l: DesignLayer, aspect: number): { m: M; bw: number; bh: number } {
  const bw = l.w * U * aspect;
  const bh = l.h * U;
  const t = ((l.rotation || 0) * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const m = mul(
    mul([1, 0, 0, 1, (l.x + l.w / 2) * U * aspect, (l.y + l.h / 2) * U], [c, s, -s, c, 0, 0]),
    mul([l.flipX ? -1 : 1, 0, 0, l.flipY ? -1 : 1, 0, 0], [1, 0, 0, 1, -bw / 2, -bh / 2]),
  );
  return { m, bw, bh };
}

const rectD = (w: number, h: number) => `M0 0L${w} 0L${w} ${h}L0 ${h}Z`;
const ellipseD = (w: number, h: number) => `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 0 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 0 0 ${h / 2}Z`;

/** Box of the layer's box corners, turned, plus a margin (for outlines). */
function cornerBox(l: DesignLayer, aspect: number, margin = 0): Box {
  const { m } = frame(l, aspect);
  return grow(boxOf(normalisePath(rectD(l.w * U * aspect, l.h * U), m)), margin);
}

const grow = (b: Box, k: number): Box => ({ x0: b.x0 - k, y0: b.y0 - k, x1: b.x1 + k, y1: b.y1 + k });
const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const clipTo = (a: Box, b: Box): Box => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

interface Piece {
  colour: string;
  groups: VectorGroup[];
  box: Box;
}

/** Whether a layer is plain enough to merge: no pattern, shadow, clip, condition, hidden state or colour field. */
function plain(l: DesignLayer): boolean {
  return !l.hidden && !l.locked && !l.shadow && !l.clip && !l.visibleWhen && !("pattern" in l && l.pattern) && !("colorKey" in l && l.colorKey);
}

/** A solid one-colour layer as panel-space groups, or null when it must stay a layer of its own. */
function piece(l: DesignLayer, aspect: number): Piece | null {
  if (!plain(l)) return null;
  const alpha = Math.max(0, Math.min(1, l.opacity));
  const op = (g?: number) => {
    const o = alpha * (g ?? 1);
    return o < 1 ? { opacity: o } : {};
  };
  const { m, bw, bh } = frame(l, aspect);
  if (l.kind === "shape") {
    if (l.strokeWidth > 0 || (l.shape === "rect" && l.radius > 0) || (l.shape === "path" && !l.path)) return null;
    if (!/^#[0-9a-f]{6}$/i.test(l.fill)) return null;
    const local = l.shape === "ellipse" ? ellipseD(bw, bh) : l.shape === "path" ? l.path! : rectD(bw, bh);
    const k: M = l.shape === "path" ? [bw / 100, 0, 0, bh / 100, 0, 0] : [1, 0, 0, 1, 0, 0];
    const d = normalisePath(local, mul(m, k));
    const colour = l.fill.toLowerCase();
    return { colour, groups: [{ color: colour, original: colour, share: 0, d, ...op() }], box: boxOf(d) };
  }
  if (l.kind === "vector") {
    if (l.fit !== "stretch" || !l.vw || !l.vh || !l.groups.length) return null;
    const colours = new Set(l.groups.map((g) => g.color.toLowerCase()));
    if (colours.size !== 1 || l.groups.some((g) => g.at?.length || !/^#[0-9a-f]{6}$/i.test(g.color))) return null;
    const sx = bw / l.vw;
    const sy = bh / l.vh;
    const k = mul(m, [sx, 0, 0, sy, 0, 0]);
    // Stretched art stops at its box: keep that edge as a clip.
    const edge = normalisePath(rectD(l.vw, l.vh), k);
    const edgeBox = boxOf(edge);
    const colour = [...colours][0];
    const box = emptyBox();
    const groups = l.groups.map((g): VectorGroup => {
      const d = normalisePath(g.d, k);
      const own = boxOf(g.d);
      const inside = own.x0 >= 0 && own.y0 >= 0 && own.x1 <= l.vw && own.y1 <= l.vh;
      const clips = [...(g.clips ?? []).map((c) => normalisePath(c, k)), ...(inside ? [] : [edge])];
      const b = clipTo(grow(boxOf(d), g.stroke ? g.stroke * Math.sqrt(sx * sy) : 0), edgeBox);
      [box.x0, box.y0, box.x1, box.y1] = [Math.min(box.x0, b.x0), Math.min(box.y0, b.y0), Math.max(box.x1, b.x1), Math.max(box.y1, b.y1)];
      return {
        color: colour,
        original: g.original ?? colour,
        share: g.share ?? 0,
        d,
        ...op(g.opacity),
        ...(g.evenOdd ? { evenOdd: true } : {}),
        ...(g.stroke ? { stroke: g.stroke * Math.sqrt(sx * sy) } : {}),
        ...(clips.length ? { clips } : {}),
      };
    });
    return { colour, groups, box };
  }
  return null;
}

/** Where a layer that stays on its own paints, for the overlap test. */
function reach(l: DesignLayer, aspect: number): Box {
  const stroke = l.kind === "shape" && l.strokeWidth > 0 ? l.strokeWidth * Math.min(l.w * U * aspect, l.h * U) : 0;
  return cornerBox(l, aspect, stroke + 1);
}

interface Slot {
  colour?: string;
  layer?: DesignLayer;
  pieces: Piece[];
  box: Box;
}

/**
 * The artwork layers with every colour's solid pieces merged where the stack allows. `aspect` is the panel's
 * width ÷ height. Layers that are not merged come back unchanged; the order of everything is kept.
 */
export function mergeByColour(layers: DesignLayer[], aspect = 0.8): DesignLayer[] {
  const slots: Slot[] = [];
  for (const l of layers) {
    const p = piece(l, aspect);
    if (!p) {
      slots.push({ layer: l, pieces: [], box: reach(l, aspect) });
      continue;
    }
    let j = slots.length - 1;
    while (j >= 0 && slots[j].colour !== p.colour) j--;
    // Joining moves the piece down to slot j: only allowed when nothing it would pass under overlaps it.
    if (j >= 0 && !slots.slice(j + 1).some((s) => meet(s.box, p.box))) {
      const s = slots[j];
      s.pieces.push(p);
      s.box = { x0: Math.min(s.box.x0, p.box.x0), y0: Math.min(s.box.y0, p.box.y0), x1: Math.max(s.box.x1, p.box.x1), y1: Math.max(s.box.y1, p.box.y1) };
    } else slots.push({ colour: p.colour, layer: l, pieces: [p], box: p.box });
  }
  const merged = slots.filter((s) => s.pieces.length > 1);
  const arts = merged.map((s) => ({ vw: U * aspect, vh: U, groups: s.pieces.flatMap((p) => p.groups) }));
  const names = pieceNames(arts);
  const out: DesignLayer[] = [];
  for (const s of slots) {
    if (s.pieces.length <= 1) {
      out.push(s.layer!);
      continue;
    }
    const k = merged.indexOf(s);
    const art = arts[k];
    const share = 1 / art.groups.length;
    const layer: VectorLayer = vectorLayer(
      { vw: art.vw, vh: art.vh, groups: art.groups.map((g) => ({ ...g, share })) },
      { name: names[k], x: 0, y: 0, w: 1, h: 1, fit: "stretch", sizing: "stretch", opacity: 1 },
    );
    out.push(layer);
  }
  return out;
}
