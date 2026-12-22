import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { DesignLayer, ShapeLayer } from "@shared/design";
import { isPathEditable, layerPath } from "@shared/penLayer";
import {
  applyAuto,
  bendSegment,
  clonePath,
  constrain45,
  cubic,
  deletePoints,
  deleteSplit,
  fitFreehand,
  makeAuto,
  dist,
  insertPoint,
  makeCorner,
  makeSmooth,
  moveAnchor,
  moveHandle,
  nearestOnSegment,
  reverseSub,
  segments,
  type PathOp,
  type PenPath,
  type PenPoint,
  type Pt,
} from "@shared/penPath";
import type { StudioPanel } from "@shared/studio";

/**
 * The Pen tool (P) and Direct Selection tool (A), drawn over the canvas.
 *
 * Pen, as in Illustrator and Photoshop:
 *   click = corner point · click-drag = smooth point (Alt while dragging breaks the handles, Space moves the point,
 *   Shift keeps 45°) · click the first point = close · Enter or Esc = finish an open path · Backspace = take the
 *   last point back · on a selected path: over a segment = add a point, over a point = delete it, Alt over a point =
 *   convert it (click: corner, drag: pull smooth handles) · over an open path's end = continue it ·
 *   hold Ctrl/Cmd = Direct Selection for a moment.
 * Direct Selection: click or Shift-click points, drag them (arrows nudge), drag handles (Alt breaks a smooth
 *   point), drag a segment to bend it, drag on empty canvas to box-select points, Delete removes them.
 *
 * The path shown is always read back from the layer, so undo and redo simply work. A path of one point (just
 * started) lives here until the second point makes it a layer.
 */

export type PenTool = "pen" | "curvature" | "freeform" | "direct";
type Tool = PenTool;
type Placed = { panel: StudioPanel; x: number; y: number };
type Hint =
  | "new"
  | "add"
  | "remove"
  | "close"
  | "continue"
  | "convert"
  | "corner"
  | "point"
  | "handle"
  | "segment"
  | "direct"
  | "whole"
  | "curve-new"
  | "curve-add"
  | "curve-point"
  | "free"
  | "none";

export interface PenOverlayProps {
  tool: Tool;
  placed: Placed[];
  scale: number;
  width: number;
  height: number;
  /** The selected layer, when the tools can edit its outline. */
  target: { partId: string; layer: ShapeLayer } | null;
  /** Visible, unlocked layers of a part (to continue another open path, or pick one). */
  layersOf: (partId: string) => DesignLayer[];
  /** Start one undo step; `write`/`remove` change the design live; `end` records the step. */
  begin: () => void;
  end: () => void;
  /** Writes a path (panel pixels) to a layer, or makes a new path layer (layerId null). Returns the layer id. */
  write: (partId: string, layerId: string | null, path: PenPath) => string | null;
  remove: (partId: string, layerId: string) => void;
  select: (partId: string, layerId: string | null) => void;
  /** Leave the tool (back to the Select tool). */
  exit: () => void;
  /** What a click would do now, for the hint under the canvas. */
  onHint: (text: string) => void;
  /** Photoshop's Rubber Band: preview the next segment as the pointer moves (Pen tool). */
  rubberBand: boolean;
  /** Photoshop's Curve Fit for the Freeform Pen, in screen pixels (0.5–10). */
  curveFit: number;
  /**
   * Photoshop's path operation for new paths: "new" makes a new layer; the others add the path to the selected
   * shape, combined, subtracted, intersected or excluded. Shift, Alt and Shift+Alt at the first click pick them too.
   */
  pathOp: "new" | PathOp;
  /** Magnetic: the Freeform Pen snaps to edges in the artwork under it. */
  magnetic: boolean;
  /** The rendered artwork (for the Magnetic Pen to find edges in). */
  canvas: HTMLCanvasElement | null;
}

type Gesture =
  | { kind: "place"; partId: string; layerId: string | null; path: PenPath; si: number; i: number; anchor: Pt; inH: Pt | null; outH: Pt | null; broken: boolean; last: Pt; moved: boolean }
  | { kind: "handle"; partId: string; layerId: string; path: PenPath; si: number; i: number; which: "in" | "out"; free: boolean; mirror: boolean }
  | { kind: "convert"; partId: string; layerId: string; path: PenPath; si: number; i: number; at: Pt; moved: boolean }
  | { kind: "move"; partId: string; layerId: string | null; path: PenPath; keys: Set<string>; from: Pt; moved: boolean }
  | { kind: "free"; partId: string; pts: Pt[]; op: PathOp | null; layerId: string | null }
  | { kind: "bend"; partId: string; layerId: string; path: PenPath; si: number; seg: number; t: number; from: Pt }
  | { kind: "box"; partId: string; from: Pt; to: Pt; add: boolean };

const key = (si: number, i: number) => `${si}:${i}`;
/** Screen pixels within which a point, handle or segment counts as under the pointer. */
const HIT = 7;

const HINTS: Record<Hint, string> = {
  new: "Click to start a path · drag to pull a curve",
  add: "Click to add a point on this segment",
  remove: "Click to delete this point · Alt-click to convert it",
  close: "Click to close the path",
  continue: "Click to continue this path",
  convert: "Click: sharp corner · drag: smooth curve",
  corner: "Click: next segment leaves straight · drag: new handle",
  point: "Drag to move · Shift-click to add to the selection",
  handle: "Drag the handle · Alt breaks the curve into a corner",
  segment: "Drag to bend the segment",
  direct: "Click a point · drag a box to select points · Ctrl+Alt-click takes the whole path",
  whole: "Drag to move the whole path",
  "curve-new": "Click to add a point · double-click for a corner · click the first point to close",
  "curve-add": "Click to add a point on the curve, then drag it",
  "curve-point": "Drag to move · double-click: corner ↔ smooth · Delete removes it",
  free: "Drag to draw freely · end on the start to close",
  none: "",
};

