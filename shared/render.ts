/**
 * The built-in renderer: one drawing routine used by the Studio editor, the dev preview and the
 * background export worker, so what the editor shows is what the files contain.
 *
 * It follows the Photoshop engine (photoshop/engine.jsx) step for step:
 *  - parts sit in a row with a 5 px gap, or at their saved offsets (shared/layout.ts);
 *  - each PNG preset is placed with its visible pixels' top-left corner at the part's spot;
 *  - the part's artwork fills the preset's visible bounds and is clipped to the preset
 *    when the part has "clipping mask" on;
 *  - the canvas is the union of the presets' full PNG sizes; DPI is the highest preset DPI.
 */
import { cropOf } from "./imageCrop";
import { clipBases, layerVisibleInGroup } from "./layerOps";
import { seededRandom } from "./seededRandom";
import { bezierAt, cubic, hasPathOps, penToD, segments, type PenPath } from "./penPath";
import type { GarmentProfile } from "./types";
import type { Rect } from "./imageMeta";
import { documentPlacements, layoutBounds, layoutPlacements, enabledPartsSorted } from "./layout";
import {
  type Design,
  type DesignLayer,
  type EraseStroke,
  type FieldValues,
  type PartDesign,
  type PatternFill,
  type VectorGroup,
  fillTokens,
  fontFamily,
  fontWeight,
  layerIsShown,
  resolveColor,
} from "./design";

export interface PanelAsset {
  partId: string;
  /** Full PNG size. */
  width: number;
  height: number;
  /** Opaque pixels of the preset at this size. */
  bounds: Rect;
  /** Opaque pixels of the same part's preset at the design's reference size. */
  refBounds: Rect;
  dpi: number;
  image: CanvasImageSource;
}

export type ImageLookup = (src: string) => CanvasImageSource | undefined;
export type CanvasFactory = (width: number, height: number) => HTMLCanvasElement | OffscreenCanvas;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface LayerFrame {
  /** Centre of the box in artwork pixels. */
  cx: number;
  cy: number;
  /** Size the layer is drawn at before scaling (its size at the reference size). */
  baseW: number;
  baseH: number;
  sx: number;
  sy: number;
}

/**
 * Where a layer lands on a panel at one size.
 * stretch: the box follows the panel's width and height independently (what Photoshop does to a PSD part).
 * keep: the box scales evenly by the smaller of the two changes, so circles stay round.
 */
export function layerFrame(layer: Pick<DesignLayer, "x" | "y" | "w" | "h" | "sizing">, panel: { w: number; h: number }, ref: { w: number; h: number }): LayerFrame {
  const baseW = layer.w * ref.w;
  const baseH = layer.h * ref.h;
  const cx = (layer.x + layer.w / 2) * panel.w;
  const cy = (layer.y + layer.h / 2) * panel.h;
  if (layer.sizing === "keep") {
    const s = Math.min(panel.w / ref.w, panel.h / ref.h);
    return { cx, cy, baseW, baseH, sx: s, sy: s };
  }
  return { cx, cy, baseW, baseH, sx: baseW ? (layer.w * panel.w) / baseW : 1, sy: baseH ? (layer.h * panel.h) / baseH : 1 };
}

/** The box a layer occupies on the panel at this size, in artwork pixels (before rotation). */
export function layerBox(layer: DesignLayer, panel: { w: number; h: number }, ref: { w: number; h: number }): Rect {
  const f = layerFrame(layer, panel, ref);
  const w = f.baseW * f.sx;
  const h = f.baseH * f.sy;
  return { x: f.cx - w / 2, y: f.cy - h / 2, w, h };
}

/** The real text a layer prints for one garment. */
export function layerText(layer: Extract<DesignLayer, { kind: "text" }>, values: FieldValues): string {
  const text = fillTokens(layer.text, values);
  return layer.uppercase ? text.toUpperCase() : text;
}

function drawText(ctx: Ctx, layer: Extract<DesignLayer, { kind: "text" }>, w: number, h: number, values: FieldValues) {
  if (layer.slant || (layer.squeeze && layer.squeeze !== 1)) {
    // Set upright and at its normal width in a box of the matching size, then leaned and narrowed as a whole.
    const { slant = 0, squeeze = 1, ...plain } = layer;
    ctx.save();
    ctx.transform(squeeze, 0, -slant, 1, (slant * h) / 2, 0);
    drawText(ctx, plain, w / squeeze, h, values);
    ctx.restore();
    return;
  }
  const text = layerText(layer, values);
  if (!text.trim()) return;
  const family = fontFamily(layer.font);
  const weight = fontWeight(layer.font, layer.weight);
  let size = h;
  const setFont = () => {
    ctx.font = `${weight} ${size}px "${family}"`;
    (ctx as CanvasRenderingContext2D).letterSpacing = `${layer.letterSpacing * size}px`;
  };
  setFont();
  let m = ctx.measureText(text);
  const pad = layer.strokeWidth * size;
  if (layer.shrinkToFit && m.width + pad * 2 > w && m.width > 0) {
    size = size * (w / (m.width + pad * 2));
    setFont();
    m = ctx.measureText(text);
  }
  const ascent = m.fontBoundingBoxAscent ?? size * 0.8;
  const descent = m.fontBoundingBoxDescent ?? size * 0.2;
  const y = h / 2 + (ascent - descent) / 2;
  const x = layer.align === "left" ? pad : layer.align === "right" ? w - pad : w / 2;
  ctx.textAlign = layer.align;
  ctx.textBaseline = "alphabetic";
  if (layer.strokeWidth > 0) {
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.lineWidth = layer.strokeWidth * size * 2;
    ctx.strokeStyle = layer.strokeColor;
    ctx.strokeText(text, x, y);
  }
  const fill = resolveColor(layer.color, layer.colorKey, values);
  if (!layer.pattern) {
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    return;
  }
  // Patterned letters: the text colour plus the pattern are painted on a spare canvas and cut to the letters.
  // Letters that run past the box (long names without shrinking) keep the plain text colour there.
  const mx = w * 0.5 + h;
  const my = h;
  paintInside(
    ctx,
    { x: -mx, y: -my, w: w + mx * 2, h: h + my * 2 },
    (c) => {
      c.fillStyle = fill;
      c.fillRect(-mx, -my, w + mx * 2, h + my * 2);
      c.save();
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      drawPattern(c, layer, w, h, fill);
      c.restore();
    },
    (c) => {
      c.font = ctx.font;
      (c as CanvasRenderingContext2D).letterSpacing = (ctx as CanvasRenderingContext2D).letterSpacing;
      c.textAlign = layer.align;
      c.textBaseline = "alphabetic";
      c.fillStyle = "#000";
      c.fillText(text, x, y);
    },
    () => {
      ctx.fillStyle = fill;
      ctx.fillText(text, x, y);
    },
  );
}

/**
 * Paints `paint` only where `mask` draws, both in the current coordinates, then lays the result on `ctx` (its
 * opacity and shadow apply as usual). The area is `box`, in the current coordinates. `fallback` draws instead when
 * no spare canvas can be made.
 */
function paintInside(ctx: Ctx, box: Rect, paint: (c: Ctx) => void, mask: (c: Ctx) => void, fallback: () => void) {
  const m = ctx.getTransform();
  const pts = [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[1]))));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(Math.max(...pts.map((p) => p[0]))));
  const y1 = Math.min(ctx.canvas.height, Math.ceil(Math.max(...pts.map((p) => p[1]))));
  if (x1 <= x0 || y1 <= y0) return;
  const off = makeCanvas(x1 - x0, y1 - y0);
  if (!off) return fallback();
  const o = off.getContext("2d") as Ctx;
  o.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
  paint(o);
  o.globalCompositeOperation = "destination-in";
  mask(o);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(off, x0, y0);
  ctx.restore();
}

