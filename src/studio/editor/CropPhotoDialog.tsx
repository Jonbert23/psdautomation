import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Check, RotateCcw, AlertTriangle, X, Undo2, Eraser } from "lucide-react";
import { Dialog } from "../../components/kit";
import { CROP_HANDLES, dragCrop, isSmallCrop, nudgeCrop, nudgeStep, suggestedTorsoCrop, type CropHandle, type CropRect } from "@shared/crop";
import { BRUSH_DEFAULT, BRUSH_MAX, BRUSH_MIN, type MaskStroke } from "@shared/photoMask";

const HANDLE_NAMES: Record<Exclude<CropHandle, "move">, string> = {
  nw: "top left corner",
  n: "top edge",
  ne: "top right corner",
  e: "right edge",
  se: "bottom right corner",
  s: "bottom edge",
  sw: "bottom left corner",
  w: "left edge",
};

export type CropStep = "crop" | "erase";

/**
 * Crops a garment photo to the one printed panel that is redrawn, in two steps:
 *  1. Crop: one box (moved and resized with the pointer or the keyboard) and a crop guide;
 *  2. Remove text & logos: the user paints over names, numbers and logos (shown as a translucent orange wash); those
 *     areas are erased and filled in on the server before the redraw.
 * "Done" keeps the box and the strokes; Escape or × keeps them as they were.
 */
