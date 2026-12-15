import type { Design, DesignLayer, PartDesign, VectorGroup, VectorLayer } from "../design";
import { boxOf, mapD } from "./geom";

/**
 * Vector layers whose box is only as big as what they draw.
 *
 * An imported design's layers each span the whole part, so their selection box, handles and hit area sit around
 * empty space. Tightening moves the box in to the art and shifts the art inside it by the same amount, so nothing
 * moves on the garment: the drawn pixels stay exactly where they were.
 */

type Box4 = [number, number, number, number];

/** Where a group paints, in drawing units: its outline (with copies and outline width), cut by its clips. */
function groupBounds(g: VectorGroup): Box4 | null {
  const b = boxOf(g.d);
  if (!Number.isFinite(b.x0)) return null;
  let [x0, y0, x1, y1] = [b.x0, b.y0, b.x1, b.y1];
  if (g.at?.length) {
    const xs = g.at.map((p) => p[0]);
    const ys = g.at.map((p) => p[1]);
    [x0, x1, y0, y1] = [x0 + Math.min(0, ...xs), x1 + Math.max(0, ...xs), y0 + Math.min(0, ...ys), y1 + Math.max(0, ...ys)];
  }
  const pad = (g.stroke ?? 0) / 2;
  [x0, y0, x1, y1] = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
  for (const c of g.clips ?? []) {
    const cb = boxOf(c);
    if (!Number.isFinite(cb.x0)) continue;
    [x0, y0, x1, y1] = [Math.max(x0, cb.x0), Math.max(y0, cb.y0), Math.min(x1, cb.x1), Math.min(y1, cb.y1)];
  }
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}

/** Where the whole layer paints, in drawing units. */
export function artBounds(layer: Pick<VectorLayer, "groups">): Box4 | null {
  let out: Box4 | null = null;
  for (const g of layer.groups) {
    if (g.opacity !== undefined && g.opacity <= 0) continue;
    const b = groupBounds(g);
    if (!b) continue;
    out = out ? [Math.min(out[0], b[0]), Math.min(out[1], b[1]), Math.max(out[2], b[2]), Math.max(out[3], b[3])] : b;
  }
  return out;
}

/**
 * The layer with its box pulled in to its art. `aspect` is the part's width / height (its reference size), needed
 * for art that is fitted or cropped into its box; stretched art does not depend on it. Layers that are turned, sized
 * "keep" or already tight come back unchanged (the same object).
 */
export function tightenLayer<L extends DesignLayer>(layer: L, aspect = 1): L {
  if (layer.kind !== "vector" || layer.rotation || layer.sizing === "keep") return layer;
  const v = layer as unknown as VectorLayer;
  if (!v.vw || !v.vh || !(v.w > 0) || !(v.h > 0)) return layer;
  const art = artBounds(v);
  if (!art) return layer;
  // The art's mapping into its box, in box units (0..1 each way).
  const stretch = v.fit === "stretch";
  const cover = v.fit === "cover";
  const W = Math.max(1e-9, aspect) * v.w;
  const H = v.h;
  const s = cover ? Math.max(W / v.vw, H / v.vh) : Math.min(W / v.vw, H / v.vh);
  const toU = (ax: number) => (stretch ? ax / v.vw : ((W - v.vw * s) / 2 + ax * s) / W);
  const toV = (ay: number) => (stretch ? ay / v.vh : ((H - v.vh * s) / 2 + ay * s) / H);
  const fromU = (u: number) => (stretch ? u * v.vw : (u * W - (W - v.vw * s) / 2) / s);
  const fromV = (t: number) => (stretch ? t * v.vh : (t * H - (H - v.vh * s) / 2) / s);
  // Stretched and cropped art stops at the box, so the tight box never reaches past it.
  const clipped = stretch || cover || !!v.cropped;
  const u0 = clipped ? Math.max(0, toU(art[0])) : toU(art[0]);
  const u1 = clipped ? Math.min(1, toU(art[2])) : toU(art[2]);
  const t0 = clipped ? Math.max(0, toV(art[1])) : toV(art[1]);
  const t1 = clipped ? Math.min(1, toV(art[3])) : toV(art[3]);
  if (!(u1 > u0) || !(t1 > t0)) return layer;
  // Already tight (within half a percent): leave it alone.
  if (u0 < 0.005 && u1 > 0.995 && t0 < 0.005 && t1 > 0.995) return layer;
  const ax0 = fromU(u0);
  const ay0 = fromV(t0);
  const vw = fromU(u1) - ax0;
  const vh = fromV(t1) - ay0;
  const shift = (d: string) => mapD(d, (x, y) => [x - ax0, y - ay0]);
  const groups = v.groups.map((g) => ({ ...g, d: shift(g.d), ...(g.clips?.length ? { clips: g.clips.map(shift) } : {}) }));
  // A mirrored layer shows its art reversed inside the box, so the box comes in from the other side.
  const [bx0, bx1] = v.flipX ? [1 - u1, 1 - u0] : [u0, u1];
  const [by0, by1] = v.flipY ? [1 - t1, 1 - t0] : [t0, t1];
  return {
    ...layer,
    x: v.x + bx0 * v.w,
    y: v.y + by0 * v.h,
    w: (bx1 - bx0) * v.w,
    h: (by1 - by0) * v.h,
    vw,
    vh,
    groups,
    // Cropped art becomes stretched art over exactly the part that showed; fitted art keeps fitting its own box.
    fit: cover ? "stretch" : v.fit,
  };
}

/** Every vector layer of the part tightened; the same object when nothing changed. */
export function tightenPart(part: PartDesign, aspect = 1): PartDesign {
  let changed = false;
  const layers = part.layers.map((l) => {
    const t = tightenLayer(l, aspect);
    if (t !== l) changed = true;
    return t;
  });
  return changed ? { ...part, layers } : part;
}

/** Every part of the design tightened, each with its own width / height; the same object when nothing changed. */
export function tightenDesign(design: Design, aspects: Record<string, number>): Design {
  let changed = false;
  const parts: Record<string, PartDesign> = {};
  for (const [id, part] of Object.entries(design.parts)) {
    parts[id] = tightenPart(part, aspects[id] ?? 1);
    if (parts[id] !== part) changed = true;
  }
  return changed ? { ...design, parts } : design;
}