function shapeOutline(layer: Extract<DesignLayer, { kind: "shape" }>, w: number, h: number): Path2D {
  const p = new Path2D();
  if (layer.shape === "ellipse") {
    p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (layer.shape === "path" && layer.path) {
    p.addPath(new Path2D(layer.path), new DOMMatrix().scale(w / 100, h / 100));
  } else {
    const r = Math.max(0, Math.min(layer.radius, 0.5)) * Math.min(w, h);
    p.roundRect(0, 0, w, h, r);
  }
  return p;
}

/** Transparent version of a colour, so fades go to "nothing" rather than to grey. */
function clearOf(color: string): string {
  return /^#[0-9a-f]{6}/i.test(color) ? `${color.slice(0, 7)}00` : "rgba(0,0,0,0)";
}

function isClear(color: string): boolean {
  return /^#[0-9a-f]{6}00$/i.test(color);
}

/** Path data is parsed once per tile, not on every redraw. */
const tilePaths = new Map<string, Path2D>();
function tilePath(d: string): Path2D {
  let p = tilePaths.get(d);
  if (!p) {
    if (tilePaths.size > 400) tilePaths.clear();
    p = new Path2D(d);
    tilePaths.set(d, p);
  }
  return p;
}

/** How many separate pieces (subpaths) a tile's path data holds. */
const tilePolys = new Map<string, number>();
function tilePolyCount(d: string): number {
  let n = tilePolys.get(d);
  if (n === undefined) {
    if (tilePolys.size > 400) tilePolys.clear();
    n = Math.max(1, (d.match(/M/gi) ?? []).length);
    tilePolys.set(d, n);
  }
  return n;
}

/**
 * Chrome silently stops drawing on a canvas after one fill of more than about 150,000 pieces
 * (a dense tile over a big box), and every layer after it goes missing. Larger fills are split.
 */
const MAX_POLYS_PER_FILL = 40_000;

/**
 * Fills a very dense tile in batches. The batches are drawn in solid ink into a separate canvas, which is
 * then coloured (flat or faded) in one go and laid on: overlapping batches can't double up the transparency,
 * and the shape's clip and the layer's opacity still apply when it is laid on.
 */
function fillInBatches(ctx: Ctx, motif: Path2D, cells: DOMMatrix[], perFill: number, half: number, paintFor: (c: Ctx) => string | CanvasGradient) {
  const m = ctx.getTransform();
  const corners = [[-half, -half], [half, -half], [-half, half], [half, half]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(Math.max(...corners.map((c) => c[0]))));
  const y1 = Math.min(ctx.canvas.height, Math.ceil(Math.max(...corners.map((c) => c[1]))));
  if (x1 <= x0 || y1 <= y0) return;
  const off = makeCanvas(x1 - x0, y1 - y0);
  if (!off) return;
  const o = off.getContext("2d") as Ctx;
  o.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
  o.fillStyle = "#000";
  for (let i = 0; i < cells.length; i += perFill) {
    const batch = new Path2D();
    for (const cell of cells.slice(i, i + perFill)) batch.addPath(motif, cell);
    o.fill(batch);
  }
  o.globalCompositeOperation = "source-in";
  o.fillStyle = paintFor(o);
  o.fillRect(-half, -half, half * 2, half * 2);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(off, x0, y0);
  ctx.restore();
}

/**
 * How strongly the pattern shows at a point of the box (0–1) under the layer's fade:
 * full on the side the fade starts from, nothing on the side it fades towards.
 */
export function fadeStrength(fade: { angle: number } | undefined, x: number, y: number, w: number, h: number): number {
  if (!fade) return 1;
  const a = (fade.angle * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const len = Math.abs(w * ux) + Math.abs(h * uy) || 1;
  const t = ((x - w / 2) * ux + (y - h / 2) * uy) / len + 0.5;
  return Math.max(0, Math.min(1, 1 - t));
}

/** Draws the layer's pattern in `fill2` over the box; the caller has already clipped to the outline. */
function drawPattern(ctx: Ctx, layer: PatternFill & { id: string }, w: number, h: number, base: string) {
  const color = layer.fill2 ?? "#ffffff";
  const angle = ((layer.patternAngle ?? 0) * Math.PI) / 180;
  const fade = layer.patternFade;
  if (layer.pattern === "gradient") {
    const len = Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle));
    const dx = (Math.cos(angle) * len) / 2;
    const dy = (Math.sin(angle) * len) / 2;
    const [t0, t1] = layer.gradientSpan ?? [0, 1];
    const at = (t: number): [number, number] => [w / 2 - dx + 2 * dx * t, h / 2 - dy + 2 * dy * t];
    const g = ctx.createLinearGradient(...at(t0), ...at(t1));
    g.addColorStop(0, isClear(base) ? clearOf(color) : base);
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (layer.pattern === "radial") {
    // A glow behind numbers and crests: strongest in the middle of the box, gone at `size` of its longer side.
    const r = Math.max(1, (layer.patternScale ?? 0.6) * Math.max(w, h));
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
    g.addColorStop(0, color);
    g.addColorStop(0.45, withAlpha(color, 0.55));
    g.addColorStop(1, clearOf(color));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (layer.pattern === "metallic") {
    // Chrome / gold: repeated soft highlight bands with a thin bright line, across the pattern angle.
    const len = Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle));
    const dx = (Math.cos(angle) * len) / 2;
    const dy = (Math.sin(angle) * len) / 2;
    const g = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
    const bands = Math.max(1, Math.min(12, Math.round(1 / Math.max(0.05, layer.patternScale ?? 0.35))));
    const profile: [number, number][] = [[0, 0], [0.18, 0.35], [0.38, 0.95], [0.42, 0.55], [0.5, 1], [0.58, 0.4], [0.78, 0.12], [1, 0]];
    for (let b = 0; b < bands; b++) for (const [at, alpha] of profile) g.addColorStop(Math.min(1, (b + at) / bands), withAlpha(color, alpha));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const p = Math.max(1, (layer.patternScale ?? 0.12) * Math.min(w, h));
  const half = Math.hypot(w, h) / 2 + p * 2;
  const n = Math.ceil(half / p);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  /** Fade strength at a point given in the turned pattern space. */
  const strengthAt = (px: number, py: number) => fadeStrength(fade, w / 2 + px * cosA - py * sinA, h / 2 + px * sinA + py * cosA, w, h);
  // Shrinking only makes sense for patterns made of separate pieces; lines and fills fade out instead.
  const shrinkable = layer.pattern === "tile" || layer.pattern === "dots" || layer.pattern === "halftone" || layer.pattern === "diamonds" || layer.pattern === "triangles" || layer.pattern === "camo";
  const shrink = fade?.mode === "size" && shrinkable;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  const paintFor = (c: Ctx): string | CanvasGradient => {
    if (!fade || shrink) return color;
    // The fade runs across the box, so it is worked out in box space and turned into pattern space.
    const a = (fade.angle * Math.PI) / 180;
    const len = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a));
    const toPattern = (bx: number, by: number): [number, number] => [bx * cosA + by * sinA, -bx * sinA + by * cosA];
    const [x0, y0] = toPattern((-Math.cos(a) * len) / 2, (-Math.sin(a) * len) / 2);
    const [x1, y1] = toPattern((Math.cos(a) * len) / 2, (Math.sin(a) * len) / 2);
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, color);
    g.addColorStop(1, clearOf(color));
    return g;
  };
  const paint = paintFor(ctx);
  ctx.fillStyle = paint;
  ctx.strokeStyle = paint;
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  const k0 = (x: number, y: number) => (shrink ? strengthAt(x, y) : 1);
  switch (layer.pattern) {
    case "stripes":
    case "pinstripes": {
      const sw = layer.pattern === "stripes" ? p / 2 : Math.max(0.5, p * 0.12);
      for (let i = -n; i <= n; i++) ctx.fillRect(i * p - sw / 2, -half, sw, half * 2);
      break;
    }
    case "chevrons":
    case "zigzag": {
      ctx.lineWidth = layer.pattern === "chevrons" ? p * 0.35 : Math.max(0.5, p * 0.12);
      for (let j = -n; j <= n; j++) {
        ctx.beginPath();
        for (let i = -n; i <= n; i++) ctx.lineTo(i * p, j * p + (i % 2 === 0 ? -p / 3 : p / 3));
        ctx.stroke();
      }
      break;
    }
    case "waves": {
      ctx.lineWidth = Math.max(0.5, p * 0.15);
      for (let j = -n; j <= n; j++) {
        ctx.beginPath();
        ctx.moveTo(-n * p, j * p);
        for (let i = -n; i < n; i++) ctx.quadraticCurveTo(i * p + p / 2, j * p + (i % 2 === 0 ? -p / 2 : p / 2), (i + 1) * p, j * p);
        ctx.stroke();
      }
      break;
    }
    case "dots":
    case "halftone": {
      for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
          const x = i * p + (j % 2 === 0 ? 0 : p / 2);
          const y = j * p;
          // Halftone grows from nothing on one side to touching dots on the other.
          const r = (layer.pattern === "dots" ? p * 0.25 : Math.max(0, Math.min(1, (x + half) / (half * 2))) * p * 0.62) * k0(x, y);
          if (r <= 0.05) continue;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "checker": {
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if ((i + j) % 2 === 0) ctx.fillRect(i * p, j * p, p, p);
      break;
    }
    case "diamonds": {
      for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
          const x = i * p + (j % 2 === 0 ? 0 : p / 2);
          const y = (j * p) / 2;
          const d = p * 0.22 * k0(x, y);
          if (d <= 0.05) continue;
          ctx.beginPath();
          ctx.moveTo(x, y - d);
          ctx.lineTo(x + d, y);
          ctx.lineTo(x, y + d);
          ctx.lineTo(x - d, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case "crosshatch": {
      const sw = Math.max(0.5, p * 0.12);
      for (let i = -n; i <= n; i++) {
        ctx.fillRect(i * p - sw / 2, -half, sw, half * 2);
        ctx.fillRect(-half, i * p - sw / 2, half * 2, sw);
      }
      break;
    }
    case "triangles": {
      for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
          const x = i * p + (j % 2 === 0 ? 0 : p / 2);
          const y = j * p;
          const k = p * k0(x, y);
          if (k <= 0.1) continue;
          ctx.beginPath();
          ctx.moveTo(x, y - k * 0.3);
          ctx.lineTo(x + k * 0.3, y + k * 0.25);
          ctx.lineTo(x - k * 0.3, y + k * 0.25);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case "tile": {
      const tile = layer.patternTile;
      if (!tile || !(tile.w > 0) || !(tile.h > 0)) break;
      const cw = p;
      const ch = (p * tile.h) / tile.w;
      const k = p / tile.w;
      const shift = tile.shift ?? 0;
      const rows = Math.ceil(half / ch) + 1;
      const cols = Math.ceil(half / cw) + 2;
      // All cells go into one outline and are filled once, so touching pieces join without seams.
      const motif = tilePath(tile.d);
      const cells: DOMMatrix[] = [];
      for (let j = -rows; j <= rows; j++) {
        const off = ((((j * shift) % 1) + 1) % 1) * cw;
        for (let i = -cols; i <= cols; i++) {
          const ox = i * cw + off;
          const oy = j * ch;
          if (!shrink) {
            cells.push(new DOMMatrix([k, 0, 0, k, ox, oy]));
            continue;
          }
          // Density fade: each cell shrinks around its own middle.
          const f = strengthAt(ox + cw / 2, oy + ch / 2);
          if (f < 0.04) continue;
          const kf = k * f;
          cells.push(new DOMMatrix([kf, 0, 0, kf, ox + (cw / 2) * (1 - f), oy + (ch / 2) * (1 - f)]));
        }
      }
      const perFill = Math.max(1, Math.floor(MAX_POLYS_PER_FILL / tilePolyCount(tile.d)));
      if (cells.length <= perFill) {
        const all = new Path2D();
        for (const m of cells) all.addPath(motif, m);
        ctx.fill(all);
      } else fillInBatches(ctx, motif, cells, perFill, half, paintFor);
      break;
    }
    case "camo": {
      const rand = seededRandom(layer.id);
      const blobs = Math.min(1500, Math.ceil(((half * 2) / p) ** 2 * 2.2));
      for (let b = 0; b < blobs; b++) {
        const x = (rand() * 2 - 1) * half;
        const y = (rand() * 2 - 1) * half;
        const grow = k0(x, y);
        ctx.globalAlpha *= b % 2 === 0 ? 1 : 0.55;
        ctx.beginPath();
        // An irregular blob: a loop of points at random distances from its centre.
        const k = 9;
        const tilt = rand() * Math.PI;
        const stretch = 1.2 + rand() * 0.9;
        const pts: [number, number][] = [];
        for (let i = 0; i < k; i++) {
          const a = (i / k) * Math.PI * 2;
          const r = p * (0.12 + rand() * 0.5) * grow;
          const lx = Math.cos(a) * r * stretch;
          const ly = Math.sin(a) * r * 0.75;
          pts.push([x + lx * Math.cos(tilt) - ly * Math.sin(tilt), y + lx * Math.sin(tilt) + ly * Math.cos(tilt)]);
        }
        ctx.moveTo((pts[0][0] + pts[k - 1][0]) / 2, (pts[0][1] + pts[k - 1][1]) / 2);
        for (let i = 0; i < k; i++) {
          const [cx, cy] = pts[i];
          const [nx, ny] = pts[(i + 1) % k];
          ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
        }
        if (grow > 0.04) ctx.fill();
        ctx.globalAlpha /= b % 2 === 0 ? 1 : 0.55;
      }
      break;
    }
  }
  ctx.restore();
}

/** `color` (#rrggbb) at the given opacity, as #rrggbbaa. */
function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}/i.test(color)) return color;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, "0");
  return `${color.slice(0, 7)}${a}`;
}