export function CropPhotoDialog({
  src,
  name,
  crop,
  strokes: initialStrokes,
  step: initialStep = "crop",
  brush: withBrush = true,
  onDone,
  onClose,
}: {
  /** The original picture (full size), as a data URL. */
  src: string;
  name: string;
  /** The box already set (in the picture's pixels), if any. */
  crop: CropRect | null;
  /** The text-and-logo strokes already painted (in the picture's pixels). */
  strokes: MaskStroke[];
  /** Which step the dialog opens on. */
  step?: CropStep;
  /** Show the second step (paint over text and logos). Off when the AI removes them itself. */
  brush?: boolean;
  onDone: (crop: CropRect, strokes: MaskStroke[]) => void;
  onClose: () => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [rect, setRect] = useState<CropRect | null>(crop);
  const [step, setStep] = useState<CropStep>(initialStep);
  const [guide, setGuide] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [strokes, setStrokes] = useState<MaskStroke[]>(initialStrokes);
  const [painting, setPainting] = useState<MaskStroke | null>(null);
  const [brush, setBrush] = useState(BRUSH_DEFAULT);
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: CropHandle; start: CropRect; px: number; py: number; k: number; id: number } | null>(null);
  const paint = useRef<{ id: number; stroke: MaskStroke } | null>(null);

  useEffect(() => {
    let live = true;
    const img = new Image();
    img.src = src;
    img
      .decode()
      .then(() => {
        if (!live) return;
        const s = { w: img.naturalWidth, h: img.naturalHeight };
        setSize(s);
        // A wide front-and-back photo starts on the left garment's panel.
        setRect((r) => r ?? suggestedTorsoCrop(0, s.w, s.h));
      })
      .catch(() => live && onClose());
    return () => {
      live = false;
    };
    // The picture is read once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // The box shows once the picture is read: start the keyboard there (or on the step's first control).
  useEffect(() => {
    if (!size) return;
    if (step === "crop") frame.current?.querySelector<HTMLElement>(".crop-box")?.focus({ preventScroll: true });
    else document.querySelector<HTMLElement>(".crop-brush input")?.focus({ preventScroll: true });
    // Only when the picture first shows and when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, step]);

  // Ctrl/⌘ Z takes the last stroke back while painting.
  useEffect(() => {
    if (step !== "erase") return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setStrokes((s) => s.slice(0, -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  /** Photo pixels per screen pixel, and the pointer's position in photo pixels. */
  function toPhoto(e: PointerEvent<HTMLDivElement>): { k: number; at: [number, number] } {
    const box = frame.current!.getBoundingClientRect();
    const k = size!.w / box.width;
    return { k, at: [(e.clientX - box.left) * k, (e.clientY - box.top) * k] };
  }
  const brushPx = rect ? Math.max(4, Math.round(brush * Math.max(rect.w, rect.h))) : 20;

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!size || !rect || e.button !== 0) return;
    if (step === "erase") {
      e.preventDefault();
      const { at } = toPhoto(e);
      const stroke: MaskStroke = { points: [at], size: brushPx };
      paint.current = { id: e.pointerId, stroke };
      setPainting(stroke);
      frame.current!.setPointerCapture(e.pointerId);
      return;
    }
    const el = (e.target as Element).closest<HTMLElement>("[data-handle]");
    if (!el) return;
    e.preventDefault();
    const box = frame.current!.getBoundingClientRect();
    drag.current = { handle: el.dataset.handle as CropHandle, start: rect, px: e.clientX, py: e.clientY, k: size.w / box.width, id: e.pointerId };
    frame.current!.setPointerCapture(e.pointerId);
    frame.current!.querySelector<HTMLElement>(".crop-box")?.focus({ preventScroll: true });
    setDragging(true);
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!size) return;
    if (step === "erase") {
      const { at, k } = toPhoto(e);
      setCursor(at);
      const p = paint.current;
      if (!p || e.pointerId !== p.id) return;
      const last = p.stroke.points[p.stroke.points.length - 1];
      // A point every couple of screen pixels is plenty for a round brush.
      if (Math.hypot(at[0] - last[0], at[1] - last[1]) < 2 * k) return;
      p.stroke = { ...p.stroke, points: [...p.stroke.points, at] };
      setPainting(p.stroke);
      return;
    }
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    setRect(dragCrop(d.start, d.handle, (e.clientX - d.px) * d.k, (e.clientY - d.py) * d.k, size.w, size.h));
  }
  function endDrag(e: PointerEvent<HTMLDivElement>) {
    if (paint.current && e.pointerId === paint.current.id) {
      const done = paint.current.stroke;
      paint.current = null;
      setPainting(null);
      setStrokes((s) => [...s, done]);
    }
    if (drag.current && e.pointerId === drag.current.id) {
      drag.current = null;
      setDragging(false);
    }
    if (frame.current?.hasPointerCapture(e.pointerId)) frame.current.releasePointerCapture(e.pointerId);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!size || !rect || step !== "crop") return;
    const next = nudgeCrop(rect, e.key, e.shiftKey, nudgeStep(size.w, size.h), size.w, size.h);
    if (!next) return;
    e.preventDefault();
    setRect(next);
  }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const reset = () => size && setRect(suggestedTorsoCrop(0, size.w, size.h));
  const shown = painting ? [...strokes, painting] : strokes;
  const erase = withBrush && step === "erase";

  return (
    <Dialog
      title={erase ? "Remove text & logos" : "Crop the design"}
      size="wide"
      initialFocus={erase ? ".crop-brush input" : ".crop-box"}
      onClose={onClose}
      footer={
        <>
          <span className="crop-foot-note">
            {erase ? "Painted areas are erased and filled in before the design is redrawn." : "Only the area inside the box is used. It goes on the parts you choose."}
          </span>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          {erase || !withBrush ? (
            <button type="button" className="btn primary" disabled={!size || !rect} onClick={() => rect && onDone(rect, withBrush ? strokes : [])}>
              Done
            </button>
          ) : (
            <button type="button" className="btn primary" disabled={!size || !rect} onClick={() => setStep("erase")}>
              Next: text & logos
            </button>
          )}
        </>
      }
    >
      <div className={guide ? "crop" : "crop no-guide"}>
        <div className="crop-main">
          {withBrush ? <div className="segmented crop-steps" role="tablist" aria-label="Steps">
            {(
              [
                ["crop", 1, "Crop"],
                ["erase", 2, "Remove text & logos"],
              ] as const
            ).map(([s, n, label]) => (
              <button key={s} type="button" role="tab" aria-selected={step === s} disabled={!size} onClick={() => setStep(s)}>
                <span className="crop-step-n" aria-hidden="true">
                  {n}
                </span>
                {label}
                {s === "erase" && strokes.length ? <span className="crop-step-count" aria-label={`${strokes.length} painted`}>{strokes.length}</span> : null}
              </button>
            ))}
          </div> : null}
          <div className="crop-stage">
            {size ? (
              <div
                ref={frame}
                className={["crop-frame", dragging ? "dragging" : "", erase ? "painting" : ""].filter(Boolean).join(" ")}
                style={{ aspectRatio: `${size.w} / ${size.h}`, width: `min(100%, calc(var(--crop-max-h) * ${(size.w / size.h).toFixed(4)}))` }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onPointerLeave={() => setCursor(null)}
              >
                <img src={src} alt={`Original photo: ${name}`} draggable={false} />
                {rect ? (
                  <div
                    className="crop-box"
                    data-handle={erase ? undefined : "move"}
                    tabIndex={erase ? -1 : 0}
                    role="group"
                    aria-roledescription="crop box"
                    aria-label={erase ? `Design crop area, ${rect.w} by ${rect.h} pixels.` : `Design crop area, ${rect.w} by ${rect.h} pixels. Arrow keys move it, Shift and arrow keys resize it.`}
                    style={{ left: pct(rect.x, size.w), top: pct(rect.y, size.h), width: pct(rect.w, size.w), height: pct(rect.h, size.h) }}
                    onKeyDown={onKey}
                  >
                    {erase ? null : <span className="crop-grid" aria-hidden="true" />}
                    {erase ? null : CROP_HANDLES.map((h) => <span key={h} className={`crop-h ${h}`} data-handle={h} aria-label={`Resize from the ${HANDLE_NAMES[h]}`} role="presentation" />)}
                  </div>
                ) : null}
                {shown.length || (erase && cursor) ? (
                  <svg className="crop-paint" viewBox={`0 0 ${size.w} ${size.h}`} preserveAspectRatio="none" aria-hidden="true">
                    <g className="crop-strokes">
                      {shown.map((s, i) =>
                        s.points.length === 1 ? (
                          <circle key={i} cx={s.points[0][0]} cy={s.points[0][1]} r={s.size / 2} />
                        ) : (
                          <polyline key={i} points={s.points.map((p) => p.join(",")).join(" ")} strokeWidth={s.size} />
                        ),
                      )}
                    </g>
                    {erase && cursor && !painting ? <circle className="crop-cursor" cx={cursor[0]} cy={cursor[1]} r={brushPx / 2} /> : null}
                  </svg>
                ) : null}
              </div>
            ) : (
              <p className="crop-loading">Opening the photo…</p>
            )}
          </div>
          {erase ? (
            <div className="crop-tools">
              <label className="crop-brush">
                <span>Brush</span>
                <input
                  type="range"
                  min={BRUSH_MIN}
                  max={BRUSH_MAX}
                  step={0.005}
                  value={brush}
                  aria-valuetext={`${brushPx} pixels`}
                  onChange={(e) => setBrush(Number(e.target.value))}
                />
                <span className="crop-brush-dot" aria-hidden="true">
                  <i style={{ width: `${6 + ((brush - BRUSH_MIN) / (BRUSH_MAX - BRUSH_MIN)) * 14}px`, height: `${6 + ((brush - BRUSH_MIN) / (BRUSH_MAX - BRUSH_MIN)) * 14}px` }} />
                </span>
              </label>
              <span className="crop-size" aria-live="polite">
                {strokes.length ? `${strokes.length} stroke${strokes.length === 1 ? "" : "s"}` : "Nothing painted"}
              </span>
              <button type="button" className="btn ghost sm" disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))} title="Undo stroke (Ctrl+Z)">
                <Undo2 aria-hidden="true" /> Undo stroke
              </button>
              <button type="button" className="btn ghost sm" disabled={!strokes.length} onClick={() => setStrokes([])}>
                <Eraser aria-hidden="true" /> Clear
              </button>
              <button type="button" className="btn ghost sm" aria-pressed={guide} aria-controls="crop-guide" onClick={() => setGuide((v) => !v)}>
                {guide ? "Hide tips" : "Tips"}
              </button>
            </div>
          ) : (
            <div className="crop-tools">
              <span className="crop-size" aria-live="polite">
                {rect ? (
                  <>
                    <b>{rect.w}</b> × <b>{rect.h}</b> px
                  </>
                ) : (
                  "No box"
                )}
                {size ? <span className="crop-of"> of {size.w} × {size.h}</span> : null}
                {rect && isSmallCrop(rect) ? (
                  <span className="crop-small">
                    <AlertTriangle aria-hidden="true" /> Small crop: the design will be rough. Use a bigger photo.
                  </span>
                ) : null}
              </span>
              <button type="button" className="btn ghost sm" disabled={!size} onClick={reset}>
                <RotateCcw aria-hidden="true" /> Reset
              </button>
              <button type="button" className="btn ghost sm" aria-pressed={guide} aria-controls="crop-guide" onClick={() => setGuide((v) => !v)}>
                {guide ? "Hide crop guide" : "Crop guide"}
              </button>
            </div>
          )}
        </div>
        {guide && erase ? (
          <aside className="crop-guide" id="crop-guide" aria-label="Tips for removing text and logos">
            <p className="crop-guide-lead">Paint over names, numbers and logos. They're removed and the pattern is filled in.</p>
            <figure className="crop-ex ok">
              <EraseSketch good />
              <figcaption>
                <span className="crop-mark" aria-hidden="true">
                  <Check />
                </span>
                <span>
                  <strong>Cover each one fully</strong>
                  <span>Paint a little past the edges of every letter and logo.</span>
                </span>
              </figcaption>
            </figure>
            <figure className="crop-ex bad">
              <EraseSketch />
              <figcaption>
                <span className="crop-mark" aria-hidden="true">
                  <X />
                </span>
                <span>
                  <strong>Not the pattern</strong>
                  <span>Leave the stripes and shapes unpainted. Nothing to remove? Press Done.</span>
                </span>
              </figcaption>
            </figure>
          </aside>
        ) : guide ? (
          <aside className="crop-guide" id="crop-guide" aria-label="Crop guide">
            <p className="crop-guide-lead">Frame one printed panel, collar to hem.</p>
            <figure className="crop-ex ok">
              <TeeSketch frame="torso" />
              <figcaption>
                <span className="crop-mark" aria-hidden="true">
                  <Check />
                </span>
                <span>
                  <strong>One panel only</strong>
                  <span>The front or the back, from the collar to the hem.</span>
                </span>
              </figcaption>
            </figure>
            <figure className="crop-ex bad">
              <TeeSketch frame="wide" />
              <figcaption>
                <span className="crop-mark" aria-hidden="true">
                  <X />
                </span>
                <span>
                  <strong>Sleeves or background</strong>
                  <span>Keep the sleeves and the space around the shirt outside the box.</span>
                </span>
              </figcaption>
            </figure>
          </aside>
        ) : null}
      </div>
    </Dialog>
  );
}

/** A plain tee with a dashed crop box: tight on the torso, or wide around everything. */
function TeeSketch({ frame }: { frame: "torso" | "wide" }) {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true" className="crop-tee">
      <path d="M58 14 Q80 26 102 14 L130 26 L148 52 L128 62 L120 50 L120 110 L40 110 L40 50 L32 62 L12 52 L30 26 Z" className="tee-body" />
      <path d="M58 14 Q80 26 102 14" className="tee-line" />
      <path d="M40 66 L120 44 L120 56 L40 78 Z" className="tee-band" />
      <path d="M40 50 L40 110 M120 50 L120 110" className="tee-line" />
      {frame === "torso" ? (
        <rect x="43" y="17" width="74" height="91" rx="2" className="crop-dash" />
      ) : (
        <rect x="8" y="8" width="144" height="104" rx="2" className="crop-dash" />
      )}
    </svg>
  );
}

/** A panel with a band, a sponsor word and a number: painted over just the lettering (good) or the band too (bad). */
function EraseSketch({ good = false }: { good?: boolean }) {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true" className="crop-tee">
      <rect x="30" y="8" width="100" height="104" rx="2" className="tee-body" />
      <path d="M30 70 L130 40 L130 54 L30 84 Z" className="tee-band" />
      <rect x="48" y="22" width="64" height="9" rx="1.5" className="erase-text" />
      <path d="M68 92 h10 v4 h-6 v3 h6 v4 h-10 z M82 92 h10 v15 h-4 v-11 h-6 z" className="erase-text" />
      <g className="erase-wash">
        {good ? (
          <>
            <rect x="43" y="17" width="74" height="19" rx="9.5" />
            <rect x="63" y="87" width="34" height="25" rx="10" />
          </>
        ) : (
          <path d="M34 66 L126 38 L126 58 L34 86 Z" />
        )}
      </g>
    </svg>
  );
}
