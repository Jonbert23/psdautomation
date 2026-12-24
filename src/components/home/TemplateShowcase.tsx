import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import type { Design } from "@shared/design";
import { type DesignTemplate, TEMPLATE_GROUPS } from "@shared/designTemplates";
import type { GarmentProfile } from "@shared/types";
import { FilterTabs } from "../FilterTabs";
import { GarmentThumb } from "../GarmentThumb";
import { usePaged } from "../LoadMore";
import { useTemplates } from "../../studio/templates";
import { useLibraryVersion } from "../../studio/importedLibrary";
import { useCloudLibrary } from "../../studio/cloudLibrary";
import { TemplateThumb } from "../../studio/editor/TemplateBrowser";
import { panelAspects } from "../../lib/garmentThumb";
import { startFromTemplate, templatePreview } from "../../lib/templateProject";
import { TemplateLayoutPicker } from "../templates/TemplateLayoutPicker";

const LAYOUT_KEY = "home-template-layout";

/** Every template the Templates panel lists, minus online ones that only exist as a name so far without a picture. */
export function useShowcaseTemplates(): DesignTemplate[] {
  const { list } = useTemplates();
  useLibraryVersion();
  useCloudLibrary();
  return useMemo(() => list.filter((t) => t.layers.length || t.snapshot || t.cloud?.thumbUrl), [list]);
}