function drawShape(ctx: Ctx, layer: Extract<DesignLayer, { kind: "shape" }>, w: number, h: number, values: FieldValues) {
  const ops = opsPen(layer);
  if (ops && drawShapeOps(ctx, layer, ops, w, h, values)) return;
  const outline = shapeOutline(layer, w, h);
  const base = resolveColor(layer.fill, layer.colorKey, values);
  if (!(layer.pattern === "gradient")) {
    ctx.fillStyle = base;
    ctx.fill(outline);
  }
  if (layer.pattern) {
    ctx.save();
    ctx.clip(outline);
    // The pattern must not repeat the shadow of every stripe; the shape already cast one.
    ctx.shadowColor = "rgba(0,0,0,0)";
    drawPattern(ctx, layer, w, h, base);
    ctx.restore();
  }
  if (layer.strokeWidth > 0) {
    ctx.lineWidth = layer.strokeWidth * strokeBasis(layer, w, h);
    ctx.strokeStyle = layer.strokeColor;
    if (layer.strokeUnit === "part") {
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
    }
    ctx.stroke(outline);
  }
}

/* ---------- Path operations (Photoshop's Combine / Subtract / Intersect / Exclude) ---------- */

const penPathData = new WeakMap<object, string>();
/** The layer's Pen path when it uses path operations (and still matches the outline it draws). */
function opsPen(layer: Extract<DesignLayer, { kind: "shape" }>): PenPath | null {
  const pen = layer.pen;
  if (!pen || !hasPathOps(pen)) return null;
  let d = penPathData.get(pen);
  if (d === undefined) {
    d = penToD(pen);
    penPathData.set(pen, d);
  }
  return !layer.path || layer.path === d ? pen : null;
}

/** Inside the combined shape, given which sub-paths a place is inside. */
function opsInside(pen: PenPath, inside: boolean[]): boolean {
  let r = inside[0];
  for (let i = 1; i < pen.length; i++) {
    const op = pen[i].op ?? "add";
    r = op === "subtract" ? r && !inside[i] : op === "intersect" ? r && inside[i] : op === "exclude" ? r !== inside[i] : r || inside[i];
  }
  return r;
}

