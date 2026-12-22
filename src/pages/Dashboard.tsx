import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CloudOff, Download, Loader2, Plus, RefreshCw } from "lucide-react";
import type { GarmentProfile, PublicCatalogProfile } from "@shared/types";
import { profileReuseReady } from "@shared/steps";
import { FilterTabs } from "../components/FilterTabs";
import { FolderCard, FolderGrid, FolderSkeleton, HeroBanner } from "../components/hero";
import { Banner, EmptyState, PageHeader, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { plural } from "../lib/format";

/**
 * Home keeps the original arrangement the team prefers:
 * header → welcome banner with one clear start action → shared layout library as a folder grid.
 */
export function DashboardPage() {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [photoshopReady, setPhotoshopReady] = useState(true);

  useEffect(() => {
    api()
      .profiles.list()
      .then(setProfiles)
      .catch(() => undefined);
    api()
      .dashboard()
      .then((d) => setPhotoshopReady(d.photoshopReady))
      .catch(() => undefined);
  }, []);

  const hasReadyLayout = profiles.some((p) => p.status === "active" && profileReuseReady(p));

  return (
    <>
      <PageHeader title="Home" />

      <HeroBanner
        eyebrow="Garment production for Photoshop"
        title="Welcome to SHUZEE"
        actions={
          <>
            <button type="button" className="btn lg accent" onClick={() => navigate("/layouts/new")}>
              Start now
            </button>
            {hasReadyLayout ? (
              <button type="button" className="btn lg on-dark" onClick={() => navigate("/orders/new")}>
                <Plus aria-hidden="true" /> New order
              </button>
            ) : null}
          </>
        }
      >
        A layout is a garment you set up once: its parts, sizes, PNG presets and print fields. Every order reuses it. You pick
        the design file and output folder when you run an order, not when you create the layout.
      </HeroBanner>

      {!photoshopReady ? (
        <Banner
          tone="warn"
          title="Photoshop was not found"
          actions={
            <button className="btn sm" type="button" onClick={() => navigate("/settings#photoshop")}>
              Set Photoshop location
            </button>
          }
        >
          Runs need Adobe Photoshop on this PC. If it is installed somewhere unusual, point SHUZEE to Photoshop.exe in Settings.
        </Banner>
      ) : null}

      <LayoutLibrary
        profiles={profiles}
        onAdded={(saved) => {
          setProfiles((list) => [saved, ...list]);
          toast(`“${saved.name}” was added to your layouts.`, { label: "Open", run: () => navigate(`/layouts/${saved.id}`) });
        }}
      />
    </>
  );
}

function LayoutLibrary({ profiles, onAdded }: { profiles: GarmentProfile[]; onAdded: (p: GarmentProfile) => void }) {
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
    <section className="library" aria-labelledby="library-title" aria-busy={loading || undefined}>
      <div className="section-head">
        <div>
          <h2 id="library-title">Layout library</h2>
          <p className="muted">Ready-made layouts shared by other shops. Adding one copies it to your layouts.</p>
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
              <FolderGrid label="Shared layouts">
                {paged.visible.map((p) => {
                  const added = isAdded(p);
                  const busy = busyId === p.id;
                  return (
                    <FolderCard
                      key={p.id}
                      listItem
                      label={catalogNames(p).join(", ")}
                      title={p.name || "Untitled"}
                      detail={`${plural(p.parts?.length ?? 0, "part")} · ${plural(p.sizes?.length ?? 0, "size")} · ${plural(p.attributes?.length ?? 0, "field")}`}
                      foot={
                        added ? (
                          <span className="badge ok">Added</span>
                        ) : (
                          <button
                            className="btn sm"
                            type="button"
                            disabled={Boolean(busyId)}
                            aria-label={`Add ${p.name || "layout"} to my layouts`}
                            onClick={() => void add(p)}
                          >
                            {busy ? <Loader2 className="spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                            {busy ? "Adding…" : "Add"}
                          </button>
                        )
                      }
                    />
                  );
                })}
              </FolderGrid>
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
