import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowUpDown, ClipboardList, LayoutGrid, List, Palette, Plus, Search, X } from "lucide-react";
import type { Design } from "@shared/design";
import type { GarmentProfile, ProductionOrder } from "@shared/types";
import { useCreateProject } from "../components/create/CreateProject";
import { Banner, EmptyState, PageLoading } from "../components/kit";
import { FilterPill, SheetHeader, SheetSection } from "../components/SheetHeader";
import { Carousel } from "../components/Carousel";
import { usePagedList } from "../components/LoadMore";
import { ProjectCard, ProjectRow } from "../components/projects/ProjectCard";
import { useProjectActions } from "../components/projects/useProjectActions";
import { api } from "../lib/api";
import { plural } from "../lib/format";
import { filterProjects, type EditedWithin, type ProjectSort } from "../lib/projects";

type Edited = EditedWithin;
type Sort = ProjectSort;
type View = "grid" | "list";


/** Projects (the code calls them designs): every jersey you've made, as pictures, like Canva's Projects. */
export function DesignsPage() {
  const create = useCreateProject();
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [params] = useSearchParams();
  // Home's search box lands here with ?q=.
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  // The side panel's places land here with ?layout= and ?orders=1.
  const [layout, setLayout] = useState(() => params.get("layout") ?? "all");
  const [edited, setEdited] = useState<Edited>("any");
  const [withOrders, setWithOrders] = useState(() => params.get("orders") === "1");
  useEffect(() => {
    setLayout(params.get("layout") ?? "all");
    setWithOrders(params.get("orders") === "1");
    if (params.get("q") !== null) setQuery(params.get("q") ?? "");
  }, [params]);
  const [sort, setSort] = useState<Sort>(() => (localStorage.getItem("projects-sort") as Sort) || "edited");
  const [view, setView] = useState<View>(() => (localStorage.getItem("projects-view") as View) || "grid");
  const [error, setError] = useState("");

  async function refresh() {
    const [d, p, o] = await Promise.all([api().designs.list(), api().profiles.list(), api().orders.list()]);
    // Working copies of library templates (admin) are not projects.
    setDesigns(d.filter((x) => !x.templateDraft));
    setProfiles(p);
    setOrders(o);
  }

  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => localStorage.setItem("projects-sort", sort), [sort]);
  useEffect(() => localStorage.setItem("projects-view", view), [view]);

  const list = designs ?? [];
  const profileOf = (d: Design) => profiles.find((p) => p.id === d.profileId);
  const orderCount = (d: Design) => orders.filter((o) => o.designId === d.id).length;
  const { actions, dialogs } = useProjectActions({ designs: list, orders, refresh, onError: setError });

  const layoutsUsed = useMemo(() => {
    const ids = new Set(list.map((d) => d.profileId));
    return profiles.filter((p) => ids.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [list, profiles]);

  const filtering = Boolean(query.trim()) || layout !== "all" || edited !== "any" || withOrders;
  const filtered = useMemo(
    () => filterProjects(list, profiles, orders, { query, layout, edited, withOrders, sort }),
    [list, profiles, orders, query, layout, edited, withOrders, sort],
  );
  const paged = usePagedList(filtered, 24, [query, layout, edited, withOrders, sort]);
  const recent = useMemo(() => [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 10), [list]);

  function clearFilters() {
    setQuery("");
    setLayout("all");
    setEdited("any");
    setWithOrders(false);
  }

  const pills = (
    <>
      <FilterPill
        label="Layout"
        value={layout}
        all="all"
        onChange={setLayout}
        options={[{ value: "all", label: "Any layout" }, ...layoutsUsed.map((p) => ({ value: p.id, label: p.name || "Untitled layout" }))]}
      />
      <FilterPill
        label="Date modified"
        value={edited}
        all="any"
        onChange={(v) => setEdited(v as Edited)}
        options={[
          { value: "any", label: "Any date" },
          { value: "7", label: "Past 7 days" },
          { value: "30", label: "Past 30 days" },
        ]}
      />
      <button type="button" className="cpill" aria-pressed={withOrders} onClick={() => setWithOrders((v) => !v)}>
        <ClipboardList aria-hidden="true" /> Used in orders
      </button>
      {filtering ? (
        <button type="button" className="cpill clear" onClick={clearFilters}>
          <X aria-hidden="true" /> Clear all
        </button>
      ) : null}
    </>
  );

  return (
    <>
      <SheetHeader
        title="All projects"
        search={list.length ? { value: query, onChange: setQuery, placeholder: "Search projects, layouts and colours", label: "Search projects" } : undefined}
      >
        {list.length ? pills : null}
      </SheetHeader>
      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}

      {designs === null && !error ? (
        <PageLoading label="Loading projects" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Palette}
          title="Start your first project"
          actions={
            <button className="btn accent" type="button" onClick={() => create.open()}>
              <Plus aria-hidden="true" /> Create a project
            </button>
          }
        >
          A project is one jersey design on one of your layouts. The player name and number are placed for you.
        </EmptyState>
      ) : (
        <>
          <div className="sheet-toolbar">
            <label className="tb-sort" title="Sort">
              <ArrowUpDown aria-hidden="true" />
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort projects">
                <option value="edited">Last edited</option>
                <option value="created">Newest</option>
                <option value="name">Name</option>
              </select>
            </label>
            <span className="tb-sep" aria-hidden="true" />
            <div role="radiogroup" aria-label="View" style={{ display: "contents" }}>
              <button type="button" role="radio" className="tb-btn" aria-checked={view === "grid"} aria-label="Grid view" title="Grid view" onClick={() => setView("grid")}>
                <LayoutGrid aria-hidden="true" />
              </button>
              <button type="button" role="radio" className="tb-btn" aria-checked={view === "list"} aria-label="List view" title="List view" onClick={() => setView("list")}>
                <List aria-hidden="true" />
              </button>
            </div>
            <button type="button" className="tb-btn add" aria-label="New project" title="New project" onClick={() => create.open()}>
              <Plus aria-hidden="true" />
            </button>
          </div>

          {!filtering && list.length > 4 && view === "grid" ? (
            <SheetSection title="Recents">
              <Carousel label="Recent projects" width={240} arrowTop="80px">
                {recent.map((d) => (
                  <ProjectCard key={d.id} design={d} profile={profileOf(d)} orders={orderCount(d)} actions={actions} />
                ))}
              </Carousel>
            </SheetSection>
          ) : null}

          <SheetSection title={filtering ? `${plural(filtered.length, "project")} found` : "Designs"}>
            {filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title="No projects match"
                compact
                actions={
                  <button className="btn" type="button" onClick={clearFilters}>
                    Clear filters
                  </button>
                }
              >
                Try another word or fewer filters.
              </EmptyState>
            ) : view === "grid" ? (
              <div className="pj-grid" role="list">
                {paged.visible.map((d) => (
                  <ProjectCard key={d.id} design={d} profile={profileOf(d)} orders={orderCount(d)} actions={actions} />
                ))}
              </div>
            ) : (
              <div className="pj-table" role="table" aria-label="Projects">
                <div className="pj-row head" role="row">
                  <span role="columnheader">Name</span>
                  <span role="columnheader">Layout</span>
                  <span role="columnheader">Orders</span>
                  <span role="columnheader">Edited</span>
                  <span role="columnheader" className="sr-only">
                    Actions
                  </span>
                </div>
                {paged.visible.map((d) => (
                  <ProjectRow key={d.id} design={d} profile={profileOf(d)} orders={orderCount(d)} actions={actions} />
                ))}
              </div>
            )}
            {paged.more}
          </SheetSection>
        </>
      )}
      {dialogs}
    </>
  );
}
