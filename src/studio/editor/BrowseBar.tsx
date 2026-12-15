import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";

/**
 * The search box and category chips at the top of a library panel (templates, elements, backgrounds, patterns).
 * It stays at the top while the list scrolls; the chips sit on one line that scrolls left and right.
 */
export function BrowseBar({
  query,
  onQuery,
  placeholder,
  searchLabel,
  groups,
  group,
  onGroup,
  groupLabel,
}: {
  query: string;
  onQuery: (q: string) => void;
  placeholder: string;
  searchLabel: string;
  groups: readonly string[];
  group: string | null;
  onGroup: (g: string | null) => void;
  groupLabel: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const measure = () => {
    const el = row.current;
    if (!el) return;
    setEdge({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  };
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    measure();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    // A mouse wheel scrolls the chips sideways, so they can be browsed without a trackpad.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro?.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, [groups.length]);
  // The chosen chip is always in view.
  useEffect(() => {
    row.current?.querySelector<HTMLElement>(".pb-chip.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [group]);
  const step = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * Math.max(120, (row.current.clientWidth ?? 0) * 0.7), behavior: "smooth" });

  return (
    <div className="pb-bar">
      <label className="pb-search">
        <Search aria-hidden="true" />
        <input type="search" value={query} placeholder={placeholder} aria-label={searchLabel} onChange={(e) => onQuery(e.target.value)} />
        {query ? (
          <button type="button" className="pb-clear" aria-label="Clear search" onClick={() => onQuery("")}>
            <X aria-hidden="true" />
          </button>
        ) : null}
      </label>
      {groups.length ? (
        <div className={`pb-chips-wrap${edge.left ? " more-left" : ""}${edge.right ? " more-right" : ""}`}>
          {edge.left ? (
            <button type="button" className="pb-chips-step left" aria-label="Show earlier categories" tabIndex={-1} onClick={() => step(-1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
          ) : null}
          <div className="pb-chips" role="radiogroup" aria-label={groupLabel} ref={row} onScroll={measure}>
            {[null, ...groups].map((g) => (
              <button key={g ?? "all"} type="button" role="radio" aria-checked={group === g} className={group === g ? "pb-chip on" : "pb-chip"} onClick={() => onGroup(g)}>
                {g ?? "All"}
              </button>
            ))}
          </div>
          {edge.right ? (
            <button type="button" className="pb-chips-step right" aria-label="Show more categories" tabIndex={-1} onClick={() => step(1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Whether a library item matches the search words (name or category). */
export function matches(query: string, ...fields: (string | undefined)[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}
