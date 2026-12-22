import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, Search, X } from "lucide-react";
import { DESIGN_FONTS, findDesignFont, fontWeight, fontWeights, type DesignFont, type DesignFontId } from "@shared/design";
import { FONT_CATEGORIES, type FontCategory } from "@shared/fontCatalog";
import { loadFontPreview } from "../fonts";

const WEIGHT_NAMES: Record<number, string> = { 100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semi bold", 700: "Bold", 800: "Extra bold", 900: "Black" };
const weightName = (w: number) => WEIGHT_NAMES[w] ?? String(w);

/** The weight a row previews in: bold when the font has it, so display faces read like they will on a jersey. */
const previewWeight = (f: DesignFont) => (f.weights.includes(700) ? 700 : f.weights.includes(400) ? 400 : f.weights[0]);

const COUNTS = (() => {
  const counts = new Map<FontCategory, number>();
  for (const f of DESIGN_FONTS) counts.set(f.category, (counts.get(f.category) ?? 0) + 1);
  return counts;
})();

/**
 * One observer for every row: a row only switches to its own font (and so only downloads it) once it is
 * near the visible part of the panel. Opening the panel loads the dozen fonts on screen, not all 430.
 */
let rowObserver: IntersectionObserver | null = null;
const rowCallbacks = new WeakMap<Element, () => void>();
function observeRow(el: Element, onNear: () => void): () => void {
  if (typeof IntersectionObserver === "undefined") {
    onNear();
    return () => undefined;
  }
  rowObserver ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        rowCallbacks.get(e.target)?.();
        rowCallbacks.delete(e.target);
        rowObserver?.unobserve(e.target);
      }
    },
    { rootMargin: "240px 0px" },
  );
  rowCallbacks.set(el, onNear);
  rowObserver.observe(el);
  return () => {
    rowCallbacks.delete(el);
    rowObserver?.unobserve(el);
  };
}

const FontRow = memo(function FontRow({ font, on, tabbable, onPick }: { font: DesignFont; on: boolean; tabbable: boolean; onPick: (id: DesignFontId) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    return observeRow(ref.current, () => {
      setNear(true);
      void loadFontPreview(font.family, previewWeight(font));
    });
  }, [near, font]);
  return (
    <li>
      <button
        ref={ref}
        type="button"
        role="option"
        aria-selected={on}
        className={on ? "font-row on" : "font-row"}
        tabIndex={on || tabbable ? 0 : -1}
        data-font={font.id}
        onClick={() => onPick(font.id)}
      >
        <span className="font-row-name" style={near ? { fontFamily: `"${font.family}", var(--font)`, fontWeight: previewWeight(font) } : undefined}>
          {font.label}
        </span>
        {on ? <Check className="font-row-check" aria-hidden="true" /> : null}
      </button>
    </li>
  );
});

export function FontPicker({ font, weight, onFont, onWeight }: { font: DesignFontId; weight: number; onFont: (id: DesignFontId, weight: number) => void; onWeight: (w: number) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<FontCategory | "all">("all");
  const listRef = useRef<HTMLUListElement>(null);
  const current = findDesignFont(font);
  const weights = fontWeights(font);
  const shownWeight = fontWeight(font, weight);

  const fonts = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = DESIGN_FONTS.filter((f) => (cat === "all" || f.category === cat) && (!needle || f.label.toLowerCase().includes(needle) || f.family.toLowerCase().includes(needle)));
    // Core fonts first (they are the ones the templates use), then A to Z.
    return list.slice().sort((a, b) => Number(!!b.core) - Number(!!a.core) || a.label.localeCompare(b.label));
  }, [q, cat]);

  // Open with the current font in view.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-font="${CSS.escape(font)}"]`)?.scrollIntoView({ block: "nearest" });
    // Only on open: picking a font must not jump the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (id: DesignFontId) => onFont(id, fontWeight(id, weight));

  // Listbox keys: arrows move between fonts, Home/End jump, Enter/Space pick (native button behaviour).
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    // The editor's own shortcuts (arrows nudge, Enter edits text, Delete removes) must not fire while picking a font.
    if (e.key !== "Tab" && e.key !== "Escape") e.stopPropagation();
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>(".font-row") ?? []);
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (e.key === "ArrowDown") next = Math.min(rows.length - 1, at + 1);
    else if (e.key === "ArrowUp") next = Math.max(0, at - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = rows.length - 1;
    else if (e.key === "PageDown") next = Math.min(rows.length - 1, at + 8);
    else if (e.key === "PageUp") next = Math.max(0, at - 8);
    if (next < 0 || !rows[next]) return;
    e.preventDefault();
    rows[next].focus();
    rows[next].scrollIntoView({ block: "nearest" });
  };
  // Keep one row tabbable even when the current font is filtered out.
  const firstTabbable = !fonts.some((f) => f.id === font);

  return (
    <div className="font-picker">
      <section className="font-current" aria-label="Current font">
        <div className="font-current-name" style={{ fontFamily: `"${current?.family ?? "Inter"}", var(--font)`, fontWeight: shownWeight }}>
          {current?.label ?? "Inter"}
        </div>
        {weights.length > 1 ? (
          <div className="chip-row" role="group" aria-label="Weight">
            {weights.map((w) => (
              <button key={w} type="button" aria-pressed={shownWeight === w} className={shownWeight === w ? "chip on" : "chip"} style={{ fontWeight: w }} onClick={() => onWeight(w)}>
                {weightName(w)}
              </button>
            ))}
          </div>
        ) : (
          <p className="cv-hint">One weight: {weightName(weights[0])}</p>
        )}
      </section>

      <div className="font-tools">
        <label className="cv-search">
          <Search aria-hidden="true" />
          <input className="input" type="search" placeholder={`Search ${DESIGN_FONTS.length} fonts`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search fonts" />
        </label>
        <div className="font-cats" role="group" aria-label="Font style">
          <button type="button" className={cat === "all" ? "chip on" : "chip"} aria-pressed={cat === "all"} onClick={() => setCat("all")}>
            All
          </button>
          {FONT_CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={cat === c.id ? "chip on" : "chip"} aria-pressed={cat === c.id} onClick={(e) => {
                setCat(c.id);
                e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }}>
              {c.label} <span className="font-cat-n">{COUNTS.get(c.id) ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {fonts.length ? (
        <ul ref={listRef} className="font-list" role="listbox" aria-label={`Fonts, ${fonts.length} shown`} onKeyDown={onListKey}>
          {fonts.map((f, i) => (
            <FontRow key={f.id} font={f} on={f.id === font} tabbable={firstTabbable && i === 0} onPick={pick} />
          ))}
        </ul>
      ) : (
        <div className="font-empty">
          <p className="cv-hint">No fonts match “{q.trim()}”{cat === "all" ? "" : ` in ${FONT_CATEGORIES.find((c) => c.id === cat)?.label}`}.</p>
          <button
            type="button"
            className="chip"
            onClick={() => {
              setQ("");
              setCat("all");
            }}
          >
            <X aria-hidden="true" className="font-empty-x" /> Clear search
          </button>
        </div>
      )}
    </div>
  );
}