const subPaths = new WeakMap<object, Path2D[]>();
/** Each sub-path on its own, in the 0–100 box. */
function opsSubs(pen: PenPath): Path2D[] {
  let list = subPaths.get(pen);
  if (!list) {
    list = pen.map((sub) => new Path2D(penToD([{ ...sub, closed: true }])));
    subPaths.set(pen, list);
  }
  return list;
}

const edgePaths = new WeakMap<object, Path2D>();
/**
 * The edge of the combined shape, in the 0–100 box: each sub-path's outline, kept only where it really is an edge
 * of the result (where being inside that sub-path or not changes the answer). This is what Photoshop strokes.
 */
function opsEdge(pen: PenPath): Path2D | null {
  const cached = edgePaths.get(pen);
  if (cached) return cached;
  const probe = hitContext();
  if (!probe) return null;
  const subs = opsSubs(pen);
  const edge = new Path2D();
  const N = 48;
  pen.forEach((sub, k) => {
    const pts: { x: number; y: number }[] = [];
    for (const [i, j] of segments({ ...sub, closed: true })) {
      const c = cubic(sub.points[i], sub.points[j]);
      for (let n = 0; n < N; n++) pts.push(bezierAt(c, n / N));
    }
    if (pts.length) pts.push(pts[0]);
    let open = false;
    for (const q of pts) {
      const inside = subs.map((p, i) => (i === k ? false : probe.isPointInPath(p, q.x, q.y, "nonzero")));
      const out = opsInside(pen, inside);
      inside[k] = true;
      const isEdge = out !== opsInside(pen, inside);
      if (isEdge) {
        if (open) edge.lineTo(q.x, q.y);
        else edge.moveTo(q.x, q.y);
        open = true;
      } else open = false;
    }
  });
  edgePaths.set(pen, edge);
  return edge;
}

/**
 * Draws a shape whose sub-paths combine by path operations: the result is built as a mask off-screen (so holes
 * and overlaps are exact), filled with the shape's colour or pattern, and its edge stroked. Returns false where
 * there is no off-screen canvas (the shape then draws plainly).
 */
function drawShapeOps(ctx: Ctx, layer: Extract<DesignLayer, { kind: "shape" }>, pen: PenPath, w: number, h: number, values: FieldValues): boolean {
  const t = (ctx as CanvasRenderingContext2D).getTransform?.();
  const sx = t ? Math.hypot(t.a, t.b) : 1;
  const sy = t ? Math.hypot(t.c, t.d) : 1;
  let W = Math.ceil(Math.abs(w * sx));
  let H = Math.ceil(Math.abs(h * sy));
  const cap = Math.min(1, 4096 / Math.max(W, H, 1));
  W = Math.max(1, Math.round(W * cap));
  H = Math.max(1, Math.round(H * cap));
  const mask = makeCanvas(W, H);
  const art = makeCanvas(W, H);
  const m = mask?.getContext("2d") as Ctx | null;
  const a = art?.getContext("2d") as Ctx | null;
  if (!mask || !art || !m || !a) return false;
  const toBox = new DOMMatrix().scale(w / 100, h / 100);
  m.setTransform(W / w, 0, 0, H / h, 0, 0);
  m.fillStyle = "#000";
  opsSubs(pen).forEach((sub, i) => {
    const op = i === 0 ? "add" : (pen[i].op ?? "add");
    m.globalCompositeOperation = op === "subtract" ? "destination-out" : op === "intersect" ? "destination-in" : op === "exclude" ? "xor" : "source-over";
    const p = new Path2D();
    p.addPath(sub, toBox);
    m.fill(p);
  });
  // The fill (colour, pattern or fade) across the whole box, then kept only inside the mask.
  a.setTransform(W / w, 0, 0, H / h, 0, 0);
  const base = resolveColor(layer.fill, layer.colorKey, values);
  if (layer.pattern !== "gradient") {
    a.fillStyle = base;
    a.fillRect(0, 0, w, h);
  }
  if (layer.pattern) drawPattern(a, layer, w, h, base);
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.globalCompositeOperation = "source-in";
  m.drawImage(art as CanvasImageSource, 0, 0);
  ctx.drawImage(mask as CanvasImageSource, 0, 0, w, h);
  if (layer.strokeWidth > 0) {
    const edge = opsEdge(pen);
    if (edge) {
      const p = new Path2D();
      p.addPath(edge, toBox);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0)";
      ctx.lineWidth = layer.strokeWidth * strokeBasis(layer, w, h);
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke(p);
      ctx.restore();
    }
  }
  return true;
}

/** The length a shape's `strokeWidth` is a fraction of, for a box of w × h (see ShapeLayer.strokeUnit). */
export function strokeBasis(layer: Extract<DesignLayer, { kind: "shape" }>, w: number, h: number): number {
  if (layer.strokeUnit === "part" && layer.w > 0 && layer.h > 0) return Math.min(w / layer.w, h / layer.h);
  return Math.min(w, h);
}

function imageSize(img: CanvasImageSource): { w: number; h: number } {
  const anyImg = img as { naturalWidth?: number; naturalHeight?: number; width?: number | SVGAnimatedLength; height?: number | SVGAnimatedLength };
  const w = anyImg.naturalWidth ?? (typeof anyImg.width === "number" ? anyImg.width : 0);
  const h = anyImg.naturalHeight ?? (typeof anyImg.height === "number" ? anyImg.height : 0);
  return { w, h };
}

export function imageSource(layer: Extract<DesignLayer, { kind: "image" }>, values: FieldValues): string {
  const fromField = layer.srcKey ? (values[layer.srcKey] ?? "").trim() : "";
  return fromField || layer.src;
}

/** Path2D outlines of vector groups, made once per group (imported artwork can be megabytes of path data). */
const vectorPaths = new WeakMap<object, Path2D>();
function groupPath(g: VectorGroup): Path2D {
  let p = vectorPaths.get(g);
  if (!p) {
    const one = new Path2D(g.d);
    if (g.at?.length) {
      p = new Path2D();
      for (const [x, y] of g.at) p.addPath(one, new DOMMatrix([1, 0, 0, 1, x, y]));
    } else p = one;
    vectorPaths.set(g, p);
  }
  return p;
}
const clipPaths = new Map<string, Path2D>();
function clipPath(d: string): Path2D {
  let p = clipPaths.get(d);
  if (!p) {
    if (clipPaths.size > 200) clipPaths.clear();
    p = new Path2D(d);
    clipPaths.set(d, p);
  }
  return p;
}

/** Vector art: fitted inside the box without stretching (like an image's "Fit"), or stretched to it (fit "stretch"). */
/**
 * A vector element; with a pattern, the pattern is laid over the element's own colours and only where the element
 * paints (a background asset keeps its look, with the pattern on top of it).
 */
