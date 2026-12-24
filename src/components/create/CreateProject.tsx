import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { CloudDownload, LayoutGrid, Library, Loader2, Plus, Search, Sparkles, Tag, X } from "lucide-react";
import type { Design } from "@shared/design";
import { profileCategoryIds } from "@shared/defaults";
import type { Category, GarmentProfile, PublicCatalogProfile } from "@shared/types";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";
import { recentLayouts } from "../../lib/projects";
import { useGuardedNavigate } from "../../lib/unsaved";
import { designBlocker, startDesign } from "../../studio/startDesign";
import { Dialog } from "../kit";
import { GarmentThumb } from "../GarmentThumb";

/**
 * "Create a project": the layouts shown as pictures, the way Canva shows formats. One click on a ready layout
 * creates the project and opens it in Studio. Opened from the sidebar's Create button, Ctrl+N, and every
 * "New project" button, through `useCreateProject()`.
 */

interface CreateApi {
  open: (opts?: { section?: string }) => void;
}

const CreateContext = createContext<CreateApi>({ open: () => undefined });

export function useCreateProject(): CreateApi {
  return useContext(CreateContext);
}

export function CreateProjectProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ section?: string } | null>(null);
  const { pathname } = useLocation();
  const open = useCallback((opts?: { section?: string }) => setState(opts ?? {}), []);

  // Ctrl+N opens it from anywhere outside Studio (Studio is a full-window editor with its own keys).
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "n") return;
      if (/^\/designs\/[^/]+/.test(pathname)) return;
      e.preventDefault();
      setState({});
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname]);

  const value = useMemo(() => ({ open }), [open]);
  return (
    <CreateContext.Provider value={value}>
      {children}
      {state ? <CreateProjectDialog initialSection={state.section} onClose={() => setState(null)} /> : null}
    </CreateContext.Provider>
  );
}

type Section = "for-you" | "library" | `cat:${string}`;

