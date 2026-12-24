import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ClipboardList, Home as HomeIcon, LayoutGrid, MoreHorizontal, Plus, Shirt } from "lucide-react";
import type { Design } from "@shared/design";
import type { GarmentProfile, ProductionOrder } from "@shared/types";
import { profileReuseReady } from "@shared/steps";
import { useCreateProject } from "../components/create/CreateProject";
import { GarmentThumb } from "../components/GarmentThumb";
import { useShowcaseLayout, useShowcaseTemplates, useStartTemplate } from "../components/home/TemplateShowcase";
import { newestFirst } from "../lib/templateOrder";
import { TemplateCard } from "../components/templates/TemplateCard";
import { SheetHeader, SheetSection } from "../components/SheetHeader";
import { Banner } from "../components/kit";
import { ProjectCard } from "../components/projects/ProjectCard";
import { useProjectActions } from "../components/projects/useProjectActions";
import { designBlocker, startDesign } from "../studio/startDesign";
import { api } from "../lib/api";
import { mostUsedLayouts } from "../lib/projects";

/**
 * Home, after Canva's: one big search, a row of things to start (templates, a blank project on each layout,
 * a new layout or order), the projects you opened last, and templates drawn on your own layout.
 */
export function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const create = useCreateProject();
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [p, d, o] = await Promise.all([api().profiles.list(), api().designs.list(), api().orders.list()]);
    setProfiles(p);
    setDesigns(d.filter((x) => !x.templateDraft));
    setOrders(o);
  }, []);

  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, [refresh]);

  const list = designs ?? [];
  const { actions, dialogs } = useProjectActions({ designs: list, orders, refresh, onError: setError });
  const profileOf = (d: Design) => profiles.find((p) => p.id === d.profileId);
  const hasReadyLayout = profiles.some((p) => p.status === "active" && profileReuseReady(p));
  const recent = useMemo(() => [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 10), [list]);

  // Most-used layouts first (by number of projects), then the newest ready ones.
  const quick = useMemo(() => {
    return mostUsedLayouts(profiles.filter((p) => p.status === "active" && !designBlocker(p)), list);
  }, [profiles, list]);
  const readyLayouts = useMemo(() => profiles.filter((p) => p.status === "active" && !designBlocker(p)), [profiles]);
  const allTemplates = useShowcaseTemplates();
  // Home shows the newest templates first.
  const templates = useMemo(() => newestFirst(allTemplates), [allTemplates]);
  const show = useShowcaseLayout(quick.length ? [quick[0], ...readyLayouts.filter((p) => p.id !== quick[0].id)] : readyLayouts);
  const startTpl = useStartTemplate(list, setError, quick.length ? [quick[0], ...readyLayouts.filter((p) => p.id !== quick[0].id)] : readyLayouts);
  // The newest templates, newest first.
  const featured = useMemo(() => templates.filter((t) => t.layers.length || t.snapshot || t.cloud?.thumbUrl).slice(0, 40), [templates]);

  async function quickStart(p: GarmentProfile) {
    try {
      const d = await startDesign(p, list);
      navigate(`/designs/${d.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <SheetHeader
        size="lg"
        title="What will you design today?"
        tabs={[
          { to: "/", label: "Home", icon: <HomeIcon aria-hidden="true" />, current: true },
          { to: "/templates", label: "Templates", icon: <LayoutGrid aria-hidden="true" />, current: false },
        ]}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search your projects",
          onSubmit: (q) => navigate(q.trim() ? `/designs?q=${encodeURIComponent(q.trim())}` : "/designs"),
        }}
      >
        <div className="kinds" role="list" aria-label="Start a project">
          <button type="button" role="listitem" className="kind" onClick={() => navigate("/templates")}>
            <span className="kind-icon tone-a">
              <LayoutGrid aria-hidden="true" />
            </span>
            <span className="kind-label">Templates</span>
          </button>
          <span className="kinds-sep" aria-hidden="true" />
          {quick.slice(0, 7).map((p) => (
            <button key={p.id} type="button" role="listitem" className="kind" onClick={() => void quickStart(p)} title={`New blank project on ${p.name || "Untitled layout"}`}>
              <span className="kind-icon garment">
                <GarmentThumb profile={p} width={84} height={56} />
              </span>
              <span className="kind-label">{p.name || "Untitled layout"}</span>
            </button>
          ))}
          <button type="button" role="listitem" className="kind" onClick={() => navigate("/layouts/new")}>
            <span className="kind-icon tone-b">
              <Shirt aria-hidden="true" />
            </span>
            <span className="kind-label">New layout</span>
          </button>
          {hasReadyLayout ? (
            <button type="button" role="listitem" className="kind" onClick={() => navigate("/orders/new", { state: { background: location } })}>
              <span className="kind-icon tone-c">
                <ClipboardList aria-hidden="true" />
              </span>
              <span className="kind-label">New order</span>
            </button>
          ) : null}
          <button type="button" role="listitem" className="kind" onClick={() => create.open()}>
            <span className="kind-icon tone-d">
              <MoreHorizontal aria-hidden="true" />
            </span>
            <span className="kind-label">More</span>
          </button>
        </div>
      </SheetHeader>

      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}


      {!quick.length && designs !== null ? (
        <div className="home-first card">
          <strong>Set up your first layout</strong>
          <span>A layout is a garment's parts, sizes and PNG presets. You set it up once; every project and order reuses it.</span>
          <div className="home-first-actions">
            <button type="button" className="btn accent" onClick={() => navigate("/layouts/new")}>
              <Plus aria-hidden="true" /> New layout
            </button>
            <button type="button" className="btn" onClick={() => navigate("/layouts#layout-library")}>
              Browse the library
            </button>
          </div>
        </div>
      ) : null}

      {designs === null ? (
        <SheetSection title="Recently opened">
          <div className="pj-grid" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="pj-card">
                <span className="garment-thumb" data-state="loading" />
              </div>
            ))}
          </div>
        </SheetSection>
      ) : recent.length ? (
        <SheetSection
          title="Recently opened"
          action={
            <Link to="/designs" className="see-all">
              See all <ArrowRight aria-hidden="true" />
            </Link>
          }
        >
          <div className="pj-grid" role="list" aria-label="Recent projects">
            {recent.map((d) => (
              <ProjectCard key={d.id} design={d} profile={profileOf(d)} orders={orders.filter((o) => o.designId === d.id).length} actions={actions} />
            ))}
          </div>
        </SheetSection>
      ) : quick.length ? (
        <SheetSection title="Recently opened">
          <div className="empty-state compact">
            <p>Your projects show up here. Start one from a template or a blank layout above.</p>
          </div>
        </SheetSection>
      ) : null}

      {featured.length ? (
        <SheetSection
          title={show.profile ? `Templates on your ${show.profile.name || "layout"}` : "Templates to start from"}
          action={
            <Link to="/templates" className="see-all">
              See all <ArrowRight aria-hidden="true" />
            </Link>
          }
        >
          <div className="tgrid" role="list" aria-label="Templates">
            {featured.map((t) => (
              <TemplateCard key={t.id} t={t} profile={show.profile} aspects={show.aspects} starter={startTpl} />
            ))}
          </div>
        </SheetSection>
      ) : null}

      {dialogs}
      {startTpl.dialog}
    </>
  );
}