export function PenOverlay(props: PenOverlayProps) {
  const { tool, placed, scale, target } = props;
  const [draft, setDraft] = useState<{ partId: string; path: PenPath } | null>(null);
  const [drawing, setDrawing] = useState<{ layerId: string | null; si: number } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pointer, setPointer] = useState<{ partId: string; p: Pt; shift: boolean } | null>(null);
  const [hint, setHint] = useState<Hint>("new");
  const [box, setBox] = useState<{ partId: string; a: Pt; b: Pt } | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const space = useRef(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);
  /** Caps Lock: a precise crosshair cursor, as in Photoshop. */
  const [precise, setPrecise] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const placeOf = (partId: string) => placed.find((p) => p.panel.partId === partId);
  const sizeOf = (pl: Placed) => ({ w: pl.panel.bounds.w, h: pl.panel.bounds.h });

  /** The path on screen: the one-point draft, or the target layer's outline in panel pixels. */
  const targetPath = useMemo(() => {
    if (!target) return null;
    const pl = placeOf(target.partId);
    return pl ? layerPath(target.layer, sizeOf(pl), pl.panel.refBounds) : null;
  }, [target, placed]); // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * While a drag is under way the path lives only here and is drawn as the outline, as in Photoshop: redrawing
   * the whole print-size artwork on every pointer move made handles lag behind the hand. It is written to the
   * layer once, when the button comes up.
   */
  const [live, setLive] = useState<{ partId: string; layerId: string | null; path: PenPath } | null>(null);
  const liveRef = useRef(live);
  function stage(g: { partId: string; layerId: string | null }, path: PenPath) {
    liveRef.current = { partId: g.partId, layerId: g.layerId, path: applyAuto(path) };
    setLive(liveRef.current);
  }
  const shown: { partId: string; layerId: string | null; path: PenPath } | null = live
    ? live
    : draft
    ? { partId: draft.partId, layerId: null, path: draft.path }
    : target && targetPath
      ? { partId: target.partId, layerId: target.layer.id, path: targetPath }
      : null;

  // Drawing stops when its layer goes away (undo, delete) or is no longer selected; the point selection belongs
  // to one layer.
  const targetId = target?.layer.id ?? null;
  const pendingSel = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (drawing?.layerId && drawing.layerId !== targetId) setDrawing(null);
    setSelected(pendingSel.current ?? new Set());
    pendingSel.current = null;
  }, [targetId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!drawing?.layerId || !targetPath) return;
    const s = targetPath[drawing.si];
    if (!s || s.closed) setDrawing(null);
  }, [targetPath, drawing]);
  // Choosing a path operation with points selected (Edit points) gives it to the sub-paths they are on, as choosing
  // one for a selected path component does in Photoshop.
  const firstOp = useRef(true);
  useEffect(() => {
    if (firstOp.current) {
      firstOp.current = false;
      return;
    }
    if (props.pathOp === "new" || !selected.size || !shown?.layerId) return;
    const subs = new Set([...selected].map((k) => Number(k.split(":")[0])));
    const op = props.pathOp;
    const path = shown.path.map((s, si) => (subs.has(si) && si > 0 ? { ...s, op } : s));
    props.begin();
    put(shown.partId, shown.layerId, path);
    props.end();
  }, [props.pathOp]); // eslint-disable-line react-hooks/exhaustive-deps
  // Switching tools finishes what was being drawn.
  useEffect(() => {
    setDrawing(null);
    setDraft(null);
    setSelected(new Set());
  }, [tool]);

  const effective: Tool = tool !== "direct" && ctrlHeld ? "direct" : tool;
  useEffect(() => props.onHint(HINTS[hint]), [hint]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- coordinates ---------- */
  function docPoint(e: { clientX: number; clientY: number }): Pt {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }
  /** The part under a document point, and the point on it. */
  function onPart(d: Pt, prefer?: string): { partId: string; p: Pt } | null {
    if (prefer) {
      const pl = placeOf(prefer);
      if (pl) return { partId: prefer, p: { x: d.x - pl.x, y: d.y - pl.y } };
    }
    const pl = placed.find(({ panel, x, y }) => d.x >= x && d.x <= x + panel.bounds.w && d.y >= y && d.y <= y + panel.bounds.h);
    return pl ? { partId: pl.panel.partId, p: { x: d.x - pl.x, y: d.y - pl.y } } : null;
  }
  const r = HIT / scale;

  /* ---------- hit tests on the shown path ---------- */
  function hitAnchor(path: PenPath, p: Pt): { si: number; i: number } | null {
    let best: { si: number; i: number; d: number } | null = null;
    path.forEach((s, si) =>
      s.points.forEach((q, i) => {
        const d = dist(q, p);
        if (d <= r && (!best || d < best.d)) best = { si, i, d };
      }),
    );
    return best;
  }
  /** Handles that are drawn (and so can be grabbed). */
  function visibleHandles(path: PenPath): { si: number; i: number; which: "in" | "out" }[] {
    const out: { si: number; i: number; which: "in" | "out" }[] = [];
    const seen = new Set<string>();
    const add = (si: number, i: number, which: "in" | "out") => {
      const q = path[si]?.points[i];
      const k = `${si}:${i}:${which}`;
      if (q?.[which] && dist(q[which]!, q) > 1e-6 && !seen.has(k)) {
        seen.add(k);
        out.push({ si, i, which });
      }
    };
    const g = gesture.current;
    if (g && (g.kind === "handle" || g.kind === "convert")) {
      add(g.si, g.i, "in");
      add(g.si, g.i, "out");
    }
    if (effective === "pen" && drawing) {
      const s = path[drawing.si];
      if (s) {
        const n = s.points.length;
        add(drawing.si, n - 1, "in");
        add(drawing.si, n - 1, "out");
        if (n > 1) add(drawing.si, n - 2, "out");
      }
      return out;
    }
    for (const k of selected) {
      const [si, i] = k.split(":").map(Number);
      const s = path[si];
      if (!s) continue;
      add(si, i, "in");
      add(si, i, "out");
      const n = s.points.length;
      const prev = i > 0 ? i - 1 : s.closed ? n - 1 : -1;
      const next = i < n - 1 ? i + 1 : s.closed ? 0 : -1;
      if (prev >= 0) add(si, prev, "out");
      if (next >= 0) add(si, next, "in");
    }
    return out;
  }
  function hitHandle(path: PenPath, p: Pt) {
    let best: { si: number; i: number; which: "in" | "out"; d: number } | null = null;
    for (const h of visibleHandles(path)) {
      const d = dist(path[h.si].points[h.i][h.which]!, p);
      if (d <= r && (!best || d < best.d)) best = { ...h, d };
    }
    return best;
  }
  function hitSegment(path: PenPath, p: Pt): { si: number; seg: number; t: number } | null {
    let best: { si: number; seg: number; t: number; d: number } | null = null;
    path.forEach((s, si) =>
      segments(s).forEach(([i, j], seg) => {
        const n = nearestOnSegment(s.points[i], s.points[j], p);
        if (n.d <= r && (!best || n.d < best.d)) best = { si, seg, t: n.t, d: n.d };
      }),
    );
    return best;
  }
  /** An open end of another path on the part (to continue it with the Pen). */
  function hitOtherEnd(partId: string, p: Pt): { layer: ShapeLayer; path: PenPath; si: number; i: number } | null {
    const pl = placeOf(partId);
    if (!pl) return null;
    for (const l of [...props.layersOf(partId)].reverse()) {
      if (!isPathEditable(l) || l.id === target?.layer.id || !l.pen) continue;
      const path = layerPath(l, sizeOf(pl), pl.panel.refBounds);
      for (let si = 0; si < path.length; si++) {
        const s = path[si];
        if (s.closed) continue;
        for (const i of [0, s.points.length - 1]) if (dist(s.points[i], p) <= r) return { layer: l, path, si, i };
      }
    }
    return null;
  }

  /* ---------- writing ---------- */
  /** Writes the path; a draft becomes a layer once it has two points. Returns the layer id (null: still a draft). */
  function put(partId: string, layerId: string | null, raw: PenPath): string | null {
    const path = applyAuto(raw);
    if (layerId) {
      if (!path.some((s) => s.points.length >= 2)) {
        props.remove(partId, layerId);
        return null;
      }
      props.write(partId, layerId, path);
      return layerId;
    }
    const count = path.reduce((n, s) => n + s.points.length, 0);
    if (count < 2) {
      setDraft({ partId, path });
      return null;
    }
    setDraft(null);
    return props.write(partId, null, path);
  }

  /* ---------- pointer ---------- */
  function onDown(e: RPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const d = docPoint(e);
    svgRef.current?.setPointerCapture(e.pointerId);
    const asDirect = effective === "direct" || e.metaKey || e.ctrlKey;
    if (asDirect) return downDirect(e, d);
    if (tool === "freeform") return downFree(e, d);
    if (tool === "curvature") return downCurve(e, d);
    downPen(e, d);
  }

  function downPen(e: RPointerEvent, d: Pt) {
    // Drawing: add to the end of the open sub-path.
    if (drawing && shown && (drawing.layerId === shown.layerId)) {
      const { partId, layerId } = shown;
      const pl = placeOf(partId)!;
      const p = { x: d.x - pl.x, y: d.y - pl.y };
      const path = clonePath(shown.path);
      const s = path[drawing.si];
      const n = s.points.length;
      props.begin();
      if (n >= 2 && dist(s.points[0], p) <= r) {
        // Close; a drag shapes the closing curve through the first point.
        s.closed = true;
        const id = put(partId, layerId, path);
        setDrawing(null);
        setHint("new");
        if (id) gesture.current = { kind: "handle", partId, layerId: id, path, si: drawing.si, i: 0, which: "out", free: e.altKey, mirror: true };
        return;
      }
      if (dist(s.points[n - 1], p) <= r) {
        // The last point: the next segment leaves straight; a drag pulls one new handle.
        s.points[n - 1] = { ...s.points[n - 1], out: undefined, smooth: false };
        delete s.points[n - 1].out;
        delete s.points[n - 1].smooth;
        const id = put(partId, layerId, path);
        const q = s.points[n - 1];
        if (id) gesture.current = { kind: "handle", partId, layerId: id, path, si: drawing.si, i: n - 1, which: "out", free: true, mirror: false };
        else gesture.current = place(partId, null, path, drawing.si, n - 1, p, q.in ?? null);
        return;
      }
      const at = e.shiftKey ? constrain45(s.points[n - 1], p) : p;
      s.points.push({ x: at.x, y: at.y });
      const id = put(partId, layerId, path);
      if (id && !layerId) setDrawing({ layerId: id, si: drawing.si });
      gesture.current = place(partId, id, path, drawing.si, n, p, null);
      return;
    }

    const hitPart = onPart(d);
    // On the selected path: add, delete, convert or continue.
    if (shown?.layerId && target) {
      const pl = placeOf(shown.partId)!;
      const p = { x: d.x - pl.x, y: d.y - pl.y };
      const a = hitAnchor(shown.path, p);
      if (a) {
        const s = shown.path[a.si];
        props.begin();
        if (e.altKey) {
          gesture.current = { kind: "convert", partId: shown.partId, layerId: shown.layerId, path: clonePath(shown.path), si: a.si, i: a.i, at: s.points[a.i], moved: false };
          return;
        }
        if (!s.closed && (a.i === 0 || a.i === s.points.length - 1)) {
          // Continue from this end (drawing always adds at the end, so turn the sub-path round when it is the start).
          const path = clonePath(shown.path);
          if (a.i === 0 && s.points.length > 1) path[a.si] = reverseSub(path[a.si]);
          const last = path[a.si].points.length - 1;
          put(shown.partId, shown.layerId, path);
          setDrawing({ layerId: shown.layerId, si: a.si });
          gesture.current = { kind: "handle", partId: shown.partId, layerId: shown.layerId, path, si: a.si, i: last, which: "out", free: true, mirror: false };
          return;
        }
        put(shown.partId, shown.layerId, deletePoints(shown.path, new Set([key(a.si, a.i)])));
        props.end();
        return;
      }
      const seg = hitSegment(shown.path, p);
      if (seg) {
        props.begin();
        const { path, index } = insertPoint(shown.path, seg.si, seg.seg, seg.t);
        put(shown.partId, shown.layerId, path);
        props.end();
        setSelected(new Set([key(seg.si, index)]));
        return;
      }
    }
    if (!hitPart) return;
    // Another open path's end on this part: continue it.
    const other = hitOtherEnd(hitPart.partId, hitPart.p);
    if (other) {
      props.begin();
      props.select(hitPart.partId, other.layer.id);
      const path = clonePath(other.path);
      if (other.i === 0 && path[other.si].points.length > 1) path[other.si] = reverseSub(path[other.si]);
      put(hitPart.partId, other.layer.id, path);
      setDrawing({ layerId: other.layer.id, si: other.si });
      gesture.current = { kind: "handle", partId: hitPart.partId, layerId: other.layer.id, path, si: other.si, i: path[other.si].points.length - 1, which: "out", free: true, mirror: false };
      return;
    }
    // A new path: on the selected shape with a path operation, or a layer of its own.
    const op = opFor(e, hitPart.partId);
    if (op && shown?.layerId) {
      props.begin();
      const { path, si } = addSub(op, { x: hitPart.p.x, y: hitPart.p.y });
      put(shown.partId, shown.layerId, path);
      setDrawing({ layerId: shown.layerId, si });
      gesture.current = place(shown.partId, shown.layerId, path, si, 0, hitPart.p, null);
      return;
    }
    props.select(hitPart.partId, null);
    const path: PenPath = [{ closed: false, points: [{ x: hitPart.p.x, y: hitPart.p.y }] }];
    setDraft({ partId: hitPart.partId, path });
    setDrawing({ layerId: null, si: 0 });
    gesture.current = place(hitPart.partId, null, path, 0, 0, hitPart.p, null);
  }

  /** The path operation a new path takes: Shift = combine, Alt = subtract, Shift+Alt = intersect (as in Photoshop). */
  function opFor(e: { shiftKey: boolean; altKey: boolean }, partId: string): PathOp | null {
    if (!target || target.partId !== partId || !shown?.layerId) return null;
    if (e.shiftKey && e.altKey) return "intersect";
    if (e.shiftKey) return "add";
    if (e.altKey) return "subtract";
    return props.pathOp === "new" ? null : props.pathOp;
  }
  /** Starts a new sub-path on the selected shape (a path operation). Returns its path and index. */
  function addSub(op: PathOp, first: PenPoint): { path: PenPath; si: number } {
    const path = clonePath(shown!.path);
    path.push({ closed: false, ...(op !== "add" ? { op } : {}), points: [first] });
    return { path, si: path.length - 1 };
  }

  /** Dragging out a point just placed (or re-dragging the one point of a draft). */
  function place(partId: string, layerId: string | null, path: PenPath, si: number, i: number, from: Pt, inH: Pt | null): Gesture {
    const q = path[si].points[i];
    return { kind: "place", partId, layerId, path, si, i, anchor: { x: q.x, y: q.y }, inH, outH: null, broken: !!inH, last: from, moved: false };
  }

  /** Freeform Pen: the stroke is gathered here and fitted to a smooth path when the button comes up. */
  function downFree(e: RPointerEvent, d: Pt) {
    const hit = onPart(d);
    if (!hit) return;
    const op = opFor(e, hit.partId);
    if (!op) props.select(hit.partId, null);
    setDrawing(null);
    setDraft(null);
    const at = props.magnetic ? snapToEdge(d, hit.partId) : hit.p;
    gesture.current = { kind: "free", partId: hit.partId, pts: [at], op, layerId: op ? shown?.layerId ?? null : null };
  }

  /**
   * Magnetic Pen: the nearest strong edge in the drawn artwork within a few screen pixels of the pointer (where
   * the brightness changes most), or the pointer itself where there is no clear edge.
   */
  function snapToEdge(d: Pt, partId: string): Pt {
    const pl = placeOf(partId)!;
    const local = { x: d.x - pl.x, y: d.y - pl.y };
    const c = props.canvas;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !c.clientWidth) return local;
    const k = c.width / c.clientWidth;
    const R = Math.round(10 * k);
    const cx = Math.round(d.x * scale * k);
    const cy = Math.round(d.y * scale * k);
    const x0 = Math.max(0, cx - R);
    const y0 = Math.max(0, cy - R);
    const w = Math.min(c.width, cx + R + 1) - x0;
    const h = Math.min(c.height, cy + R + 1) - y0;
    if (w < 3 || h < 3) return local;
    const px = ctx.getImageData(x0, y0, w, h).data;
    const lum = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    };
    let best = 0;
    let bx = cx;
    let by = cy;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const gx = lum(x + 1, y) - lum(x - 1, y);
        const gy = lum(x, y + 1) - lum(x, y - 1);
        const dd = Math.hypot(x0 + x - cx, y0 + y - cy) / R;
        // Strong edges win; among equals, the nearer one.
        const score = Math.hypot(gx, gy) * (1 - 0.5 * dd);
        if (score > best) {
          best = score;
          bx = x0 + x;
          by = y0 + y;
        }
      }
    if (best < 24) return local;
    return { x: bx / (scale * k) - pl.x, y: by / (scale * k) - pl.y };
  }

  /**
   * Curvature Pen, as in Photoshop: each click adds a point the curve flows smoothly through; a double-click makes
   * a corner; points (new or old) are dragged to reshape; clicking the first point closes.
   */
  function downCurve(e: RPointerEvent, d: Pt) {
    if (drawing && shown && drawing.layerId === shown.layerId) {
      const { partId, layerId } = shown;
      const pl = placeOf(partId)!;
      const p = { x: d.x - pl.x, y: d.y - pl.y };
      const path = clonePath(shown.path);
      const s = path[drawing.si];
      const n = s.points.length;
      if (n >= 3 && dist(s.points[0], p) <= r) {
        props.begin();
        s.closed = true;
        put(partId, layerId, path);
        props.end();
        setDrawing(null);
        setHint("curve-new");
        return;
      }
      // The second click of a double-click lands on the point just made: leave it for the double-click.
      if (dist(s.points[n - 1], p) <= r) return;
      const at = e.shiftKey ? constrain45(s.points[n - 1], p) : p;
      s.points.push(makeAuto(at));
      props.begin();
      const id = put(partId, layerId, path);
      if (id && !layerId) setDrawing({ layerId: id, si: drawing.si });
      gesture.current = { kind: "move", partId, layerId: id, path: applyAuto(path), keys: new Set([key(drawing.si, n)]), from: p, moved: false };
      return;
    }
    const hitPart = onPart(d);
    if (shown?.layerId && target) {
      const pl = placeOf(shown.partId)!;
      const p = { x: d.x - pl.x, y: d.y - pl.y };
      const a = hitAnchor(shown.path, p);
      if (a) {
        const s = shown.path[a.si];
        if (!s.closed && (a.i === 0 || a.i === s.points.length - 1) && !e.altKey) {
          // An open end: carry on drawing from it.
          props.begin();
          const path = clonePath(shown.path);
          if (a.i === 0 && s.points.length > 1) path[a.si] = reverseSub(path[a.si]);
          put(shown.partId, shown.layerId, path);
          props.end();
          setDrawing({ layerId: shown.layerId, si: a.si });
          return;
        }
        setSelected(new Set([key(a.si, a.i)]));
        props.begin();
        gesture.current = { kind: "move", partId: shown.partId, layerId: shown.layerId, path: clonePath(shown.path), keys: new Set([key(a.si, a.i)]), from: p, moved: false };
        return;
      }
      const seg = hitSegment(shown.path, p);
      if (seg) {
        props.begin();
        const { path, index } = insertPoint(shown.path, seg.si, seg.seg, seg.t);
        const q = path[seg.si].points[index];
        path[seg.si].points[index] = makeAuto(q);
        put(shown.partId, shown.layerId, path);
        setSelected(new Set([key(seg.si, index)]));
        gesture.current = { kind: "move", partId: shown.partId, layerId: shown.layerId, path: applyAuto(path), keys: new Set([key(seg.si, index)]), from: p, moved: false };
        return;
      }
    }
    if (!hitPart) return;
    const other = hitOtherEnd(hitPart.partId, hitPart.p);
    if (other) {
      props.begin();
      props.select(hitPart.partId, other.layer.id);
      const path = clonePath(other.path);
      if (other.i === 0 && path[other.si].points.length > 1) path[other.si] = reverseSub(path[other.si]);
      put(hitPart.partId, other.layer.id, path);
      props.end();
      setDrawing({ layerId: other.layer.id, si: other.si });
      return;
    }
    const op = opFor(e, hitPart.partId);
    if (op && shown?.layerId) {
      props.begin();
      const { path, si } = addSub(op, makeAuto(hitPart.p));
      put(shown.partId, shown.layerId, path);
      setDrawing({ layerId: shown.layerId, si });
      gesture.current = { kind: "move", partId: shown.partId, layerId: shown.layerId, path, keys: new Set([key(si, 0)]), from: hitPart.p, moved: false };
      return;
    }
    props.select(hitPart.partId, null);
    const path: PenPath = [{ closed: false, points: [makeAuto(hitPart.p)] }];
    setDraft({ partId: hitPart.partId, path });
    setDrawing({ layerId: null, si: 0 });
    gesture.current = { kind: "move", partId: hitPart.partId, layerId: null, path, keys: new Set([key(0, 0)]), from: hitPart.p, moved: false };
  }

  /** Double-click with the Curvature Pen: the point becomes a corner, or a corner becomes smooth again. */
  function onDouble(e: React.MouseEvent<SVGSVGElement>) {
    e.stopPropagation();
    if (effective !== "curvature" && !(tool === "curvature" && !ctrlHeld)) return;
    if (!shown) return;
    const pl = placeOf(shown.partId);
    if (!pl) return;
    const d = docPoint(e);
    const p = { x: d.x - pl.x, y: d.y - pl.y };
    const a = hitAnchor(shown.path, p);
    if (!a) return;
    const path = clonePath(shown.path);
    const q = path[a.si].points[a.i];
    path[a.si].points[a.i] = q.auto ? makeCorner(q) : makeAuto(q);
    if (!shown.layerId) {
      setDraft({ partId: shown.partId, path });
      return;
    }
    props.begin();
    put(shown.partId, shown.layerId, path);
    props.end();
  }

  function downDirect(e: RPointerEvent, d: Pt) {
    // Ctrl+Alt (Cmd+Option): Path Selection, the whole path at once.
    if (shown?.layerId && e.altKey && (e.metaKey || e.ctrlKey)) {
      const pl = placeOf(shown.partId)!;
      const p = { x: d.x - pl.x, y: d.y - pl.y };
      const layer = target?.layer;
      if (hitAnchor(shown.path, p) || hitSegment(shown.path, p) || (layer && insideFill(layer, shown.path, p))) {
        const all = new Set(shown.path.flatMap((s, si) => s.points.map((_, i) => key(si, i))));
        setSelected(all);
        props.begin();
        gesture.current = { kind: "move", partId: shown.partId, layerId: shown.layerId, path: clonePath(shown.path), keys: all, from: p, moved: false };
        return;
      }
    }
    if (shown?.layerId) {
      const pl = placeOf(shown.partId)!;
      const p = { x: d.x - pl.x, y: d.y - pl.y };
      const h = hitHandle(shown.path, p);
      if (h) {
        props.begin();
        gesture.current = { kind: "handle", partId: shown.partId, layerId: shown.layerId, path: clonePath(shown.path), si: h.si, i: h.i, which: h.which, free: e.altKey, mirror: false };
        return;
      }
      const a = hitAnchor(shown.path, p);
      if (a) {
        const k = key(a.si, a.i);
        let keys = selected;
        if (e.shiftKey) {
          keys = new Set(selected);
          if (keys.has(k)) keys.delete(k);
          else keys.add(k);
        } else if (!selected.has(k)) keys = new Set([k]);
        setSelected(keys);
        if (!keys.has(k)) return;
        props.begin();
        gesture.current = { kind: "move", partId: shown.partId, layerId: shown.layerId, path: clonePath(shown.path), keys, from: p, moved: false };
        return;
      }
      const seg = hitSegment(shown.path, p);
      if (seg) {
        if (!e.shiftKey) setSelected(new Set());
        props.begin();
        gesture.current = { kind: "bend", partId: shown.partId, layerId: shown.layerId, path: clonePath(shown.path), si: seg.si, seg: seg.seg, t: seg.t, from: p };
        return;
      }
    }
    const hit = onPart(d);
    if (!hit) {
      if (!e.shiftKey) setSelected(new Set());
      return;
    }
    // A layer under the pointer: pick it; a path is picked whole, ready to drag.
    const layers = props.layersOf(hit.partId);
    const pl = placeOf(hit.partId)!;
    const under = [...layers].reverse().find((l) => {
      if (!isPathEditable(l)) return false;
      const path = layerPath(l, sizeOf(pl), pl.panel.refBounds);
      return !!hitSegment(path, hit.p) || insideFill(l, path, hit.p);
    });
    if (under && under.id !== shown?.layerId) {
      const path = layerPath(under as ShapeLayer, sizeOf(pl), pl.panel.refBounds);
      props.select(hit.partId, under.id);
      const all = new Set(path.flatMap((s, si) => s.points.map((_, i) => key(si, i))));
      props.begin();
      // The selection is set when the layer change comes through (it resets the selection).
      pendingSel.current = all;
      gesture.current = { kind: "move", partId: hit.partId, layerId: under.id, path, keys: all, from: hit.p, moved: false };
      return;
    }
    if (under && shown?.layerId === under.id && insideFill(under, shown.path, hit.p)) {
      const all = new Set(shown.path.flatMap((s, si) => s.points.map((_, i) => key(si, i))));
      setSelected(all);
      props.begin();
      gesture.current = { kind: "move", partId: hit.partId, layerId: under.id, path: clonePath(shown.path), keys: all, from: hit.p, moved: false };
      return;
    }
    gesture.current = { kind: "box", partId: hit.partId, from: hit.p, to: hit.p, add: e.shiftKey };
    if (!e.shiftKey) setSelected(new Set());
  }

  function insideFill(l: DesignLayer, path: PenPath, p: Pt): boolean {
    if (l.kind !== "shape" || /^#[0-9a-f]{6}00$/i.test(l.fill)) return false;
    const ctx = probe();
    if (!ctx) return false;
    const p2 = new Path2D(pathData(path));
    return ctx.isPointInPath(p2, p.x, p.y);
  }

  function onMove(e: RPointerEvent<SVGSVGElement>) {
    const d = docPoint(e);
    const g = gesture.current;
    if (!g) {
      hover(e, d);
      return;
    }
    const pl = placeOf(g.partId)!;
    const p = { x: d.x - pl.x, y: d.y - pl.y };
    if (g.kind === "place") {
      if (space.current) {
        // Space: move the point (and its handles) while placing it.
        const dx = p.x - g.last.x;
        const dy = p.y - g.last.y;
        g.anchor = { x: g.anchor.x + dx, y: g.anchor.y + dy };
        if (g.inH) g.inH = { x: g.inH.x + dx, y: g.inH.y + dy };
        if (g.outH) g.outH = { x: g.outH.x + dx, y: g.outH.y + dy };
      } else {
        if (!g.moved && dist(p, g.anchor) * scale < 3) {
          g.last = p;
          return;
        }
        g.moved = true;
        g.outH = e.shiftKey ? constrain45(g.anchor, p) : p;
        // Alt breaks the handles: from then on the incoming one stays where it is (a cusp).
        if (e.altKey) g.broken = true;
        if (!g.broken) g.inH = { x: 2 * g.anchor.x - g.outH.x, y: 2 * g.anchor.y - g.outH.y };
      }
      g.last = p;
      const path = clonePath(g.path);
      const q: PenPoint = { x: g.anchor.x, y: g.anchor.y };
      if (g.inH) q.in = g.inH;
      if (g.outH) q.out = g.outH;
      if (g.outH && !g.broken) q.smooth = true;
      path[g.si].points[g.i] = q;
      stage(g, path);
      return;
    }
    if (g.kind === "handle") {
      const path = clonePath(g.path);
      const q = path[g.si].points[g.i];
      const to = e.shiftKey ? constrain45(q, p) : p;
      const breakLine = g.free || e.altKey;
      let next = moveHandle(q, g.which, to, breakLine);
      if (g.mirror) {
        // Closing with a drag, as in Photoshop: you drag the way the path goes on, and the closing segment takes
        // the handle on the other side. With Alt only that closing handle moves (the first point's own stays).
        const back = { x: 2 * q.x - to.x, y: 2 * q.y - to.y };
        if (breakLine) {
          next = { ...q, in: back };
          delete next.smooth;
        } else next = makeSmooth(q, to);
      }
      path[g.si].points[g.i] = next;
      stage(g, path);
      return;
    }
    if (g.kind === "convert") {
      if (!g.moved && dist(p, g.at) * scale < 3) return;
      g.moved = true;
      const path = clonePath(g.path);
      path[g.si].points[g.i] = makeSmooth(g.at, e.shiftKey ? constrain45(g.at, p) : p);
      stage(g, path);
      return;
    }
    if (g.kind === "move") {
      let dx = p.x - g.from.x;
      let dy = p.y - g.from.y;
      if (!g.moved && Math.hypot(dx, dy) * scale < 2) return;
      g.moved = true;
      if (e.shiftKey) {
        const c = constrain45({ x: 0, y: 0 }, { x: dx, y: dy });
        dx = c.x;
        dy = c.y;
      }
      const path = g.path.map((s, si) => ({ ...s, points: s.points.map((q, i) => (g.keys.has(key(si, i)) ? moveAnchor(q, dx, dy) : q)) }));
      stage(g, path);
      return;
    }
    if (g.kind === "bend") {
      stage(g, bendSegment(g.path, g.si, g.seg, g.t, p.x - g.from.x, p.y - g.from.y));
      return;
    }
    if (g.kind === "free") {
      const last = g.pts[g.pts.length - 1];
      if (dist(last, p) * scale < 1) return;
      g.pts.push(props.magnetic ? snapToEdge(d, g.partId) : p);
      // The raw stroke shows as it is drawn; it becomes a fitted path on release.
      stage({ partId: g.partId, layerId: null }, [{ closed: false, points: g.pts.map((q) => ({ x: q.x, y: q.y })) }]);
      return;
    }
    if (g.kind === "box") {
      g.to = p;
      setBox({ partId: g.partId, a: g.from, b: p });
    }
  }

  function onUp(e: RPointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    gesture.current = null;
    svgRef.current?.releasePointerCapture?.(e.pointerId);
    if (!g) return;
    if (g.kind === "box") {
      setBox(null);
      if (!shown?.layerId || shown.partId !== g.partId) return;
      const x0 = Math.min(g.from.x, g.to.x);
      const x1 = Math.max(g.from.x, g.to.x);
      const y0 = Math.min(g.from.y, g.to.y);
      const y1 = Math.max(g.from.y, g.to.y);
      const keys = new Set(g.add ? selected : []);
      shown.path.forEach((s, si) => s.points.forEach((q, i) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1 && keys.add(key(si, i))));
      setSelected(keys);
      return;
    }
    const staged = liveRef.current;
    liveRef.current = null;
    setLive(null);
    if (g.kind === "free") {
      const path = fitFreehand(g.pts, Math.max(0.5, props.curveFit) / scale);
      if (path.length && path[0].points.length >= 2) {
        props.begin();
        if (g.op && g.layerId && shown?.layerId === g.layerId) put(g.partId, g.layerId, [...clonePath(shown.path), { ...path[0], ...(g.op !== "add" ? { op: g.op } : {}) }]);
        else put(g.partId, null, path);
        props.end();
      }
      return;
    }
    if (staged) put(staged.partId, staged.layerId, staged.path);
    else if (g.kind === "move" && g.layerId === null) put(g.partId, null, g.path);
    if (g.kind === "convert" && !g.moved) {
      // Alt-click: a smooth point (or one with handles) becomes a sharp corner.
      const path = clonePath(g.path);
      path[g.si].points[g.i] = makeCorner(path[g.si].points[g.i]);
      put(g.partId, g.layerId, path);
    }
    props.end();
  }

  function hover(e: RPointerEvent, d: Pt) {
    setPrecise(e.getModifierState?.("CapsLock") ?? false);
    const hit = onPart(d);
    setPointer(hit ? { partId: hit.partId, p: hit.p, shift: e.shiftKey } : null);
    const asDirect = effective === "direct" || e.metaKey || e.ctrlKey;
    if (!hit && !shown) return setHint(asDirect ? "direct" : "none");
    const pl = shown ? placeOf(shown.partId) : undefined;
    const p = pl ? { x: d.x - pl.x, y: d.y - pl.y } : null;
    if (asDirect) {
      if (shown?.layerId && p && e.altKey && (e.metaKey || e.ctrlKey) && (hitAnchor(shown.path, p) || hitSegment(shown.path, p))) return setHint("whole");
      if (shown?.layerId && p) {
        if (hitHandle(shown.path, p)) return setHint("handle");
        if (hitAnchor(shown.path, p)) return setHint("point");
        if (hitSegment(shown.path, p)) return setHint("segment");
      }
      return setHint("direct");
    }
    if (tool === "freeform") return setHint("free");
    if (tool === "curvature") {
      if (drawing && shown && p) {
        const s = shown.path[drawing.si];
        if (s && s.points.length >= 3 && dist(s.points[0], p) <= r) return setHint("close");
        return setHint("curve-new");
      }
      if (shown?.layerId && p) {
        const a = hitAnchor(shown.path, p);
        if (a) {
          const s = shown.path[a.si];
          return setHint(!s.closed && (a.i === 0 || a.i === s.points.length - 1) ? "continue" : "curve-point");
        }
        if (hitSegment(shown.path, p)) return setHint("curve-add");
      }
      if (hit && hitOtherEnd(hit.partId, hit.p)) return setHint("continue");
      return setHint("curve-new");
    }
    if (drawing && shown && p) {
      const s = shown.path[drawing.si];
      if (s && s.points.length >= 2 && dist(s.points[0], p) <= r) return setHint("close");
      if (s && dist(s.points[s.points.length - 1], p) <= r) return setHint("corner");
      return setHint("new");
    }
    if (shown?.layerId && p) {
      const a = hitAnchor(shown.path, p);
      if (a) {
        const s = shown.path[a.si];
        if (e.altKey) return setHint("convert");
        return setHint(!s.closed && (a.i === 0 || a.i === s.points.length - 1) ? "continue" : "remove");
      }
      if (hitSegment(shown.path, p)) return setHint("add");
    }
    if (hit && hitOtherEnd(hit.partId, hit.p)) return setHint("continue");
    setHint("new");
  }

  /* ---------- keys ---------- */
  const toolNow = useRef(tool);
  toolNow.current = tool;
  const state = useRef({ drawing, draft, selected, shown });
  state.current = { drawing, draft, selected, shown };
  useEffect(() => {
    function finish() {
      const { drawing, shown } = state.current;
      // A sub-path of one point (started, then left) is dropped.
      if (drawing?.layerId && shown?.layerId === drawing.layerId && (shown.path[drawing.si]?.points.length ?? 0) < 2 && shown.path.length > 1) {
        props.begin();
        put(shown.partId, shown.layerId, shown.path.filter((_, i) => i !== drawing.si));
        props.end();
      }
      setDrawing(null);
      setDraft(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Control" || e.key === "Meta") {
        setCtrlHeld(true);
      }
      if (e.code === "Space") {
        space.current = true;
        if (gesture.current) e.preventDefault();
      }
      const t = e.target as HTMLElement;
      if (t.closest?.("input, textarea, select, [contenteditable]")) return;
      const { drawing, draft, selected, shown } = state.current;
      const stop = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      if (e.key === "Enter") {
        if (drawing || draft) {
          stop();
          finish();
        }
        return;
      }
      if (e.key === "Escape") {
        stop();
        if (drawing || draft) finish();
        else if (selected.size) setSelected(new Set());
        else props.exit();
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        if (draft) {
          stop();
          finish();
          return;
        }
        if (drawing && shown?.layerId) {
          // Take back the last point.
          stop();
          const path = clonePath(shown.path);
          const s = path[drawing.si];
          s.points.pop();
          props.begin();
          if (s.points.length === 1 && path.length === 1) {
            props.remove(shown.partId, shown.layerId);
            setDraft({ partId: shown.partId, path });
            setDrawing({ layerId: null, si: 0 });
          } else put(shown.partId, shown.layerId, path.filter((x) => x.points.length));
          props.end();
          return;
        }
        if (selected.size && shown?.layerId) {
          stop();
          props.begin();
          // Photoshop: the Curvature Pen keeps the path joined; elsewhere a point goes with its two segments.
          put(shown.partId, shown.layerId, toolNow.current === "curvature" ? deletePoints(shown.path, selected) : deleteSplit(shown.path, selected));
          props.end();
          setSelected(new Set());
        }
        return;
      }
      if (e.key.startsWith("Arrow") && selected.size && shown?.layerId && !(e.metaKey || e.ctrlKey)) {
        stop();
        const step = (e.shiftKey ? 10 : 1) / scale;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        props.begin();
        put(shown.partId, shown.layerId, shown.path.map((s, si) => ({ ...s, points: s.points.map((q, i) => (selected.has(key(si, i)) ? moveAnchor(q, dx, dy) : q)) })));
        props.end();
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") space.current = false;
      if (e.key === "Control" || e.key === "Meta") {
        setCtrlHeld(false);
      }
    }
    const onBlur = () => {
      space.current = false;
      setCtrlHeld(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [scale]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- drawing the overlay ---------- */
  const at = (partId: string) => {
    const pl = placeOf(partId);
    const ox = pl?.x ?? 0;
    const oy = pl?.y ?? 0;
    return (q: Pt) => ({ x: (ox + q.x) * scale, y: (oy + q.y) * scale });
  };
  let preview: string | null = null;
  if (effective === "curvature" && drawing && shown && pointer && pointer.partId === shown.partId && !gesture.current) {
    // The Curvature Pen always shows how the curve will flow through the next click.
    const s = shown.path[drawing.si];
    if (s?.points.length) {
      const last = s.points[s.points.length - 1];
      const end = pointer.shift ? constrain45(last, pointer.p) : pointer.p;
      const trial = applyAuto([{ closed: false, points: [...s.points, makeAuto(end)] }])[0];
      const from = Math.max(0, trial.points.length - 3);
      preview = pathData([{ closed: false, points: trial.points.slice(from) }], at(shown.partId));
    }
  } else if (effective === "pen" && props.rubberBand && drawing && shown && pointer && pointer.partId === shown.partId && !gesture.current) {
    const s = shown.path[drawing.si];
    const last = s?.points[s.points.length - 1];
    if (last) {
      const end = pointer.shift ? constrain45(last, pointer.p) : pointer.p;
      const toScreen = at(shown.partId);
      const [p0, c1, c2, p3] = cubic(last, { x: end.x, y: end.y }).map(toScreen);
      preview = `M${p0.x} ${p0.y}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p3.x} ${p3.y}`;
    }
  }
  const outline = shown ? pathData(shown.path, at(shown.partId)) : "";
  const handles = shown ? visibleHandles(shown.path) : [];
  const toScreen = shown ? at(shown.partId) : null;
  const closable = !!(drawing && shown && hint === "close");

  return (
    <svg
      ref={svgRef}
      className="pen-ovl"
      data-cursor={hint}
      data-precise={precise ? "1" : undefined}
      data-tool={effective}
      width={props.width}
      height={props.height}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={() => !gesture.current && setPointer(null)}
      onDoubleClick={onDouble}
      role="application"
      aria-label={tool === "pen" ? "Pen tool: click to add points, drag to curve" : "Edit points: drag points and handles"}
    >
      {outline ? <path className="pen-outline" d={outline} /> : null}
      {preview ? <path className="pen-preview" d={preview} /> : null}
      {shown && toScreen
        ? handles.map((h) => {
            const q = toScreen(shown.path[h.si].points[h.i]);
            const c = toScreen(shown.path[h.si].points[h.i][h.which]!);
            return (
              <g key={`${h.si}:${h.i}:${h.which}`}>
                <line className="pen-arm" x1={q.x} y1={q.y} x2={c.x} y2={c.y} />
                <circle className="pen-knob" cx={c.x} cy={c.y} r={3.5} />
              </g>
            );
          })
        : null}
      {shown && toScreen
        ? shown.path.flatMap((s, si) =>
            s.points.map((q, i) => {
              const c = toScreen(q);
              const on = selected.has(key(si, i)) || (effective === "pen" && drawing?.si === si && i === s.points.length - 1);
              const first = closable && si === drawing!.si && i === 0;
              return <rect key={`${si}:${i}`} className={`pen-anchor${on ? " on" : ""}${first ? " closing" : ""}`} x={c.x - 4} y={c.y - 4} width={8} height={8} />;
            }),
          )
        : null}
      {box
        ? (() => {
            const f = at(box.partId);
            const a = f(box.a);
            const b = f(box.b);
            return <rect className="pen-box" x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(a.x - b.x)} height={Math.abs(a.y - b.y)} />;
          })()
        : null}
    </svg>
  );
}

/** SVG path data for a path, through an optional point mapping. */
function pathData(path: PenPath, f: (q: Pt) => Pt = (q) => q): string {
  const parts: string[] = [];
  for (const s of path) {
    if (!s.points.length) continue;
    const p0 = f(s.points[0]);
    parts.push(`M${p0.x} ${p0.y}`);
    for (const [i, j] of segments(s)) {
      const [, c1, c2, p3] = cubic(s.points[i], s.points[j]).map(f);
      parts.push(`C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p3.x} ${p3.y}`);
    }
    if (s.closed) parts.push("Z");
  }
  return parts.join("");
}

let probeCtx: CanvasRenderingContext2D | null | undefined;
function probe(): CanvasRenderingContext2D | null {
  if (probeCtx === undefined) probeCtx = document.createElement("canvas").getContext("2d");
  return probeCtx;
}

export type { PenPoint };