function drawVector(ctx: Ctx, layer: Extract<DesignLayer, { kind: "vector" }>, w: number, h: number) {
  if (!layer.pattern) return drawVectorArt(ctx, layer, w, h);
  // The main colour starts a gradient, so a gradient pattern runs from the element's own colour.
  const share = new Map<string, number>();
  for (const g of layer.groups) share.set(g.color, (share.get(g.color) ?? 0) + (g.share || 0));
  const base = [...share.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#000000";
  paintInside(
    ctx,
    { x: 0, y: 0, w, h },
    (c) => {
      drawVectorArt(c, layer, w, h);
      c.save();
      c.globalCompositeOperation = "source-atop";
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      drawPattern(c, layer, w, h, base);
      c.restore();
    },
    () => {},
    () => drawVectorArt(ctx, layer, w, h),
  );
}

function drawVectorArt(ctx: Ctx, layer: Extract<DesignLayer, { kind: "vector" }>, w: number, h: number) {
  if (!layer.vw || !layer.vh) return;
  const stretch = layer.fit === "stretch";
  const cover = layer.fit === "cover";
  const s = cover ? Math.max(w / layer.vw, h / layer.vh) : Math.min(w / layer.vw, h / layer.vh);
  const sx = stretch ? w / layer.vw : s;
  const sy = stretch ? h / layer.vh : s;
  ctx.save();
  if (stretch || cover || layer.cropped) {
    // Whole-panel art stops at the box (cover) or its artboard (stretch), as it did in the source file; cropped art
    // stops at its crop.
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
  }
  if (!stretch) ctx.translate((w - layer.vw * s) / 2, (h - layer.vh * s) / 2);
  ctx.scale(sx, sy);
  ctx.lineJoin = "round";
  const alpha = ctx.globalAlpha;
  for (const g of layer.groups) {
    const p = groupPath(g);
    const special = (g.opacity !== undefined && g.opacity < 1) || !!g.clips?.length || !!g.stroke;
    if (special) ctx.save();
    for (const c of g.clips ?? []) ctx.clip(clipPath(c));
    if (g.opacity !== undefined && g.opacity < 1) ctx.globalAlpha = alpha * g.opacity;
    if (g.stroke) {
      // Outlines keep one width in every direction, even when the art is stretched.
      const k = Math.sqrt(sx * sy);
      ctx.setTransform(ctx.getTransform().scale(1 / sx, 1 / sy));
      const scaled = new Path2D();
      scaled.addPath(p, new DOMMatrix([sx, 0, 0, sy, 0, 0]));
      ctx.strokeStyle = g.color;
      ctx.lineWidth = g.stroke * k;
      ctx.lineCap = "round";
      ctx.stroke(scaled);
    } else {
      ctx.fillStyle = g.color;
      ctx.fill(p, g.evenOdd ? "evenodd" : "nonzero");
      // A hair-thin outline in the same colour closes the tiny seams between neighbouring colours (traced art only:
      // imported art is exact, and on see-through colours the outline would show as a darker rim).
      if (!g.evenOdd && g.opacity === undefined && !layer.fit && !g.at) {
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 1.1;
        ctx.stroke(p);
      }
    }
    if (special) ctx.restore();
  }
  ctx.restore();
}

/* Big pictures drawn small (the editor at 12%) look grainy if the browser shrinks them in one go.
   Shrinking in halves first, kept once per picture, keeps them as crisp as the original. */
const halvings = new WeakMap<object, (HTMLCanvasElement | OffscreenCanvas)[]>();

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

/** The picture, or a smaller copy of it that is still at least `need` pixels wide. */
function sourceFor(img: CanvasImageSource, iw: number, ih: number, need: number): { src: CanvasImageSource; w: number; h: number } {
  if (need * 2 > iw || typeof img !== "object" || iw < 64) return { src: img, w: iw, h: ih };
  let levels = halvings.get(img as object);
  if (!levels) halvings.set(img as object, (levels = []));
  let src: CanvasImageSource = img;
  let w = iw;
  let h = ih;
  for (let i = 0; w / 2 >= need && w >= 64; i++) {
    let next = levels[i];
    if (!next) {
      const c = makeCanvas(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
      if (!c) break;
      const cctx = c.getContext("2d") as Ctx | null;
      if (!cctx) break;
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = "high";
      cctx.drawImage(src, 0, 0, c.width, c.height);
      levels[i] = next = c;
    }
    src = next;
    w = next.width;
    h = next.height;
  }
  return { src, w, h };
}

function drawImage(ctx: Ctx, layer: Extract<DesignLayer, { kind: "image" }>, w: number, h: number, values: FieldValues, images: ImageLookup) {
  const img = images(imageSource(layer, values));
  if (!img) return;
  const full = imageSize(img);
  if (!full.w || !full.h) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const c = cropOf(layer);
  // The cropped picture's own size, in the picture's pixels.
  const cw = full.w * c.w;
  const ch = full.h * c.h;
  // How many device pixels the whole picture covers across, at the current zoom.
  const t = ctx.getTransform();
  const zoom = Math.hypot(t.a, t.b) || 1;
  const k = layer.fit === "stretch" ? w / cw : layer.fit === "cover" ? Math.max(w / cw, h / ch) : Math.min(w / cw, h / ch);
  const { src, w: iw, h: ih } = sourceFor(img, full.w, full.h, Math.ceil(full.w * k * zoom));
  // The crop in the pixels of the (possibly smaller) source picked for this zoom.
  const sx = c.x * iw;
  const sy = c.y * ih;
  const sw = c.w * iw;
  const sh = c.h * ih;
  if (layer.fit === "stretch") {
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
    return;
  }
  const s = layer.fit === "cover" ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh);
  const dw = sw * s;
  const dh = sh * s;
  if (layer.fit === "cover") {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
  }
  ctx.drawImage(src, sx, sy, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh);
  if (layer.fit === "cover") ctx.restore();
}

/**
 * Draws one part's artwork into `ctx`, whose origin is the top-left of the preset's visible bounds
 * and whose scale is 1 artwork pixel = 1 output pixel (the editor applies its own zoom before calling).
 */
/**
 * Finished pixels of expensive layers (patterns, vector art), so an editor redraw only repaints what changed.
 * A layer is reused while the layer object, its place on the canvas and its colour stay the same: designs are
 * immutable, so an edit makes a new layer object and the old picture is simply not found again.
 * Kept to a pixel budget, least recently used first out. Only the editor uses one; export always draws fresh.
 */
export class LayerCache {
  private entries = new Map<object, { key: string; canvas: HTMLCanvasElement | OffscreenCanvas; x: number; y: number; px: number }>();
  private px = 0;
  constructor(private budget = 40_000_000) {}
  get(layer: object, key: string) {
    const e = this.entries.get(layer);
    if (!e || e.key !== key) return undefined;
    this.entries.delete(layer);
    this.entries.set(layer, e);
    return e;
  }
  set(layer: object, entry: { key: string; canvas: HTMLCanvasElement | OffscreenCanvas; x: number; y: number }) {
    const old = this.entries.get(layer);
    if (old) {
      this.px -= old.px;
      this.entries.delete(layer);
    }
    const px = entry.canvas.width * entry.canvas.height;
    this.entries.set(layer, { ...entry, px });
    this.px += px;
    for (const [k, e] of this.entries) {
      if (this.px <= this.budget || k === layer) break;
      this.entries.delete(k);
      this.px -= e.px;
    }
  }
  clear() {
    this.entries.clear();
    this.px = 0;
  }
}

function worthCaching(layer: DesignLayer): boolean {
  if (layer.shadow) return false;
  // Patterned text: the letters change per garment, so the cache key carries the text (see drawCached).
  if (layer.kind === "text") return !!layer.pattern && layer.pattern !== "gradient" && layer.pattern !== "radial" && layer.pattern !== "metallic";
  // Gradients are one fill each, cheap to redraw, and their faint edges lose precision in a stored copy.
  if (layer.kind === "shape") return !!layer.pattern && layer.pattern !== "gradient" && layer.pattern !== "radial" && layer.pattern !== "metallic";
  return layer.kind === "vector";
}

export function renderArtwork(
  ctx: Ctx,
  part: PartDesign | undefined,
  panel: { w: number; h: number },
  ref: { w: number; h: number },
  values: FieldValues,
  images: ImageLookup,
  cache?: LayerCache,
) {
  if (!part) return;
  const bg = part.background ? resolveColor(part.background, part.backgroundKey, values) : null;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, panel.w, panel.h);
  }
  // The background pattern is drawn as a whole-part rectangle, so it sizes and caches like any patterned shape.
  if (part.backgroundPattern?.pattern) drawLayer(ctx, backgroundPatternLayer(part.backgroundPattern, bg), panel, ref, values, images, cache);
  const layers = part.layers;
  const bases = clipBases(layers);
  const shown = layers.map((l) => layerIsShown(l, values) && layerVisibleInGroup(part, l));
  for (let i = 0; i < layers.length; i++) {
    // Clipped layers are drawn with their base; a hidden base hides them too (as in Photoshop).
    if (bases[i] >= 0 || !shown[i]) continue;
    drawLayer(ctx, layers[i], panel, ref, values, images, cache);
    const clipped: DesignLayer[] = [];
    for (let j = i + 1; j < layers.length && bases[j] === i; j++) if (shown[j]) clipped.push(layers[j]);
    if (clipped.length) drawClipped(ctx, layers[i], clipped, panel, ref, values, images, cache);
  }
}

