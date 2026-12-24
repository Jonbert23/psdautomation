import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CloudOff, Download, Layers, Library, Loader2, RefreshCw, Ruler, Shirt, Type } from "lucide-react";
import type { GarmentProfile, PublicCatalogProfile } from "@shared/types";
import { FilterTabs } from "../FilterTabs";
import { FolderSkeleton } from "../hero";
import { Banner, EmptyState } from "../kit";
import { usePagedList } from "../LoadMore";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";

/** The parts of one size, from the catalog's preset files, as a row of shapes. */
function LibraryPicture({ p }: { p: PublicCatalogProfile }) {
  const [failed, setFailed] = useState(0);
  const files = useMemo(() => {
    const on = (p.sizes ?? []).filter((s) => s.enabled !== false).sort((a, b) => a.sortOrder - b.sortOrder);
    const sizeId = p.layoutReferenceSizeId && on.some((s) => s.id === p.layoutReferenceSizeId) ? p.layoutReferenceSizeId : on[Math.floor((on.length - 1) / 2)]?.id;
    const parts = [...(p.parts ?? [])].filter((x) => x.enabled !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return parts.map((part) => (p.presets ?? []).find((f) => f.partId === part.id && f.sizeId === sizeId)).filter((f): f is NonNullable<typeof f> => Boolean(f?.fileUrl)).slice(0, 6);
  }, [p]);
  if (!files.length || failed >= files.length) {
    return (
      <span className="garment-thumb" data-state="empty">
        <Shirt strokeWidth={1.25} />
      </span>
    );
  }
  return (
    <span className="garment-thumb lib-pic" data-state="ready">
      {files.map((f) => (
        <img key={f.fileUrl} src={f.fileUrl} alt="" loading="lazy" draggable={false} onError={() => setFailed((n) => n + 1)} />
      ))}
    </span>
  );
}

function sizeRange(p: PublicCatalogProfile): string {
  const on = (p.sizes ?? []).filter((s) => s && s.enabled !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  if (!on.length) return "No sizes";
  const first = on[0]?.label;
  const last = on[on.length - 1]?.label;
  if (!first || !last) return plural(on.length, "size");
  return on.length === 1 ? first : `${first}–${last}`;
}

/** A shared layout, styled like the cards of your own layouts, with Add instead of New project. */
function LibraryCard({ p, added, busy, locked, onAdd }: { p: PublicCatalogProfile; added: boolean; busy: boolean; locked: boolean; onAdd: () => void }) {
  const name = p.name || "Untitled";
  const cats = catalogNames(p);
  return (
    <article className="pj-card lo-card lib-card" role="listitem">
      <div className="pj-pic">
        <LibraryPicture p={p} />
        <span className={`lo-status ${added ? "ok" : "lib"}`}>{added ? "Added" : "Shared"}</span>
      </div>
      <div className="pj-text">
        <span className="pj-name" title={name}>
          {name}
        </span>
        <span className="pj-garment" title={cats.join(", ")}>
          <Library aria-hidden="true" />
          <span>{cats.join(", ")}</span>
        </span>
        <span className="lo-specs">
          <span>
            <Layers aria-hidden="true" /> {plural(p.parts?.length ?? 0, "part")}
          </span>
          <span title={plural((p.sizes ?? []).filter((s) => s.enabled !== false).length, "size")}>
            <Ruler aria-hidden="true" /> {sizeRange(p)}
          </span>
          <span>
            <Type aria-hidden="true" /> {plural(p.attributes?.length ?? 0, "field")}
          </span>
        </span>
        <span className="lib-foot">
          {added ? (
            <span className="lib-added">
              <Check aria-hidden="true" /> In your layouts
            </span>
          ) : (
            <button className="btn sm" type="button" disabled={locked} aria-label={`Add ${name} to my layouts`} onClick={onAdd}>
              {busy ? <Loader2 className="spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
              {busy ? "Adding…" : "Add to my layouts"}
            </button>
          )}
        </span>
      </div>
    </article>
  );
}

/**
 * The shared layout library: ready-made layouts from other shops. Adding one copies it to this computer's layouts.
 */
export function LayoutLibrary({ profiles, onAdded }: { profiles: GarmentProfile[]; onAdded: (p: GarmentProfile) => void }) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [catalog, setCatalog] = useState<PublicCatalogProfile[]>([]);
  const [loading, setLoading] = useState(() => navigator.onLine);
  const [loadError, setLoadError] = useState("");
  const [addError, setAddError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [category, setCategory] = useState("all");

  const load = useCallback(async () => {
    if (!navigator.onLine) {
      setOnline(false);
      setLoading(false);
      return;
    }
    setOnline(true);
    setLoading(true);
    setLoadError("");
    try {
      setCatalog(await api().catalog.list());
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "The library could not be reached.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const goOffline = () => setOnline(false);
    window.addEventListener("online", load);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", load);
      window.removeEventListener("offline", goOffline);
    };
  }, [load]);

  async function add(profile: PublicCatalogProfile) {
    if (busyId) return;
    setAddError("");
    setBusyId(profile.id);
    try {
      onAdded(await api().catalog.download(profile));
    } catch (e) {
      setAddError(e instanceof Error ? e.message : "Could not add that layout.");
    } finally {
      setBusyId("");
    }
  }

  const tabs = useMemo(() => {
    const names = [...new Set(catalog.flatMap(catalogNames))].sort((a, b) => a.localeCompare(b));
    return [
      { id: "all", label: "All", count: catalog.length },
      ...names.map((name) => ({ id: name, label: name, count: catalog.filter((p) => catalogNames(p).includes(name)).length })),
    ];
  }, [catalog]);
  const visible = category === "all" ? catalog : catalog.filter((p) => catalogNames(p).includes(category));
  // Long lists arrive a page at a time as they scroll into view.
  const paged = usePagedList(visible, 24, [category]);
  const isAdded = (p: PublicCatalogProfile) => profiles.some((mine) => mine.catalogImport && mine.name === p.name);

  return (
    <section id="layout-library" className="library lib-section" aria-labelledby="library-title" aria-busy={loading || undefined}>
      <div className="section-head">
        <div>
          <h2 id="library-title" tabIndex={-1}>Layout library</h2>
          <p className="muted">Ready-made layouts shared by other shops. Adding one copies it to your layouts, ready to design on or adjust.</p>
        </div>
      </div>

      {!online ? (
        <EmptyState icon={CloudOff} title="You are offline" compact>
          The library needs an internet connection. Your own layouts still work.
        </EmptyState>
      ) : loading ? (
        <FolderSkeleton />
      ) : loadError ? (
        <Banner
          tone="error"
          title="The library could not load"
          actions={
            <button className="btn sm" type="button" onClick={() => void load()}>
              <RefreshCw aria-hidden="true" /> Try again
            </button>
          }
        >
          {loadError}
        </Banner>
      ) : catalog.length === 0 ? (
        <p className="muted">No shared layouts yet.</p>
      ) : (
        <>
          {addError ? (
            <Banner tone="error" onClose={() => setAddError("")}>
              {addError}
            </Banner>
          ) : null}
          {tabs.length > 2 ? (
            <div className="toolbar">
              <FilterTabs value={category} onChange={setCategory} items={tabs} label="Library categories" />
            </div>
          ) : null}
          {visible.length === 0 ? (
            <p className="muted">No shared layouts in this category.</p>
          ) : (
            <>
              <div className="pj-grid lo-grid" role="list" aria-label="Shared layouts">
                {paged.visible.map((p) => (
                  <LibraryCard key={p.id} p={p} added={isAdded(p)} busy={busyId === p.id} locked={Boolean(busyId)} onAdd={() => void add(p)} />
                ))}
              </div>
              {paged.more}
            </>
          )}
        </>
      )}
    </section>
  );
}

function catalogNames(profile: PublicCatalogProfile): string[] {
  const names = (profile.categoryNames || []).map((name) => name.trim()).filter(Boolean);
  const unique = [...new Set(names)];
  return unique.length ? unique : [profile.categoryName || "Uncategorized"];
}
