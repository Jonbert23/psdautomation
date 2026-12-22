import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { DesignLayer, EraseStroke } from "@shared/design";
import { layerFrame, layerMatrix } from "@shared/render";
import type { StudioPanel } from "@shared/studio";

/**
 * The Eraser (E), drawn over the canvas, as in Photoshop: drag to erase the selected layer, Shift-click to erase in
 * a straight line from the last point, [ and ] change the size, Shift+[ and Shift+] the hardness, 1–0 the opacity.
 *
 * Each drag becomes one stroke on the layer (see EraseStroke), so the artwork stays sharp and one Undo takes a
 * whole stroke back. The brush outline follows the pointer at its real size.
 */

export interface EraserBrush {
  /** Diameter, in document pixels (the part's own pixels, as Photoshop measures brushes). */
  size: number;
  /** 0..1 */
  hardness: number;
  /** 0..1 */
  opacity: number;
}

type Placed = { panel: StudioPanel; x: number; y: number };

export interface EraserOverlayProps {
  placed: Placed[];
  scale: number;
  width: number;
  height: number;
  /** The layer being erased (the selected one), or null with the reason it can't be. */
  target: { partId: string; layer: DesignLayer } | null;
  blocked: string | null;
  brush: EraserBrush;
  setBrush: (b: EraserBrush) => void;
  begin: () => void;
  end: () => void;
  write: (partId: string, layerId: string, erase: EraseStroke[]) => void;
  onHint: (text: string) => void;
  exit: () => void;
}

export const ERASER_SIZES = [1, 2, 3, 5, 8, 12, 16, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500];

/** The next brush size up or down, in Photoshop's steps. */
export function stepSize(size: number, up: boolean): number {
  if (up) return ERASER_SIZES.find((s) => s > size) ?? ERASER_SIZES[ERASER_SIZES.length - 1];
  return [...ERASER_SIZES].reverse().find((s) => s < size) ?? ERASER_SIZES[0];
}

export function EraserOverlay(p: EraserOverlayProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  /** The stroke being drawn: the layer's earlier strokes and this one's points. */
  const live = useRef<{ partId: string; layerId: string; before: EraseStroke[]; stroke: EraseStroke; toLayer: (x: number, y: number) => [number, number] } | null>(null);
  /** Where the last stroke ended, in document pixels, for Shift-click lines. */
  const last = useRef<{ layerId: string; x: number; y: number } | null>(null);
  const frame = useRef(0);
  const props = useRef(p);
  props.current = p;

  useEffect(() => {
    const { blocked, target } = p;
    p.onHint(blocked ?? (target ? `Drag to erase “${target.layer.name}”. Shift-click erases in a straight line. [ ] size · Shift+[ ] hardness · 1–0 opacity.` : ""));
  }, [p.blocked, p.target?.layer.id, p.target?.layer.name]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { brush, setBrush, exit } = props.current;
      if (e.key === "[" || e.key === "]" || e.key === "{" || e.key === "}") {
        e.preventDefault();
        e.stopPropagation();
        const up = e.key === "]" || e.key === "}";
        if (e.shiftKey) setBrush({ ...brush, hardness: Math.max(0, Math.min(1, Math.round((brush.hardness + (up ? 0.25 : -0.25)) * 4) / 4)) });
        else setBrush({ ...brush, size: stepSize(brush.size, up) });
      } else if (/^[0-9]$/.test(e.key) && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        setBrush({ ...brush, opacity: e.key === "0" ? 1 : Number(e.key) / 10 });
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        exit();
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function docPoint(e: { clientX: number; clientY: number }) {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / p.scale, y: (e.clientY - r.top) / p.scale };
  }

  /** Document pixels to the layer's own box fractions (0..1), and the brush radius as EraseStroke.r. */
  function mapping(partId: string, layer: DesignLayer) {
    const pl = p.placed.find((x) => x.panel.partId === partId);
    if (!pl) return null;
    const f = layerFrame(layer, { w: pl.panel.bounds.w, h: pl.panel.bounds.h }, pl.panel.refBounds);
    if (!f.baseW || !f.baseH) return null;
    const inv = layerMatrix(new DOMMatrix(), layer, f).inverse();
    const toLayer = (x: number, y: number): [number, number] => {
      const q = inv.transformPoint(new DOMPoint(x - pl.x, y - pl.y));
      return [q.x / f.baseW, q.y / f.baseH];
    };
    // The brush is round on the part; on a stretched layer its share of the box follows the average scale.
    const k = Math.sqrt(Math.abs(f.sx * f.sy)) || 1;
    const r = p.brush.size / 2 / k / Math.max(f.baseW, f.baseH);
    return { toLayer, r };
  }

  function flush() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const s = live.current;
      if (s) props.current.write(s.partId, s.layerId, [...s.before, { ...s.stroke, pts: [...s.stroke.pts] }]);
    });
  }

  function down(e: RPointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const { target, blocked } = p;
    if (!target || blocked) return;
    const m = mapping(target.partId, target.layer);
    if (!m) return;
    const pt = docPoint(e);
    const stroke: EraseStroke = { pts: [], r: m.r, hardness: p.brush.hardness, opacity: p.brush.opacity };
    const from = e.shiftKey && last.current?.layerId === target.layer.id ? last.current : null;
    if (from) stroke.pts.push(...m.toLayer(from.x, from.y));
    stroke.pts.push(...m.toLayer(pt.x, pt.y));
    ref.current?.setPointerCapture(e.pointerId);
    p.begin();
    live.current = { partId: target.partId, layerId: target.layer.id, before: target.layer.erase ?? [], stroke, toLayer: m.toLayer };
    last.current = { layerId: target.layer.id, ...pt };
    flush();
  }

  function move(e: RPointerEvent) {
    const pt = docPoint(e);
    setAt(pt);
    const s = live.current;
    if (!s) return;
    const [u, v] = s.toLayer(pt.x, pt.y);
    const n = s.stroke.pts.length;
    // A new point only once the pointer has moved a tenth of the brush, so long strokes stay light.
    const du = u - s.stroke.pts[n - 2];
    const dv = v - s.stroke.pts[n - 1];
    if (Math.hypot(du, dv) < s.stroke.r * 0.1) return;
    s.stroke.pts.push(u, v);
    last.current = { layerId: s.layerId, ...pt };
    flush();
  }

  function up() {
    const s = live.current;
    if (!s) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    p.write(s.partId, s.layerId, [...s.before, s.stroke]);
    live.current = null;
    p.end();
  }

  const d = p.brush.size * p.scale;
  return (
    <div
      ref={ref}
      className={p.blocked || !p.target ? "eraser-ovl off" : "eraser-ovl"}
      style={{ width: p.width, height: p.height }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => !live.current && setAt(null)}
    >
      {at && p.target && !p.blocked ? (
        <span
          className="eraser-tip"
          aria-hidden="true"
          style={{ left: at.x * p.scale, top: at.y * p.scale, width: Math.max(4, d), height: Math.max(4, d), opacity: d < 4 ? 0.6 : 1 }}
        >
          {p.brush.hardness < 0.99 && d > 12 ? <span className="eraser-tip-core" style={{ inset: `${(d * (1 - p.brush.hardness)) / 2}px` }} /> : null}
        </span>
      ) : null}
    </div>
  );
}