/** One stand-in layer per background pattern (and colour), so the layer cache can keep its pixels between redraws. */
const backgroundLayers = new WeakMap<PatternFill, { bg: string | null; layer: Extract<DesignLayer, { kind: "shape" }> }>();
export function backgroundPatternLayer(pattern: PatternFill, bg: string | null): Extract<DesignLayer, { kind: "shape" }> {
  const hit = backgroundLayers.get(pattern);
  if (hit && hit.bg === bg) return hit.layer;
  const layer: Extract<DesignLayer, { kind: "shape" }> = {
    ...pattern,
    id: "background-pattern",
    name: "Background pattern",
    kind: "shape",
    shape: "rect",
    // The background colour is already down; a fade starts from it, or from nothing over the preset.
    fill: pattern.pattern === "gradient" ? (bg ?? "#00000000") : "#00000000",
    radius: 0,
    strokeWidth: 0,
    strokeColor: "#000000",
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    rotation: 0,
    opacity: 1,
    sizing: "stretch",
  };
  backgroundLayers.set(pattern, { bg, layer });
  return layer;
}

/** One layer, placed, turned and mirrored in its box, with its opacity and shadow. */
function drawLayer(ctx: Ctx, layer: DesignLayer, panel: { w: number; h: number }, ref: { w: number; h: number }, values: FieldValues, images: ImageLookup, cache?: LayerCache) {
  const f = layerFrame(layer, panel, ref);
  if (!f.baseW || !f.baseH) return;
  if (layer.erase?.length && drawErased(ctx, layer, f, panel, ref, values, images)) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  ctx.translate(f.cx, f.cy);
  if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.scale(layer.flipX ? -f.sx : f.sx, layer.flipY ? -f.sy : f.sy);
  ctx.translate(-f.baseW / 2, -f.baseH / 2);
  if (layer.shadow) {
    // Canvas shadows ignore the transform, so convert to device pixels with the current scale.
    const m = ctx.getTransform();
    const kx = Math.hypot(m.a, m.b);
    const ky = Math.hypot(m.c, m.d);
    ctx.shadowColor = layer.shadow.color;
    ctx.shadowOffsetX = layer.shadow.x * f.baseH * kx;
    ctx.shadowOffsetY = layer.shadow.y * f.baseH * ky;
    ctx.shadowBlur = layer.shadow.blur * f.baseH * Math.min(kx, ky);
  }
  const draw = (c: Ctx) => {
    if (layer.kind === "text") drawText(c, layer, f.baseW, f.baseH, values);
    else if (layer.kind === "shape") drawShape(c, layer, f.baseW, f.baseH, values);
    else if (layer.kind === "vector") drawVector(c, layer, f.baseW, f.baseH);
    else drawImage(c, layer, f.baseW, f.baseH, values, images);
  };
  if (cache && worthCaching(layer)) drawCached(ctx, cache, layer, f.baseW, f.baseH, values, draw);
  else draw(ctx);
  ctx.restore();
}

/* ---------- Eraser ---------- */

/** The matrix from a layer's own box units (0..baseW, 0..baseH) to the canvas, as drawLayer sets it up. */
export function layerMatrix(base: DOMMatrix, layer: Pick<DesignLayer, "rotation" | "flipX" | "flipY">, f: LayerFrame): DOMMatrix {
  return base
    .translate(f.cx, f.cy)
    .rotate(layer.rotation || 0)
    .scale(layer.flipX ? -f.sx : f.sx, layer.flipY ? -f.sy : f.sy)
    .translate(-f.baseW / 2, -f.baseH / 2);
}

/** Paints one eraser stroke (in the layer's box units) at full strength; the caller applies its opacity. */
export function paintEraseStroke(c: Ctx, s: EraseStroke, w: number, h: number) {
  const r = Math.max(0.01, s.r * Math.max(w, h));
  const n = s.pts.length >> 1;
  if (!n) return;
  const at = (i: number): [number, number] => [s.pts[2 * i] * w, s.pts[2 * i + 1] * h];
  c.fillStyle = "#000";
  c.strokeStyle = "#000";
  if (s.hardness >= 0.99) {
    c.beginPath();
    const [x0, y0] = at(0);
    if (n === 1) {
      c.arc(x0, y0, r, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.moveTo(x0, y0);
    for (let i = 1; i < n; i++) c.lineTo(...at(i));
    c.lineWidth = r * 2;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.stroke();
    return;
  }
  // A soft brush is a row of soft dabs, a sixth of the brush apart, as Photoshop spaces them.
  const inner = Math.max(0, Math.min(0.99, s.hardness)) * r;
  const dab = (x: number, y: number) => {
    const g = c.createRadialGradient(x, y, inner, x, y, r);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(0.5, "rgba(0,0,0,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const step = Math.max(0.5, r / 6);
  let [px, py] = at(0);
  dab(px, py);
  let carry = 0;
  for (let i = 1; i < n; i++) {
    const [x, y] = at(i);
    const len = Math.hypot(x - px, y - py);
    let t = step - carry;
    while (t <= len) {
      dab(px + ((x - px) * t) / len, py + ((y - py) * t) / len);
      t += step;
    }
    carry = len - (t - step);
    [px, py] = [x, y];
  }
}

/** Spare canvases for erased layers (the layer and one stroke's mask), per target canvas. */
const eraseCanvases = new WeakMap<object, [HTMLCanvasElement | OffscreenCanvas, HTMLCanvasElement | OffscreenCanvas]>();

/**
 * A layer with eraser strokes: drawn alone on a spare canvas, each stroke cut out of it (a stroke's own overlaps
 * don't erase twice, so its opacity caps it, as in Photoshop), then laid on with the layer's opacity and shadow.
 * The shadow falls from what is left, as a layer style does. False when no spare canvas can be made.
 */
function drawErased(ctx: Ctx, layer: DesignLayer, f: LayerFrame, panel: { w: number; h: number }, ref: { w: number; h: number }, values: FieldValues, images: ImageLookup): boolean {
  const base = ctx.getTransform();
  const m = layerMatrix(base, layer, f);
  // Only the layer's own area (plus room for outlines and lettering that run past the box) is worked on.
  const pad = 0.25 * Math.max(f.baseW, f.baseH);
  const corners = [
    [-pad, -pad],
    [f.baseW + pad, -pad],
    [-pad, f.baseH + pad],
    [f.baseW + pad, f.baseH + pad],
  ].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p[1]))));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(Math.max(...corners.map((p) => p[0]))));
  const y1 = Math.min(ctx.canvas.height, Math.ceil(Math.max(...corners.map((p) => p[1]))));
  if (x1 <= x0 || y1 <= y0) return true;
  const w = x1 - x0;
  const h = y1 - y0;
  let spares = eraseCanvases.get(ctx.canvas);
  if (!spares || spares[0].width < w || spares[0].height < h) {
    const a = makeCanvas(Math.max(w, spares?.[0].width ?? 0), Math.max(h, spares?.[0].height ?? 0));
    const b = a && makeCanvas(a.width, a.height);
    if (!a || !b) return false;
    spares = [a, b];
    eraseCanvases.set(ctx.canvas, spares);
  }
  const [art, mask] = spares;
  const shift = new DOMMatrix([1, 0, 0, 1, -x0, -y0]);
  const o = freshSpare(art, shift.multiply(base));
  drawLayer(o, { ...layer, erase: undefined, shadow: undefined, opacity: 1 } as DesignLayer, panel, ref, values, images);
  const k = freshSpare(mask, shift.multiply(m));
  for (const s of layer.erase!) {
    k.setTransform(1, 0, 0, 1, 0, 0);
    k.clearRect(0, 0, w, h);
    k.setTransform(shift.multiply(m));
    paintEraseStroke(k, s, f.baseW, f.baseH);
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = "destination-out";
    o.globalAlpha = Math.max(0, Math.min(1, s.opacity));
    o.drawImage(mask as CanvasImageSource, 0, 0, w, h, 0, 0, w, h);
  }
  o.globalCompositeOperation = "source-over";
  o.globalAlpha = 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  if (layer.shadow) {
    const kx = Math.hypot(m.a, m.b);
    const ky = Math.hypot(m.c, m.d);
    ctx.shadowColor = layer.shadow.color;
    ctx.shadowOffsetX = layer.shadow.x * f.baseH * kx;
    ctx.shadowOffsetY = layer.shadow.y * f.baseH * ky;
    ctx.shadowBlur = layer.shadow.blur * f.baseH * Math.min(kx, ky);
  }
  ctx.drawImage(art as CanvasImageSource, 0, 0, w, h, x0, y0, w, h);
  ctx.restore();
  return true;
}

