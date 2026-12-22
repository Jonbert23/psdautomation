import { BrowseBar } from "./BrowseBar";
import { isMadeFor, type MadeForId } from "@shared/madeFor";
import { MadeForEmpty } from "./MadeFor";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import type { DesignLayer, ShapeLayer, TextLayer, VectorLayer } from "@shared/design";
import { findPatterns, isDeletedAsset, PATTERN_GROUPS, PATTERNS, type PatternCategory, type PatternDef } from "@shared/elements";
import { useLibraryVersion } from "../importedLibrary";
import { ElementThumb } from "./ElementThumb";
import { CloudThumb, fetchAsset } from "./cloudUse";
import { needsDownload } from "../cloudLibrary";
import { LoadMore, usePaged } from "./LoadMore";

/** Patterns added per step as a category or search result scrolls. */
const PATTERN_PAGE = 36;

/** How a pattern looks in its thumbnail: a few repeats, big enough to see what it is. */
export function patternThumb(base: ShapeLayer | TextLayer | VectorLayer, def: PatternDef): DesignLayer {
  // Larger than on the garment (a thumbnail is small), in proportion to each pattern's own size.
  const thumbScale = Math.min(0.45, Math.max(0.14, def.scale * 2.6));
  return {
    ...base,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    rotation: 0,
    shadow: undefined,
    // Text keeps its letters (the pattern shows inside them); a shape becomes a plain square of the pattern.
    ...(base.kind === "shape" ? { shape: "rect" as const, radius: 0 } : {}),
    ...(base.kind !== "vector" ? { strokeWidth: 0 } : {}),
    pattern: def.kind,
    patternTile: def.tile,
    patternId: def.id,
    patternScale: def.kind === "tile" ? thumbScale : def.scale,
    patternAngle: def.angle,
    patternFade: def.fade,
  };
}

interface Props {
  /** Show only patterns made for this category. */
  madeFor?: MadeForId | null;
  onClearMadeFor?: () => void;
  /** The layer each thumbnail is drawn from (its colours), before the pattern is applied. */
  sample: (def: PatternDef) => ShapeLayer | TextLayer | VectorLayer;
  background: string;
  selectedId?: string;
  disabled?: boolean;
  onPick: (def: PatternDef) => void;
  /** Where to say why an online pattern couldn't be downloaded. */
  notify?: (text: string) => void;
  /** Extra props for each tile (drag and drop). */
  tileProps?: (def: PatternDef) => Record<string, unknown>;
  /** Shown first in every list (e.g. "None"). */
  lead?: ReactNode;
  /** Short overview with "See all" (the Elements panel) instead of the full browser. */
  preview?: { count: number; onSeeAll: () => void };
  onBack?: () => void;
}

