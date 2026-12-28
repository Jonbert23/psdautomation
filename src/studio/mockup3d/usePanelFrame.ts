import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

/**
 * Lets a floating panel be moved (drag its header) and resized (drag an edge or corner) anywhere in the app window,
 * over the side panels too. A set frame is in viewport pixels (the panel becomes position: fixed); `null` means
 * "use the CSS default place and size". The last frame is remembered between visits.
 */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const KEY = "studio.mockup3d.frame.v2"; // viewport pixels (v1 was relative to the canvas area)
const MIN_W = 240;
const MIN_H = 300;
const MARGIN = 8;

function load(): Frame | null {
  try {
    const f = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return f && [f.x, f.y, f.w, f.h].every((n) => typeof n === "number" && Number.isFinite(n)) ? f : null;
  } catch {
    return null;
  }
}

/** Keeps a frame at least MIN size and fully inside a W × H area. */
export function clampFrame(f: Frame, W: number, H: number): Frame {
  const w = Math.min(Math.max(f.w, MIN_W), Math.max(MIN_W, W - 2 * MARGIN));
  const h = Math.min(Math.max(f.h, MIN_H), Math.max(MIN_H, H - 2 * MARGIN));
  const x = Math.min(Math.max(f.x, MARGIN), Math.max(MARGIN, W - w - MARGIN));
  const y = Math.min(Math.max(f.y, MARGIN), Math.max(MARGIN, H - h - MARGIN));
  return { x, y, w, h };
}

/** The frame after dragging `edge` by (dx, dy) from `start`; the opposite edge stays put. */
export function resizeFrame(start: Frame, edge: Edge, dx: number, dy: number): Frame {
  let { x, y, w, h } = start;
  if (edge.includes("e")) w = Math.max(MIN_W, start.w + dx);
  if (edge.includes("s")) h = Math.max(MIN_H, start.h + dy);
  if (edge.includes("w")) {
    w = Math.max(MIN_W, start.w - dx);
    x = start.x + start.w - w;
  }
  if (edge.includes("n")) {
    h = Math.max(MIN_H, start.h - dy);
    y = start.y + start.h - h;
  }
  return { x, y, w, h };
}

export function usePanelFrame() {
  const panelRef = useRef<HTMLElement>(null);
  const [frame, setFrame] = useState<Frame | null>(load);
  const [dragging, setDragging] = useState(false);

  const area = () => ({ W: document.documentElement.clientWidth, H: document.documentElement.clientHeight });
  /** The panel's current box in viewport coordinates (works before any frame is set). */
  const current = (): Frame | null => {
    const r = panelRef.current?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  };

  useEffect(() => {
    if (frame) localStorage.setItem(KEY, JSON.stringify(frame));
    else localStorage.removeItem(KEY);
  }, [frame]);

  // Keep the panel inside the app window when the window changes size (and on open, for a remembered frame).
  useEffect(() => {
    const fit = () =>
      setFrame((f) => {
        if (!f) return f;
        const a = area();
        const c = clampFrame(f, a.W, a.H);
        return c.x === f.x && c.y === f.y && c.w === f.w && c.h === f.h ? f : c;
      });
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const startDrag = useCallback((e: ReactPointerEvent, apply: (start: Frame, dx: number, dy: number) => Frame) => {
    if (e.button !== 0) return;
    const start = current();
    const a = area();
    if (!start) return;
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    setDragging(true);
    const move = (ev: PointerEvent) => setFrame(clampFrame(apply(start, ev.clientX - x0, ev.clientY - y0), a.W, a.H));
    const end = () => {
      setDragging(false);
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  }, []);

  /** Pointer-down on the header: move the panel (ignored on its buttons). */
  const onMoveStart = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    startDrag(e, (s, dx, dy) => ({ ...s, x: s.x + dx, y: s.y + dy }));
  };
  const onResizeStart = (edge: Edge) => (e: ReactPointerEvent) => startDrag(e, (s, dx, dy) => resizeFrame(s, edge, dx, dy));

  /** Keyboard on the bottom-left grip: arrows drag that corner (resize), Shift + arrows move the panel. */
  const onGripKey = (e: ReactKeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const start = current();
    const a = area();
    if (!d || !start) return;
    e.preventDefault();
    const step = 16;
    const next = e.shiftKey
      ? { ...start, x: start.x + d[0] * step, y: start.y + d[1] * step }
      : resizeFrame(start, "sw", d[0] * step, d[1] * step);
    setFrame(clampFrame(next, a.W, a.H));
  };

  const reset = () => setFrame(null);
  const style = frame
    ? { position: "fixed" as const, left: frame.x, top: frame.y, width: frame.w, height: frame.h, right: "auto", bottom: "auto", zIndex: 60 }
    : undefined;

  return { panelRef, frame, setFrame, style, dragging, onMoveStart, onResizeStart, onGripKey, reset };
}