/** Two spare canvases per target canvas for clipping masks (the clipped art and the mask), reused between renders. */
const clipCanvases = new WeakMap<object, [HTMLCanvasElement | OffscreenCanvas, HTMLCanvasElement | OffscreenCanvas]>();

/** A cleared spare canvas carrying the target's transform. */
function freshSpare(c: HTMLCanvasElement | OffscreenCanvas, m: DOMMatrix): Ctx {
  const o = c.getContext("2d") as Ctx;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = "source-over";
  o.globalAlpha = 1;
  o.clearRect(0, 0, c.width, c.height);
  o.setTransform(m);
  return o;
}

/**
 * Clipping mask: the clipped layers are painted on a spare canvas, cut to the shape of their base (its pixels,
 * transparency included, but not its shadow) and copied over. The base itself was already drawn as usual.
 *
 * The base is drawn whole on a second spare canvas first and used as the mask in one step. Drawing it straight
 * in "destination-in" would apply every piece of it (each colour of a traced design, a fill and its outline) as a
 * mask of its own, leaving only where the pieces overlap.
 */
function drawClipped(ctx: Ctx, base: DesignLayer, clipped: DesignLayer[], panel: { w: number; h: number }, ref: { w: number; h: number }, values: FieldValues, images: ImageLookup, cache?: LayerCache) {
  const { width, height } = ctx.canvas;
  let spares = clipCanvases.get(ctx.canvas);
  if (!spares || spares[0].width !== width || spares[0].height !== height) {
    const a = makeCanvas(width, height);
    const b = makeCanvas(width, height);
    if (!a || !b) {
      // No spare canvas (very old engines): draw the clipped layers unclipped rather than lose them.
      for (const l of clipped) drawLayer(ctx, l, panel, ref, values, images, cache);
      return;
    }
    spares = [a, b];
    clipCanvases.set(ctx.canvas, spares);
  }
  const [off, maskCanvas] = spares;
  const m = ctx.getTransform();
  const o = freshSpare(off, m);
  for (const l of clipped) drawLayer(o, l, panel, ref, values, images, cache);
  const mask = freshSpare(maskCanvas, m);
  drawLayer(mask, { ...base, shadow: undefined } as DesignLayer, panel, ref, values, images);
  // Keep only what lies inside the base.
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = "destination-in";
  o.drawImage(maskCanvas as CanvasImageSource, 0, 0);
  o.globalCompositeOperation = "source-over";
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(off as CanvasImageSource, 0, 0);
  ctx.restore();
}

/**
 * Draws a layer through the cache: the layer is painted (with its opacity) into a canvas covering just its
 * on-screen box, then copied over. Source-over blending is associative, so the result is the same pixels
 * as drawing straight onto the panel.
 */
function drawCached(ctx: Ctx, cache: LayerCache, layer: DesignLayer, w: number, h: number, values: FieldValues, draw: (c: Ctx) => void) {
  const m = ctx.getTransform();
  const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))) - 1);
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))) - 1);
  const x1 = Math.min(ctx.canvas.width, Math.ceil(Math.max(...corners.map((c) => c[0]))) + 1);
  const y1 = Math.min(ctx.canvas.height, Math.ceil(Math.max(...corners.map((c) => c[1]))) + 1);
  if (x1 <= x0 || y1 <= y0) return;
  const colour = layer.kind === "shape" ? resolveColor(layer.fill, layer.colorKey, values) : layer.kind === "text" ? `${resolveColor(layer.color, layer.colorKey, values)}|${layerText(layer, values)}` : "";
  const key = [m.a, m.b, m.c, m.d, m.e, m.f, ctx.globalAlpha, x0, y0, x1, y1, colour].join(",");
  let hit: { canvas: HTMLCanvasElement | OffscreenCanvas; x: number; y: number } | undefined = cache.get(layer, key);
  if (!hit) {
    const off = makeCanvas(x1 - x0, y1 - y0);
    if (!off) return draw(ctx);
    const octx = off.getContext("2d") as Ctx;
    octx.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
    octx.globalAlpha = ctx.globalAlpha;
    draw(octx);
    hit = { canvas: off, x: x0, y: y0 };
    cache.set(layer, { key, ...hit });
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(hit.canvas, hit.x, hit.y);
  ctx.restore();
}

/** Artwork for one part, clipped to the preset when the part asks for it. Size = visible bounds. */
export function renderPartArtwork(
  createCanvas: CanvasFactory,
  asset: PanelAsset,
  part: PartDesign | undefined,
  clip: boolean,
  values: FieldValues,
  images: ImageLookup,
): HTMLCanvasElement | OffscreenCanvas {
  const { bounds } = asset;
  const canvas = createCanvas(bounds.w, bounds.h);
  const ctx = canvas.getContext("2d") as Ctx;
  renderArtwork(ctx, part, { w: bounds.w, h: bounds.h }, { w: asset.refBounds.w, h: asset.refBounds.h }, values, images);
  if (clip) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(asset.image, -bounds.x, -bounds.y);
    ctx.globalCompositeOperation = "source-over";
  }
  return canvas;
}

export interface GarmentLayer {
  partId: string;
  name: string;
  x: number;
  y: number;
  preset: HTMLCanvasElement | OffscreenCanvas;
  artwork: HTMLCanvasElement | OffscreenCanvas;
  clipped: boolean;
}

export interface GarmentRender {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  dpi: number;
  layers: GarmentLayer[];
}

export function garmentDpi(assets: Pick<PanelAsset, "dpi">[]): number {
  return assets.reduce((max, a) => Math.max(max, a.dpi || 72), 72);
}

/** Output canvas size for one size of a layout, from its presets alone. */
export function garmentCanvasSize(profile: GarmentProfile, assets: Pick<PanelAsset, "partId" | "width" | "height">[]): { width: number; height: number } {
  const placements = layoutPlacements(profile.parts, assets.map((a) => ({ partId: a.partId, width: a.width, height: a.height })));
  const b = layoutBounds(placements);
  return { width: b.width, height: b.height };
}

/** Renders one garment (one row copy) at one size. */
export function renderGarment(
  createCanvas: CanvasFactory,
  profile: GarmentProfile,
  design: Design,
  assets: PanelAsset[],
  values: FieldValues,
  images: ImageLookup,
): GarmentRender {
  const byPart = new Map(assets.map((a) => [a.partId, a]));
  const placements = documentPlacements(
    layoutPlacements(profile.parts, assets.map((a) => ({ partId: a.partId, width: a.width, height: a.height }))),
  );
  if (placements.length === 0) throw new Error("No garment parts were placed.");
  const { width, height } = layoutBounds(placements);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d") as Ctx;
  const partsById = new Map(enabledPartsSorted(profile.parts).map((p) => [p.id, p]));
  const layers: GarmentLayer[] = [];

  for (const placed of placements) {
    const asset = byPart.get(placed.partId);
    const part = partsById.get(placed.partId);
    if (!asset || !part) continue;
    const { bounds } = asset;
    const preset = createCanvas(bounds.w, bounds.h);
    (preset.getContext("2d") as Ctx).drawImage(asset.image, -bounds.x, -bounds.y);
    const artwork = renderPartArtwork(createCanvas, asset, design.parts[part.id], part.clippingMask, values, images);
    ctx.drawImage(preset, placed.x, placed.y);
    ctx.drawImage(artwork, placed.x, placed.y);
    layers.push({ partId: part.id, name: part.photoshopLayer || part.name, x: placed.x, y: placed.y, preset, artwork, clipped: part.clippingMask });
  }
  return { canvas, width, height, dpi: garmentDpi(assets), layers };
}

