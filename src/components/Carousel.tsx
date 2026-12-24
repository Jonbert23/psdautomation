import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** One row that scrolls sideways, with round arrow buttons on its edges (Canva's Recents and template rows). */
export function Carousel({ children, width = 220, label, arrowTop }: { children: ReactNode; width?: number | string; label: string; arrowTop?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, children]);

  function page(dir: 1 | -1) {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? "auto" : "smooth" });
  }

  const style = { "--cw": typeof width === "number" ? `${width}px` : width, "--arrow-top": arrowTop } as CSSProperties;
  return (
    <div className="carousel" style={style}>
      <div ref={track} className="carousel-track" role="list" aria-label={label} onScroll={measure}>
        {children}
      </div>
      <button type="button" className="carousel-arrow prev" aria-label="Scroll back" hidden={edge.start} onClick={() => page(-1)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <button type="button" className="carousel-arrow next" aria-label="Scroll on" hidden={edge.end} onClick={() => page(1)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}