function CreateProjectDialog({ initialSection, onClose }: { initialSection?: string; onClose: () => void }) {
  const navigate = useGuardedNavigate();
  const [profiles, setProfiles] = useState<GarmentProfile[] | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [catalog, setCatalog] = useState<PublicCatalogProfile[] | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [section, setSection] = useState<Section>((initialSection as Section) || "for-you");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState<GarmentProfile | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api().profiles.list(), api().designs.list(), api().categories.list()])
      .then(([p, d, c]) => {
        if (!alive) return;
        setProfiles(p.filter((x) => x.status !== "archived"));
        setDesigns(d);
        setCategories(c);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  // The shared library loads only when it is opened.
  useEffect(() => {
    if (section !== "library" || catalog) return;
    if (!navigator.onLine) {
      setCatalogError("The library needs an internet connection. Your own layouts still work.");
      return;
    }
    api()
      .catalog.list()
      .then(setCatalog)
      .catch((e: Error) => setCatalogError(e.message || "The library could not be reached."));
  }, [section, catalog]);

  const list = profiles ?? [];
  const ready = (p: GarmentProfile) => !designBlocker(p);
  const byReadyThenRecent = (a: GarmentProfile, b: GarmentProfile) => Number(ready(b)) - Number(ready(a)) || b.updatedAt.localeCompare(a.updatedAt);

  // Layouts of the newest projects come first in "Recently used".
  const recent = useMemo(() => recentLayouts(designs, list, ready), [designs, list]); // eslint-disable-line react-hooks/exhaustive-deps

  const usedCats = useMemo(() => {
    const ids = new Set(list.flatMap((p) => profileCategoryIds(p)));
    return categories.filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [list, categories]);

  const needle = query.trim().toLowerCase();
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";
  const matches = (p: GarmentProfile) =>
    !needle || `${p.name} ${p.description} ${profileCategoryIds(p).map(catName).join(" ")}`.toLowerCase().includes(needle);
  const projectsOn = (p: GarmentProfile) => designs.filter((d) => d.profileId === p.id).length;

  async function pick(p: GarmentProfile) {
    if (busy) return;
    if (!ready(p)) {
      setBlocked(p);
      return;
    }
    setBusy(p.id);
    setError("");
    try {
      const d = await startDesign(p, designs);
      onClose();
      await navigate(`/designs/${d.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function addFromLibrary(p: PublicCatalogProfile) {
    if (busy) return;
    setBusy(p.id);
    setError("");
    try {
      const saved = await api().catalog.download(p);
      setProfiles((l) => [saved, ...(l ?? [])]);
      if (ready(saved)) {
        const d = await startDesign(saved, designs);
        onClose();
        await navigate(`/designs/${d.id}`);
      } else {
        setBlocked(saved);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  function newLayout() {
    onClose();
    void navigate("/layouts/new");
  }

  /** Arrow keys move between cards row by row, like a grid. */
  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    const cards = [...(gridRef.current?.querySelectorAll<HTMLButtonElement>(".cp-card") ?? [])];
    const at = cards.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    const here = cards[at].getBoundingClientRect();
    let next = at;
    if (e.key === "ArrowLeft") next = Math.max(0, at - 1);
    else if (e.key === "ArrowRight") next = Math.min(cards.length - 1, at + 1);
    else {
      const down = e.key === "ArrowDown";
      let best = -1;
      let bestScore = Infinity;
      cards.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        if (down ? r.top <= here.top + 4 : r.top >= here.top - 4) return;
        const score = Math.abs(r.top - here.top) * 4 + Math.abs(r.left - here.left);
        if (score < bestScore) {
          bestScore = score;
          best = i;
        }
      });
      if (best >= 0) next = best;
    }
    cards[next]?.focus();
    cards[next]?.scrollIntoView({ block: "nearest" });
  }

  const card = (p: GarmentProfile) => {
    const ok = ready(p);
    const parts = p.parts.filter((x) => x.enabled);
    const sizes = p.sizes.filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
    const range = sizes.length ? (sizes.length === 1 ? sizes[0].label : `${sizes[0].label}–${sizes[sizes.length - 1].label}`) : "No sizes";
    const count = projectsOn(p);
    return (
      <button key={p.id} type="button" className="cp-card" data-blocked={ok ? undefined : ""} disabled={Boolean(busy)} onClick={() => void pick(p)}>
        <GarmentThumb profile={ok ? p : undefined} width={220} height={132} className="cp-thumb" />
        {busy === p.id ? (
          <span className="cp-busy">
            <Loader2 className="spin" aria-hidden="true" /> Creating…
          </span>
        ) : null}
        <span className="cp-name">{p.name || "Untitled layout"}</span>
        <span className="cp-meta">
          {ok ? (
            <>
              {plural(parts.length, "part")} · {range}
              {count ? ` · ${plural(count, "project")}` : ""}
            </>
          ) : (
            <span className="badge warn">Needs setup</span>
          )}
        </span>
      </button>
    );
  };

  let body: ReactNode;
  if (!profiles && !error) {
    body = (
      <div className="cp-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="cp-card skeleton-card">
            <span className="garment-thumb" data-state="loading" />
            <span className="skeleton" style={{ height: 12, width: "70%" }} />
          </div>
        ))}
      </div>
    );
  } else if (section === "library") {
    const shown = (catalog ?? []).filter((p) => !needle || `${p.name} ${(p.categoryNames || []).join(" ")} ${p.categoryName || ""}`.toLowerCase().includes(needle));
    const added = (p: PublicCatalogProfile) => list.some((mine) => mine.catalogImport && mine.name === p.name);
    body = catalogError ? (
      <p className="cp-empty">{catalogError}</p>
    ) : !catalog ? (
      <p className="cp-empty">
        <Loader2 className="spin" aria-hidden="true" /> Loading the library…
      </p>
    ) : shown.length === 0 ? (
      <p className="cp-empty">{needle ? `No shared layouts match “${query.trim()}”.` : "No shared layouts yet."}</p>
    ) : (
      <section className="cp-section">
        <p className="cp-note">Ready-made layouts shared by other shops. Picking one adds it to your layouts and starts a project on it.</p>
        <div className="cp-grid">
          {shown.map((p) => (
            <button key={p.id} type="button" className="cp-card" disabled={Boolean(busy)} onClick={() => void addFromLibrary(p)}>
              <span className="garment-thumb cp-thumb" data-state="empty">
                <CloudDownload strokeWidth={1.25} aria-hidden="true" />
              </span>
              {busy === p.id ? (
                <span className="cp-busy">
                  <Loader2 className="spin" aria-hidden="true" /> Adding…
                </span>
              ) : null}
              <span className="cp-name">{p.name || "Untitled"}</span>
              <span className="cp-meta">
                {(p.categoryNames?.length ? p.categoryNames.join(", ") : p.categoryName) || "Shared layout"}
                {added(p) ? " · Added" : ""}
              </span>
            </button>
          ))}
        </div>
      </section>
    );
  } else if (needle) {
    const found = list.filter(matches).sort(byReadyThenRecent);
    body = found.length ? (
      <section className="cp-section">
        <h3 className="cp-h">{plural(found.length, "layout")} match “{query.trim()}”</h3>
        <div className="cp-grid">{found.map(card)}</div>
      </section>
    ) : (
      <div className="cp-empty">
        <p>No layouts match “{query.trim()}”.</p>
        <button type="button" className="btn sm" onClick={() => setQuery("")}>
          Clear search
        </button>
      </div>
    );
  } else if (section.startsWith("cat:")) {
    const id = section.slice(4);
    const inCat = list.filter((p) => profileCategoryIds(p).includes(id)).sort(byReadyThenRecent);
    body = (
      <section className="cp-section">
        <h3 className="cp-h">{catName(id)}</h3>
        <div className="cp-grid">{inCat.map(card)}</div>
      </section>
    );
  } else if (list.length === 0) {
    body = (
      <div className="cp-empty">
        <p>
          <strong>Set up your first layout.</strong> A layout is a garment's parts, sizes and PNG presets. Every project is made on one.
        </p>
        <div className="cp-empty-actions">
          <button type="button" className="btn primary" onClick={newLayout}>
            <Plus aria-hidden="true" /> New layout
          </button>
          <button type="button" className="btn" onClick={() => setSection("library")}>
            <Library aria-hidden="true" /> Browse the library
          </button>
        </div>
      </div>
    );
  } else {
    const all = [...list].sort(byReadyThenRecent);
    body = (
      <>
        {recent.length && list.length > 4 ? (
          <section className="cp-section">
            <h3 className="cp-h">Recently used</h3>
            <div className="cp-grid">{recent.map(card)}</div>
          </section>
        ) : null}
        <section className="cp-section">
          <h3 className="cp-h">Your layouts</h3>
          <div className="cp-grid">{all.map(card)}</div>
        </section>
      </>
    );
  }

  const railItem = (id: Section, label: string, icon: ReactNode, count?: number) => (
    <button
      key={id}
      type="button"
      className={section === id && !needle ? "cp-rail-item on" : "cp-rail-item"}
      aria-current={section === id && !needle ? "true" : undefined}
      onClick={() => {
        setSection(id);
        setQuery("");
        setBlocked(null);
      }}
    >
      {icon}
      <span>{label}</span>
      {count !== undefined ? <small>{count}</small> : null}
    </button>
  );

  return (
    <Dialog title="Create a project" size="xl" onClose={onClose} initialFocus=".cp-search input">
      <div className="cp">
        <nav className="cp-rail" aria-label="Layout groups">
          {railItem("for-you", "For you", <Sparkles aria-hidden="true" />)}
          <button
            type="button"
            className="cp-rail-item"
            onClick={() => {
              onClose();
              void navigate("/templates");
            }}
          >
            <LayoutGrid aria-hidden="true" />
            <span>Start from a template</span>
          </button>
          {usedCats.length ? <p className="cp-rail-head">Categories</p> : null}
          {usedCats.map((c) =>
            railItem(`cat:${c.id}`, c.name, <Tag aria-hidden="true" />, list.filter((p) => profileCategoryIds(p).includes(c.id)).length),
          )}
          <div className="cp-rail-foot">
            {railItem("library", "From the library", <Library aria-hidden="true" />)}
            <button type="button" className="cp-rail-item" onClick={newLayout}>
              <Plus aria-hidden="true" />
              <span>New layout</span>
            </button>
          </div>
        </nav>
        <div className="cp-main">
          <div className="search-wrap cp-search">
            <Search aria-hidden="true" />
            <input
              className="search"
              type="search"
              aria-label="Search layouts"
              placeholder={section === "library" ? "Search the library" : "Search layouts"}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setBlocked(null);
              }}
            />
          </div>
          {error ? (
            <p className="cp-error" role="alert">
              {error}
            </p>
          ) : null}
          {blocked ? (
            <div className="cp-blocked" role="status">
              <div>
                <strong>“{blocked.name || "Untitled layout"}” needs setup first.</strong>
                <span>Every part needs a PNG preset at every size before you can design on it.</span>
              </div>
              <button
                type="button"
                className="btn sm primary"
                onClick={() => {
                  onClose();
                  void navigate(`/layouts/${blocked.id}`);
                }}
              >
                Finish setup
              </button>
              <button type="button" className="banner-close" aria-label="Dismiss" onClick={() => setBlocked(null)}>
                <X aria-hidden="true" />
              </button>
            </div>
          ) : null}
          <div className="cp-scroll" ref={gridRef} onKeyDown={onGridKey}>
            {body}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