/** How far an image layer is enlarged past its own pixels at this size (1 = no enlargement). */
export function imageEnlargement(layer: Extract<DesignLayer, { kind: "image" }>, panel: { w: number; h: number }, ref: { w: number; h: number }, natural: { w: number; h: number }): number {
  if (!natural.w || !natural.h) return 1;
  const c = cropOf(layer);
  natural = { w: natural.w * c.w, h: natural.h * c.h };
  const box = layerBox(layer, panel, ref);
  const s =
    layer.fit === "stretch"
      ? Math.max(box.w / natural.w, box.h / natural.h)
      : layer.fit === "cover"
        ? Math.max(box.w / natural.w, box.h / natural.h)
        : Math.min(box.w / natural.w, box.h / natural.h);
  return s;
}

/** Inverse of layerBox: the stored fractions that put a layer exactly on `box` at this size. */
export function boxToLayer(
  box: Rect,
  sizing: DesignLayer["sizing"],
  panel: { w: number; h: number },
  ref: { w: number; h: number },
): Pick<DesignLayer, "x" | "y" | "w" | "h"> {
  if (sizing === "keep") {
    const s = Math.min(panel.w / ref.w, panel.h / ref.h);
    const w = box.w / (ref.w * s);
    const h = box.h / (ref.h * s);
    return { x: (box.x + box.w / 2) / panel.w - w / 2, y: (box.y + box.h / 2) / panel.h - h / 2, w, h };
  }
  return { x: box.x / panel.w, y: box.y / panel.h, w: box.w / panel.w, h: box.h / panel.h };
}

/** True when a point (artwork pixels) is inside a layer's rotated box. */
export function hitLayer(
  layer: DesignLayer,
  point: { x: number; y: number },
  panel: { w: number; h: number },
  ref: { w: number; h: number },
  /** How near (in panel pixels) counts as on a drawn shape, so thin lines stay easy to click. */
  slack = 0,
): boolean {
  const box = layerBox(layer, panel, ref);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const a = (-layer.rotation * Math.PI) / 180;
  const dx = point.x - cx;
  const dy = point.y - cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  if (Math.abs(lx) > box.w / 2 + slack || Math.abs(ly) > box.h / 2 + slack) return false;
  // Drawn shapes count only where they are painted, not across their whole box: a pair of side panels or
  // a thin piping line must not catch clicks meant for what shows through the middle.
  // Vector art (imported designs, traced pictures) counts only where it is painted too: an imported design's
  // layers each cover the whole part, so a box test would always pick the top one.
  if (layer.kind === "vector") {
    const probe = hitContext();
    if (!probe) return Math.abs(lx) <= box.w / 2 && Math.abs(ly) <= box.h / 2;
    // Art that stops at its box can't be picked outside it.
    if ((layer.fit || layer.cropped) && (Math.abs(lx) > box.w / 2 + slack || Math.abs(ly) > box.h / 2 + slack)) return false;
    const f = layerFrame(layer, panel, ref);
    const kx = f.sx || 1;
    const ky = f.sy || 1;
    return hitVector(layer, (layer.flipX ? -lx : lx) / kx + f.baseW / 2, (layer.flipY ? -ly : ly) / ky + f.baseH / 2, f.baseW, f.baseH, slack / Math.min(kx, ky), probe);
  }
  if (layer.kind !== "shape" || (layer.shape !== "path" && layer.shape !== "ellipse")) return Math.abs(lx) <= box.w / 2 && Math.abs(ly) <= box.h / 2;
  const probe = hitContext();
  if (!probe) return true;
  const f = layerFrame(layer, panel, ref);
  const kx = f.sx || 1;
  const ky = f.sy || 1;
  const px = (layer.flipX ? -lx : lx) / kx + f.baseW / 2;
  const py = (layer.flipY ? -ly : ly) / ky + f.baseH / 2;
  const outline = shapeOutline(layer, f.baseW, f.baseH);
  // A shape with no fill (an open Pen path) counts only along its line.
  if (!isClear(layer.fill) && layer.fill !== "transparent" && probe.isPointInPath(outline, px, py, "nonzero")) return true;
  if (layer.strokeWidth > 0 || slack > 0) {
    probe.lineWidth = Math.max(layer.strokeWidth * strokeBasis(layer, f.baseW, f.baseH), (slack * 2) / Math.min(kx, ky));
    return probe.isPointInStroke(outline, px, py);
  }
  return false;
}

/** Bounding boxes of vector groups in drawing units (all their numbers are absolute x, y pairs), made once each. */
const groupBoxes = new WeakMap<object, [number, number, number, number]>();
function groupBox(g: VectorGroup): [number, number, number, number] {
  let b = groupBoxes.get(g);
  if (!b) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    const nums = g.d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = +nums[i];
      const y = +nums[i + 1];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (g.at?.length) {
      const xs = g.at.map((p) => p[0]);
      const ys = g.at.map((p) => p[1]);
      [x0, x1, y0, y1] = [x0 + Math.min(0, ...xs), x1 + Math.max(0, ...xs), y0 + Math.min(0, ...ys), y1 + Math.max(0, ...ys)];
    }
    const pad = (g.stroke ?? 0) / 2;
    b = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
    groupBoxes.set(g, b);
  }
  return b;
}

/**
 * Whether a point of the layer's box (px, py, in box units of w × h) is on painted vector art: inside a filled
 * shape (with its fill rule and clips) or near an outline. `slack` is in box units.
 */
function hitVector(layer: Extract<DesignLayer, { kind: "vector" }>, px: number, py: number, w: number, h: number, slack: number, probe: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D): boolean {
  if (!layer.vw || !layer.vh) return false;
  const stretch = layer.fit === "stretch";
  const cover = layer.fit === "cover";
  const s = cover ? Math.max(w / layer.vw, h / layer.vh) : Math.min(w / layer.vw, h / layer.vh);
  const sx = stretch ? w / layer.vw : s;
  const sy = stretch ? h / layer.vh : s;
  const ox = stretch ? 0 : (w - layer.vw * s) / 2;
  const oy = stretch ? 0 : (h - layer.vh * s) / 2;
  const ax = (px - ox) / sx;
  const ay = (py - oy) / sy;
  const near = slack / Math.min(sx, sy);
  probe.setTransform(1, 0, 0, 1, 0, 0);
  // Top group first: the first painted one decides.
  for (let i = layer.groups.length - 1; i >= 0; i--) {
    const g = layer.groups[i];
    if (g.opacity !== undefined && g.opacity < 0.05) continue;
    const [x0, y0, x1, y1] = groupBox(g);
    if (ax < x0 - near || ax > x1 + near || ay < y0 - near || ay > y1 + near) continue;
    if (g.clips?.some((c) => !probe.isPointInPath(clipPath(c), ax, ay))) continue;
    const path = groupPath(g);
    if (g.stroke) {
      probe.lineWidth = Math.max(g.stroke, near * 2);
      if (probe.isPointInStroke(path, ax, ay)) return true;
      continue;
    }
    if (probe.isPointInPath(path, ax, ay, g.evenOdd ? "evenodd" : "nonzero")) return true;
    // The "near the edge" allowance helps thin shapes; on huge fills (whole-page textures) it costs ~25x more per
    // hover and is not needed, so those count only where they are painted.
    if (near > 0 && g.d.length < 60_000) {
      probe.lineWidth = near * 2;
      if (probe.isPointInStroke(path, ax, ay)) return true;
    }
  }
  return false;
}

let probeCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
/** A 1×1 context for point-in-shape tests; null where there is no canvas (tests, the main process). */
function hitContext() {
  if (probeCtx === undefined) {
    const c = makeCanvas(1, 1);
    probeCtx = (c?.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null) ?? null;
  }
  return probeCtx;
}
