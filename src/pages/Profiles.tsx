import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileDown, LayoutTemplate, Loader2, Palette, Plus, Search, Trash2 } from "lucide-react";
import { profileCategoryIds } from "@shared/defaults";
import type { Category, GarmentProfile, ProductionOrder } from "@shared/types";
import { profileReuseReady, templateGuideReady } from "@shared/steps";
import { FilterTabs } from "../components/FilterTabs";
import { FolderCard, FolderGrid, HeroBanner } from "../components/hero";
import { Banner, EmptyState, PageHeader, PageLoading, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { fileName, plural, relativeTime } from "../lib/format";
import { designBlocker, startDesign } from "../studio/startDesign";

export function ProfilesPage() {
  const navigate = useNavigate();
  const { confirm, toast } = useFeedback();
  const [profiles, setProfiles] = useState<GarmentProfile[] | null>(null);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [error, setError] = useState("");
  const [guide, setGuide] = useState<{ path: string; skipped: number } | null>(null);
  const [guideBusyId, setGuideBusyId] = useState<string | null>(null);

  async function refresh() {
    const [p, c, o] = await Promise.all([api().profiles.list(), api().categories.list(), api().orders.list()]);
    setProfiles(p);
    setCategories(c);
    setOrders(o);
  }

  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, []);

  const list = profiles ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return list
      .filter((p) => {
        if (category !== "all" && !profileCategoryIds(p).includes(category)) return false;
        return `${p.name} ${p.description}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [list, query, category]);
  // Long lists arrive a page at a time as they scroll into view.
  const paged = usePagedList(filtered, 24, [query, category]);

  async function onDelete(p: GarmentProfile) {
    const used = orders.filter((o) => o.profileId === p.id).length;
    const ok = await confirm({
      title: `Delete “${p.name || "Untitled"}”?`,
      body: (
        <>
          The layout and its preset assignments are removed from this PC{p.catalogImport ? "" : " and from your online account"}. Your
          PNG files on disk are not touched.
          {used > 0 ? (
            <>
              {" "}
              <strong>{plural(used, "order")} still use this layout</strong> and cannot run until you pick another layout for them.
            </>
          ) : null}
        </>
      ),
      confirmLabel: "Delete layout",
      danger: true,
    });
    if (!ok) return;
    try {
      await api().profiles.delete(p.id);
      await refresh();
      toast(`Deleted “${p.name || "Untitled"}”.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onStartDesign(profile: GarmentProfile) {
    setError("");
    try {
      const d = await startDesign(profile, await api().designs.list());
      navigate(`/designs/${d.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onTemplateGuide(profile: GarmentProfile) {
    setError("");
    setGuide(null);
    setGuideBusyId(profile.id);
    try {
      const result = await api().template.generate(profile);
      if (result) setGuide({ path: result.outputPath, skipped: result.skipped.length });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuideBusyId(null);
    }
  }

  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const counts = (id: string) => (id === "all" ? list.length : list.filter((p) => profileCategoryIds(p).includes(id)).length);

  return (
    <>
      <PageHeader title="Layouts" />
      <HeroBanner
        compact
        art="layouts"
        eyebrow="Set up once"
        title="Every garment your shop makes"
        actions={
          <>
            <button className="btn lg accent" type="button" onClick={() => navigate("/layouts/new")}>
              <Plus aria-hidden="true" /> New layout
            </button>
            <button className="btn lg on-dark" type="button" onClick={() => navigate("/")}>
              Browse the library
            </button>
          </>
        }
      >
        A layout holds one garment's parts, sizes, PNG presets and print fields. Every order reuses it.
      </HeroBanner>
      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {guide ? (
        <Banner
          tone="ok"
          title="Template Guide created"
          onClose={() => setGuide(null)}
          actions={
            <button className="btn sm" type="button" onClick={() => void api().system.showItem(guide.path)}>
              Show in folder
            </button>
          }
        >
          <span className="mono">{fileName(guide.path)}</span> has a group for every part and a text layer for every field. Use it
          as the starting point for your design file.
          {guide.skipped > 0 ? ` ${plural(guide.skipped, "field")} could not be added as text and were left out.` : ""}
        </Banner>
      ) : null}

      {profiles === null && !error ? (
        <PageLoading label="Loading layouts" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={LayoutTemplate}
          title="Create your first layout"
          actions={
            <>
              <button className="btn primary" type="button" onClick={() => navigate("/layouts/new")}>
                <Plus aria-hidden="true" /> New layout
              </button>
              <button className="btn" type="button" onClick={() => navigate("/")}>
                Browse the library
              </button>
            </>
          }
        >
          Start from scratch, or add a ready-made layout from the library on Home and adjust it.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-wrap">
              <Search aria-hidden="true" />
              <input
                className="search"
                type="search"
                aria-label="Search layouts"
                placeholder="Search layouts"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <FilterTabs
              value={category}
              onChange={setCategory}
              items={[{ id: "all", label: "All" }, ...categories.map((c) => ({ id: c.id, label: c.name }))]
                .map((t) => ({ ...t, count: counts(t.id) }))
                .filter((t) => t.id === "all" || t.count > 0 || t.id === category)}
            />
          </div>
          {filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No layouts match"
              actions={
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCategory("all");
                  }}
                >
                  Clear filters
                </button>
              }
            >
              Try another word or category.
            </EmptyState>
          ) : (
            <>
              <FolderGrid label="Layouts">
                {paged.visible.map((p) => {
                  const ready = profileReuseReady(p);
                  const guideOk = templateGuideReady(p);
                  const name = p.name || "Untitled layout";
                  return (
                    <FolderCard
                      key={p.id}
                      listItem
                      onOpen={() => navigate(`/layouts/${p.id}`)}
                      label={profileCategoryIds(p).map(catName).join(" · ") || "No category"}
                      badge={ready ? <span className="badge ok">Ready</span> : <span className="badge warn">Needs setup</span>}
                      title={name}
                      detail={`${plural(p.parts.length, "part")} · ${plural(p.sizes.filter((s) => s.enabled).length, "size")} · ${plural(p.attributes.length, "field")}${p.catalogImport ? " · From library" : ""}`}
                      meta={`Edited ${relativeTime(p.updatedAt)}`}
                      foot={
                        <>
                          <button
                            className="btn sm"
                            type="button"
                            disabled={Boolean(designBlocker(p))}
                            title={designBlocker(p) || "Design on this garment's panels in Studio, without Photoshop"}
                            onClick={() => void onStartDesign(p)}
                          >
                            <Palette aria-hidden="true" /> Start design
                          </button>
                          <button
                            className="btn sm ghost"
                            type="button"
                            disabled={guideBusyId !== null || !guideOk}
                            title={guideOk ? "Create a PSD with a group per part and a text layer per field" : "Finish parts, sizes, presets and layout first"}
                            onClick={() => void onTemplateGuide(p)}
                          >
                            {guideBusyId === p.id ? <Loader2 className="spin" aria-hidden="true" /> : <FileDown aria-hidden="true" />}
                            Template Guide
                          </button>
                          <button
                            className="btn sm ghost icon-btn"
                            type="button"
                            aria-label={`Delete ${name}`}
                            title="Delete layout"
                            onClick={() => void onDelete(p)}
                          >
                            <Trash2 aria-hidden="true" />
                          </button>
                        </>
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
    </>
  );
}