/** The ready layout templates are shown on: the one picked last time, else the first given. */
export function useShowcaseLayout(ready: GarmentProfile[]) {
  const [id, setId] = useState(() => localStorage.getItem(LAYOUT_KEY) ?? "");
  const profile = ready.find((p) => p.id === id) ?? ready[0];
  const [aspects, setAspects] = useState<Record<string, number> | undefined>();
  useEffect(() => {
    if (!profile) return;
    let alive = true;
    setAspects(undefined);
    panelAspects(profile).then(
      (a) => alive && setAspects(a),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [profile?.id, profile?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (next: string) => {
    setId(next);
    localStorage.setItem(LAYOUT_KEY, next);
  };
  return { profile, aspects, pick };
}

/**
 * Starting a project from a template: first which layout it goes on (when there is more than one ready layout),
 * then the project is made and Studio opens. One at a time, with the chosen card showing it is busy.
 * Render `dialog` somewhere on the page.
 */
export function useStartTemplate(designs: readonly Design[], onError: (msg: string) => void, layouts: readonly GarmentProfile[] = []) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [picking, setPicking] = useState<DesignTemplate | null>(null);
  const [busyLayout, setBusyLayout] = useState("");

  async function make(profile: GarmentProfile, t: DesignTemplate) {
    setBusy(t.id);
    setBusyLayout(profile.id);
    try {
      const d = await startFromTemplate(profile, t, designs);
      setPicking(null);
      navigate(`/designs/${d.id}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "The project couldn't be started.");
      setBusy("");
      setBusyLayout("");
    }
  }

  /** `profile` is the layout the card is shown on; it goes first in the choice. */
  function start(profile: GarmentProfile | undefined, t: DesignTemplate) {
    if (busy) return;
    const choices = layouts.length ? layouts : profile ? [profile] : [];
    if (!choices.length) {
      onError("Set up a layout first. Templates go onto one of your layouts, so a project needs a finished layout.");
      return;
    }
    if (choices.length === 1) {
      void make(choices[0], t);
      return;
    }
    setPicking(t);
  }

  const ordered = (shownOn?: GarmentProfile) => (shownOn ? [shownOn, ...layouts.filter((p) => p.id !== shownOn.id)] : [...layouts]);
  const [shownOn, setShownOn] = useState<GarmentProfile | undefined>();
  const dialog = picking ? (
    <TemplateLayoutPicker
      t={picking}
      layouts={ordered(shownOn)}
      busy={busyLayout}
      onPick={(p) => void make(p, picking)}
      onClose={() => setPicking(null)}
    />
  ) : null;

  return {
    busy,
    dialog,
    start(profile: GarmentProfile | undefined, t: DesignTemplate) {
      setShownOn(profile);
      start(profile, t);
    },
  };
}

/** Fitted template designs, kept per template and layout so scrolling back (or another page) doesn't redo them. */
const previews = new WeakMap<DesignTemplate, Map<string, Design>>();
/** Fitting a template takes tens of milliseconds, so they are fitted one at a time with the page getting turns between. */
let fitting = Promise.resolve();
function fitLater(profile: GarmentProfile, t: DesignTemplate, aspects: Record<string, number>): Promise<Design> {
  const key = `${profile.id}:${profile.updatedAt}:${Object.values(aspects).join(",")}`;
  const hit = previews.get(t)?.get(key);
  if (hit) return Promise.resolve(hit);
  const job = fitting.then(async () => {
    await new Promise((r) => setTimeout(r, 0));
    const again = previews.get(t)?.get(key);
    if (again) return again;
    const d = templatePreview(profile, t, aspects);
    if (!previews.has(t)) previews.set(t, new Map());
    previews.get(t)!.set(key, d);
    return d;
  });
  fitting = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

/** True once the element is near the screen (and stays true). */
function useNear<T extends Element>() {
  const [el, setEl] = useState<T | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, near]);
  return { ref: setEl, near };
}

/**
 * One template drawn on the layout (or on a plain panel when there is no layout yet). The template is fitted to
 * the layout only once the card nears the screen, one card at a time, so long lists don't freeze the page.
 */
export function TemplatePicture({ t, profile, aspects, width, height }: { t: DesignTemplate; profile?: GarmentProfile; aspects?: Record<string, number>; width: number; height: number }) {
  const { ref, near } = useNear<HTMLSpanElement>();
  const [preview, setPreview] = useState<Design | null>(null);
  const drawable = Boolean(profile && aspects && (t.layers.length || t.snapshot));
  useEffect(() => {
    setPreview(null);
    if (!near || !drawable || !profile || !aspects) return;
    let alive = true;
    fitLater(profile, t, aspects).then(
      (d) => alive && setPreview(d),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [near, drawable, profile, aspects, t]);
  if (t.cloud && !t.cloud.ready && t.cloud.thumbUrl) return <CloudPicture src={t.cloud.thumbUrl} />;
  if (!profile) return <TemplateThumb t={t} role="front" />;
  if (!preview) return <span ref={ref} className="garment-thumb" data-state="loading" style={{ width, height }} />;
  return <GarmentThumb profile={profile} design={preview} width={width} height={height} />;
}

/** An online template's picture: fetched only when it nears the screen, with a shimmer until it arrives. */
function CloudPicture({ src }: { src: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <span className="tpl-pic-cloud" data-state={state}>
      <img
        className="tpl-pic-img"
        src={src}
        alt=""
        draggable={false}
        loading="lazy"
        decoding="async"
        onLoad={() => setState("ready")}
        onError={() => setState("failed")}
      />
    </span>
  );
}

function Swatches({ colors }: { colors: readonly string[] }) {
  return (
    <span className="tpl-swatches" aria-hidden="true">
      {colors.slice(0, 4).map((c, i) => (
        <i key={i} style={{ background: c }} />
      ))}
    </span>
  );
}

/**
 * The template gallery on Home: every template drawn on the shop's own layout, grouped like the Templates panel.
 * Clicking one makes a project from it and opens Studio, so a finished look is one click away.
 */
export function TemplateShowcase({
  templates,
  ready,
  layout,
  starter,
}: {
  templates: DesignTemplate[];
  ready: GarmentProfile[];
  layout: ReturnType<typeof useShowcaseLayout>;
  starter: ReturnType<typeof useStartTemplate>;
}) {
  const { profile, aspects, pick } = layout;
  const { busy, start } = starter;
  const [group, setGroup] = useState("all");

  const groups = useMemo(() => {
    const used = new Set(templates.map((t) => t.group));
    const ordered = [...TEMPLATE_GROUPS.filter((g) => used.has(g)), ...[...used].filter((g) => !TEMPLATE_GROUPS.includes(g))];
    return ordered.map((g) => ({ id: g, count: templates.filter((t) => t.group === g).length }));
  }, [templates]);
  const shown = group === "all" ? templates : templates.filter((t) => t.group === group);
  const [count, setCount] = usePaged(10, [group, profile?.id]);
  const visible = shown.slice(0, count);

  if (!templates.length) return null;

  return (
    <section className="home-section tpl-show" aria-labelledby="home-templates">
      <div className="section-head">
        <div>
          <h2 id="home-templates">Start from a template</h2>
          <p className="muted">
            {profile ? (
              <>Every template is shown on your layout. Pick one and it opens in Studio as a new project, ready for names and numbers.</>
            ) : (
              <>Finished looks you can start from. Set up a layout and they show on your own garment.</>
            )}
          </p>
        </div>
        {ready.length > 1 && profile ? (
          <label className="tpl-show-on">
            <span>Shown on</span>
            <select className="select sm" value={profile.id} onChange={(e) => pick(e.target.value)}>
              {ready.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || "Untitled layout"}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {groups.length > 1 ? (
        <div className="tpl-chips">
          <FilterTabs
            value={group}
            onChange={setGroup}
            label="Template groups"
            items={[{ id: "all", label: "All", count: templates.length }, ...groups.map((g) => ({ id: g.id, label: g.id, count: g.count }))]}
          />
        </div>
      ) : null}

      <ul className="tpl-grid" aria-label={group === "all" ? "Templates" : `${group} templates`}>
        {visible.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="tpl-card"
              data-busy={busy === t.id || undefined}
              disabled={!!busy && busy !== t.id}
              onClick={() => void start(profile, t)}
              aria-label={`Start a project from ${t.name}`}
              style={{ "--tpl-base": t.colors[0] } as CSSProperties}
            >
              <span className="tpl-card-pic">
                <TemplatePicture t={t} profile={profile} aspects={aspects} width={260} height={190} />
                <span className="tpl-card-cta" aria-hidden="true">
                  {busy === t.id ? (
                    <>
                      <Loader2 className="spin" /> Starting…
                    </>
                  ) : (
                    "Use this template"
                  )}
                </span>
              </span>
              <span className="tpl-card-text">
                <span className="tpl-card-name">{t.name}</span>
                <Swatches colors={t.colors} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length > count ? (
        <div className="tpl-show-more">
          <button type="button" className="btn" onClick={() => setCount((c) => c + 10)}>
            Show more templates <span className="tpl-chip-count">{shown.length - count}</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
