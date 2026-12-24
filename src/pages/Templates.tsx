import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Home, LayoutGrid, Plus, Search, Shirt } from "lucide-react";
import type { Design } from "@shared/design";
import { TEMPLATE_GROUPS, findTemplates, type DesignTemplate } from "@shared/designTemplates";
import type { GarmentProfile } from "@shared/types";
import { Banner, EmptyState, PageLoading } from "../components/kit";
import { SheetHeader, SheetSection } from "../components/SheetHeader";
import { Carousel } from "../components/Carousel";
import { TemplateCard } from "../components/templates/TemplateCard";
import { TemplatePicture, useShowcaseLayout, useShowcaseTemplates, useStartTemplate } from "../components/home/TemplateShowcase";
import { usePaged } from "../components/LoadMore";
import { designBlocker } from "../studio/startDesign";
import { api } from "../lib/api";
import { mostUsedLayouts } from "../lib/projects";
import { plural } from "../lib/format";

/** Template groups in the order the Templates panel uses, then any others. */
function groupsOf(templates: DesignTemplate[]) {
  const used = new Set(templates.map((t) => t.group));
  return [...TEMPLATE_GROUPS.filter((g) => used.has(g)), ...[...used].filter((g) => !TEMPLATE_GROUPS.includes(g))];
}


/**
 * Templates, after Canva's Templates page: one search, style pills, style cards, then a row per style.
 * Every template is drawn on the shop's own layout; clicking one makes a project and opens Studio.
 */
export function TemplatesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const group = params.get("group") ?? "";
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [profiles, setProfiles] = useState<GarmentProfile[] | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api().profiles.list(), api().designs.list()])
      .then(([p, d]) => {
        setProfiles(p);
        setDesigns(d.filter((x) => !x.templateDraft));
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => setQuery(params.get("q") ?? ""), [params]);

  const templates = useShowcaseTemplates();
  const ready = useMemo(() => mostUsedLayouts((profiles ?? []).filter((p) => p.status === "active" && !designBlocker(p)), designs), [profiles, designs]);
  const layout = useShowcaseLayout(ready);
  const starter = useStartTemplate(designs, setError, ready);
  const groups = useMemo(() => groupsOf(templates), [templates]);

  const searching = query.trim().length > 0;
  const shown = useMemo(() => {
    return findTemplates(query, group || null, templates);
  }, [templates, group, query]);
  const [count, setCount] = usePaged(24, [group, query, layout.profile?.id]);

  function setGroup(g: string) {
    const next = new URLSearchParams(params);
    if (g) next.set("group", g);
    else next.delete("group");
    setParams(next);
  }

  const card = (t: DesignTemplate, w?: number) => <TemplateCard key={t.id} t={t} profile={layout.profile} aspects={layout.aspects} starter={starter} width={w} />;

  return (
    <>
      <SheetHeader
        size="lg"
        title={group ? group : "Templates for every kit"}
        tabs={[
          { to: "/", label: "Home", icon: <Home aria-hidden="true" />, current: false },
          { to: "/templates", label: "Templates", icon: <LayoutGrid aria-hidden="true" />, current: true },
        ]}
        search={{ value: query, onChange: setQuery, placeholder: `Search ${plural(templates.length, "template")}`, label: "Search templates" }}
      >
        <button type="button" className="cpill" aria-pressed={!group} onClick={() => setGroup("")}>
          All styles
        </button>
        {groups.slice(0, 8).map((g) => (
          <button key={g} type="button" className="cpill" aria-pressed={group === g} onClick={() => setGroup(group === g ? "" : g)}>
            {g}
          </button>
        ))}
      </SheetHeader>

      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}

      {profiles === null ? (
        <PageLoading label="Loading templates" />
      ) : (
        <>
          <div className="sheet-toolbar tpl-toolbar">
            {layout.profile ? (
              <label className="tb-sort" title="The layout templates are drawn on">
                <Shirt aria-hidden="true" />
                <span>Shown on</span>
                <select value={layout.profile.id} onChange={(e) => layout.pick(e.target.value)} aria-label="Show templates on layout">
                  {ready.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || "Untitled layout"}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <button type="button" className="btn sm" onClick={() => navigate("/layouts/new")}>
                <Plus aria-hidden="true" /> Set up a layout to use templates
              </button>
            )}
          </div>

          {searching || group ? (
            <SheetSection title={searching ? `${plural(shown.length, "template")} found` : `${plural(shown.length, "template")}`}>
              {shown.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="No templates match"
                  compact
                  actions={
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setQuery("");
                        setGroup("");
                      }}
                    >
                      Show all templates
                    </button>
                  }
                >
                  Try a colour, a sport or a style, like “navy”, “stripes” or “gradient”.
                </EmptyState>
              ) : (
                <>
                  <div className="tgrid" role="list">
                    {shown.slice(0, count).map((t) => card(t))}
                  </div>
                  {shown.length > count ? (
                    <div className="tpl-show-more">
                      <button type="button" className="btn" onClick={() => setCount((c) => c + 24)}>
                        Show more <span className="num">{shown.length - count}</span>
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </SheetSection>
          ) : (
            <>
              <SheetSection title="Explore styles">
                <div className="style-cards" role="list">
                  {groups.map((g, i) => {
                    const first = templates.find((t) => t.group === g && (t.layers.length || t.snapshot));
                    const n = templates.filter((t) => t.group === g).length;
                    return (
                      <button key={g} type="button" role="listitem" className="style-card" data-tone={i % 6} onClick={() => setGroup(g)}>
                        <span className="style-card-text">
                          <strong>{g}</strong>
                          <span>{plural(n, "template")}</span>
                        </span>
                        {first ? (
                          <span className="style-card-pic" aria-hidden="true">
                            <TemplatePicture t={first} profile={layout.profile} aspects={layout.aspects} width={120} height={80} />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </SheetSection>
              {groups.map((g) => {
                const row = templates.filter((t) => t.group === g);
                return (
                  <SheetSection
                    key={g}
                    title={g}
                    action={
                      row.length > 6 ? (
                        <button type="button" className="see-all" onClick={() => setGroup(g)}>
                          See all <ArrowRight aria-hidden="true" />
                        </button>
                      ) : undefined
                    }
                  >
                    <Carousel label={`${g} templates`} width={250} arrowTop="82px">
                      {row.slice(0, 14).map((t) => card(t, 250))}
                    </Carousel>
                  </SheetSection>
                );
              })}
            </>
          )}
        </>
      )}
      {starter.dialog}
    </>
  );
}