/** Search, categories and a grid over the whole pattern library. */
export function PatternBrowser({ sample, background, selectedId, disabled, onPick, notify, tileProps, lead, preview, onBack, madeFor = null, onClearMadeFor }: Props) {
  // An online pattern downloads first (once); the picked definition is read afresh, with its tile.
  const pick = (def: PatternDef) => {
    if (!needsDownload(def.id)) return onPick(def);
    void fetchAsset(def.id).then((problems) => {
      if (problems.length) notify?.(problems[0]);
      else onPick(PATTERNS.find((p) => p.id === def.id) ?? def);
    });
  };
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<PatternCategory | null>(null);
  const version = useLibraryVersion();
  const results = useMemo(() => findPatterns(query, group).filter((p) => isMadeFor(p, madeFor)), [query, group, madeFor, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => PATTERNS.filter((p) => !isDeletedAsset(p.id) && isMadeFor(p, madeFor)), [madeFor, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = useRef<HTMLDivElement>(null);
  // A category or search result arrives a page at a time as the panel is scrolled.
  const [count, setCount] = usePaged(PATTERN_PAGE, [query, group, madeFor]);
  // Opening the browser or a category starts at the top, not wherever the panel was scrolled.
  useEffect(() => {
    top.current?.closest(".cv-panel-body")?.scrollTo({ top: 0 });
  }, [group]);

  const tile = (def: PatternDef) => (
    <button
      key={def.id}
      type="button"
      disabled={disabled}
      className={selectedId === def.id ? "add-shape el on" : "add-shape el"}
      aria-pressed={selectedId === def.id}
      title={`${def.label}: click or drag`}
      onClick={() => pick(def)}
      {...(tileProps ? tileProps(def) : {})}
    >
      <CloudThumb id={def.id} cloud={def.cloud} background={background}>
        <ElementThumb layer={patternThumb(sample(def), def)} background={background} lazy />
      </CloudThumb>
      <span className="ellipsis">{def.label}</span>
    </button>
  );

  if (preview) {
    if (!shown.length) return null;
    return (
      <>
        {/* A taste of the range: the first pattern of each category. */}
        <div className="add-grid">{PATTERN_GROUPS.map((g) => shown.find((p) => p.category === g)).filter((p): p is PatternDef => !!p).slice(0, preview.count).map(tile)}</div>
        <button type="button" className="btn cv-wide" onClick={preview.onSeeAll}>
          See all {shown.length} patterns
        </button>
      </>
    );
  }

  const searching = query.trim() !== "" || group !== null;
  if (!PATTERNS.length) {
    return (
      <div className="pb" ref={top}>
        {lead ? <div className="add-grid">{lead}</div> : null}
        <p className="cv-hint">No patterns in the library yet.</p>
      </div>
    );
  }
  if (madeFor && !shown.length) {
    return (
      <div className="pb" ref={top}>
        {onBack ? (
          <button type="button" className="cv-back" onClick={onBack}>
            <ChevronLeft aria-hidden="true" /> Elements
          </button>
        ) : null}
        {lead ? <div className="add-grid">{lead}</div> : null}
        <MadeForEmpty id={madeFor} what="patterns" onClear={() => onClearMadeFor?.()} />
      </div>
    );
  }
  return (
    <div className="pb" ref={top}>
      {onBack ? (
        <button type="button" className="cv-back" onClick={onBack}>
          <ChevronLeft aria-hidden="true" /> Elements
        </button>
      ) : null}
      <BrowseBar
        query={query}
        onQuery={setQuery}
        placeholder={`Search ${PATTERNS.length} patterns`}
        searchLabel="Search patterns"
        groups={PATTERN_GROUPS}
        group={group}
        onGroup={(g) => setGroup(g as PatternCategory | null)}
        groupLabel="Pattern category"
      />
      {searching ? (
        <>
          <p className="cv-hint" role="status">
            {results.length ? `${results.length} pattern${results.length === 1 ? "" : "s"}` : `No patterns match “${query.trim()}”${group ? ` in ${group}` : ""}.`}
          </p>
          <div className="add-grid">
            {lead}
            {results.slice(0, count).map(tile)}
          </div>
          <LoadMore hasMore={count < results.length} onMore={() => setCount((n) => n + PATTERN_PAGE)} label="Show more patterns" />
        </>
      ) : (
        <>
          {lead ? <div className="add-grid">{lead}</div> : null}
          {PATTERN_GROUPS.map((g) => {
            const inGroup = shown.filter((p) => p.category === g);
            if (!inGroup.length) return null;
            return (
              <section key={g} className="pb-group" aria-label={g}>
                <div className="pb-group-head">
                  <h3 className="cv-sub">
                    {g} <span className="pb-count">{inGroup.length}</span>
                  </h3>
                  {inGroup.length > 6 ? (
                    <button type="button" className="pb-more" onClick={() => setGroup(g)}>
                      See all
                    </button>
                  ) : null}
                </div>
                <div className="add-grid">{inGroup.slice(0, 6).map(tile)}</div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
