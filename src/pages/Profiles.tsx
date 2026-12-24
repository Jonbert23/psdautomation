import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutTemplate, Library, Plus, Search } from "lucide-react";
import { profileCategoryIds } from "@shared/defaults";
import type { Category, GarmentProfile, ProductionOrder } from "@shared/types";
import { SheetHeader } from "../components/SheetHeader";
import { LayoutCard } from "../components/layouts/LayoutCard";
import { LayoutLibrary } from "../components/layouts/LayoutLibrary";
import type { Design } from "@shared/design";
import { Banner, EmptyState, PageLoading, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { fileName, plural } from "../lib/format";
import { startDesign } from "../studio/startDesign";

export function ProfilesPage() {
  const navigate = useNavigate();
  const { confirm, toast } = useFeedback();
  const [profiles, setProfiles] = useState<GarmentProfile[] | null>(null);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [error, setError] = useState("");
  const [guide, setGuide] = useState<{ path: string; skipped: number } | null>(null);
  const [guideBusyId, setGuideBusyId] = useState<string | null>(null);

  async function refresh() {
    const [p, c, o, d] = await Promise.all([api().profiles.list(), api().categories.list(), api().orders.list(), api().designs.list()]);
    setDesigns(d);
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

  /** Brings the shared library (further down this page) into view. */
  function showLibrary() {
    const el = document.getElementById("layout-library");
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    el.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }

  // The side panel's "Layout library" lands here with #layout-library.
  useEffect(() => {
    if (window.location.hash.endsWith("#layout-library") && profiles !== null) requestAnimationFrame(showLibrary);
  }, [profiles]); // eslint-disable-line react-hooks/exhaustive-deps

  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const counts = (id: string) => (id === "all" ? list.length : list.filter((p) => profileCategoryIds(p).includes(id)).length);

  return (
    <>
      <SheetHeader
        title="Your layouts"
        description="A layout holds one garment's parts, sizes, PNG presets and print fields. You set it up once; every project and order reuses it."
        search={list.length ? { value: query, onChange: setQuery, placeholder: "Search layouts", label: "Search layouts" } : undefined}
      >
        {list.length
          ? [{ id: "all", label: "All" }, ...categories.map((c) => ({ id: c.id, label: c.name }))]
              .map((t) => ({ ...t, count: counts(t.id) }))
              .filter((t) => t.id === "all" || t.count > 0 || t.id === category)
              .map((t) => (
                <button key={t.id} type="button" className="cpill" aria-pressed={category === t.id} onClick={() => setCategory(t.id)}>
                  {t.label} <span className="num">{t.count}</span>
                </button>
              ))
          : null}
      </SheetHeader>
      <div className="sheet-toolbar">
        <button className="btn" type="button" onClick={showLibrary}>
          <Library aria-hidden="true" /> Browse the library
        </button>
        <button className="btn accent" type="button" onClick={() => navigate("/layouts/new")}>
          <Plus aria-hidden="true" /> New layout
        </button>
      </div>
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
              <button className="btn" type="button" onClick={showLibrary}>
                Browse the library
              </button>
            </>
          }
        >
          Start from scratch, or add a ready-made layout from the library on Home and adjust it.
        </EmptyState>
      ) : (
        <>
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
              <div className="pj-grid lo-grid" role="list" aria-label="Layouts">
                {paged.visible.map((p) => (
                  <LayoutCard
                    key={p.id}
                    profile={p}
                    categories={profileCategoryIds(p).map(catName)}
                    projects={designs.filter((d) => d.profileId === p.id && !d.templateDraft).length}
                    orders={orders.filter((o) => o.profileId === p.id).length}
                    guideBusy={guideBusyId === p.id ? true : guideBusyId ? "other" : false}
                    actions={{ open: (x) => navigate(`/layouts/${x.id}`), newProject: (x) => void onStartDesign(x), guide: (x) => void onTemplateGuide(x), remove: (x) => void onDelete(x) }}
                  />
                ))}
              </div>
              {paged.more}
            </>
          )}
        </>
      )}
      <LayoutLibrary
        profiles={list}
        onAdded={(saved) => {
          setProfiles((l) => [saved, ...(l ?? [])]);
          toast(`“${saved.name}” was added to your layouts.`, { label: "Open", run: () => navigate(`/layouts/${saved.id}`) });
        }}
      />
    </>
  );
}
