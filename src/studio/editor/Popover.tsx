import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** A button that opens a small floating panel below it; closes on outside click or Escape. */
export function Popover({
  label,
  title,
  children,
  className = "cv-tool",
  align = "left",
  up = false,
}: {
  label: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
  align?: "left" | "right";
  /** Open upward (for controls along the bottom edge). */
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  // A bar that scrolls sideways (the top bar when it is long) would cut the panel off below it, so the panel is placed
  // against the window instead, at the same spot under (or over) its button.
  const [place, setPlace] = useState<CSSProperties | undefined>(undefined);
  useLayoutEffect(() => {
    if (!open) {
      setPlace(undefined);
      return;
    }
    // Only needed inside a scrolling bar; a moved (transformed) container would also shift a window-placed panel, so
    // there the panel keeps its normal place.
    let clipped = false;
    for (let e = ref.current?.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.transform !== "none" || cs.translate !== "none" || cs.scale !== "none" || cs.rotate !== "none" || cs.filter !== "none" || cs.backdropFilter !== "none") break;
      if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY)) {
        clipped = true;
        break;
      }
    }
    if (!clipped) return;
    const measure = () => {
      const btn = ref.current?.querySelector(":scope > button");
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const vertical: CSSProperties = up ? { top: "auto", bottom: window.innerHeight - r.top + 8 } : { top: r.bottom + 8, bottom: "auto" };
      const horizontal: CSSProperties = align === "right" ? { left: "auto", right: Math.max(8, window.innerWidth - r.right) } : { left: Math.max(8, r.left), right: "auto" };
      setPlace({ position: "fixed", ...vertical, ...horizontal });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, align, up]);
  return (
    <div className="cv-pop-wrap" ref={ref}>
      <button type="button" className={open ? `${className} on` : className} title={title} aria-label={title} data-label={title} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      {open ? (
        <div
          className={`cv-pop ${align}${up ? " up" : ""}`}
          style={place}
          role="dialog"
          aria-label={title}
          // A menu closes once one of its items is chosen (after the item has handled the click).
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('[role="menuitem"], [role="menuitemradio"]')) setOpen(false);
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Slider with a number box, as in Canva's transparency and spacing popovers. */
export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  suffix = "",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  onCommit: () => void;
  suffix?: string;
}) {
  return (
    <label className="cv-slider">
      <span className="cv-slider-head">
        <span>{label}</span>
        <input
          className="cv-slider-num"
          type="number"
          value={Math.round(value * 10) / 10}
          min={min}
          max={max}
          step={step}
          aria-label={label}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
          }}
          onBlur={onCommit}
        />
        {suffix ? <em>{suffix}</em> : null}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={`${label} slider`}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
      />
    </label>
  );
}
