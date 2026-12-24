import { type CSSProperties } from "react";
import { Clock, FileDown, Layers, Library, Loader2, Palette, Pencil, Ruler, Settings2, Shirt, Trash2, Type } from "lucide-react";
import type { GarmentProfile } from "@shared/types";
import { PROFILE_STEPS, profileReuseReady, stepStates, templateGuideReady } from "@shared/steps";
import { GarmentThumb } from "../GarmentThumb";
import { CardMenu } from "../projects/CardMenu";
import { plural, relativeTime } from "../../lib/format";
import { designBlocker } from "../../studio/startDesign";

export interface LayoutCardActions {
  open: (p: GarmentProfile) => void;
  newProject: (p: GarmentProfile) => void;
  guide: (p: GarmentProfile) => void;
  remove: (p: GarmentProfile) => void;
}

/** "S–3XL" from the enabled sizes in their order. */
function sizeRange(p: GarmentProfile): string {
  const on = p.sizes.filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  if (!on.length) return "No sizes";
  return on.length === 1 ? on[0].label : `${on[0].label}–${on[on.length - 1].label}`;
}

/**
 * A layout as a card, like a project card: the garment's parts are the picture. A ready layout offers
 * New project on hover; one still being set up shows how far it got and the next step instead.
 */
export function LayoutCard({
  profile: p,
  categories,
  projects,
  orders,
  guideBusy,
  actions,
}: {
  profile: GarmentProfile;
  categories: string[];
  projects: number;
  orders: number;
  guideBusy: boolean | "other";
  actions: LayoutCardActions;
}) {
  const ready = profileReuseReady(p);
  const canDesign = !designBlocker(p);
  const name = p.name || "Untitled layout";
  const states = stepStates(p);
  const done = PROFILE_STEPS.filter((s) => states[s.id] === "ready").length;
  const next = PROFILE_STEPS.find((s) => states[s.id] !== "ready");
  const sizes = p.sizes.filter((s) => s.enabled).length;
  const guideOk = templateGuideReady(p);

  return (
    <article className="pj-card lo-card" data-ready={ready || undefined} role="listitem">
      <div className="pj-pic">
        <button type="button" className="pj-open" onClick={() => actions.open(p)} aria-label={`Edit ${name}`}>
          {canDesign ? (
            <GarmentThumb profile={p} width={300} height={180} />
          ) : (
            <span className="lo-setup">
              <Shirt strokeWidth={1.25} aria-hidden="true" />
              <span className="lo-steps" aria-hidden="true">
                {PROFILE_STEPS.map((s) => (
                  <i key={s.id} data-state={states[s.id]} title={s.label} />
                ))}
              </span>
              <span className="lo-setup-text">
                {done} of {PROFILE_STEPS.length} steps done{next ? ` · Next: ${next.label}` : ""}
              </span>
            </span>
          )}
        </button>
        <span className={`lo-status ${ready ? "ok" : "warn"}`}>{ready ? "Ready" : "Needs setup"}</span>
        <div className="pj-hover">
          <CardMenu
            label={`More actions for ${name}`}
            items={[
              { label: "Edit layout", icon: Pencil, run: () => actions.open(p) },
              { label: "New project", icon: Palette, run: () => actions.newProject(p), disabled: !canDesign },
              {
                label: "Template Guide",
                icon: guideBusy === true ? Loader2 : FileDown,
                run: () => actions.guide(p),
                disabled: !!guideBusy || !guideOk,
                title: guideOk ? "A PSD with a group per part and a text layer per field" : "Finish parts, sizes, presets and layout first",
              },
              { label: "Delete layout", icon: Trash2, run: () => actions.remove(p), danger: true, split: true },
            ]}
          />
        </div>
        <div className="pj-bar">
          {canDesign ? (
            <>
              <button type="button" className="pj-bar-btn main" onClick={() => actions.newProject(p)}>
                <Palette aria-hidden="true" /> New project
              </button>
              <button type="button" className="pj-bar-btn" onClick={() => actions.open(p)} tabIndex={-1}>
                <Settings2 aria-hidden="true" /> Edit
              </button>
            </>
          ) : (
            <button type="button" className="pj-bar-btn main" onClick={() => actions.open(p)} tabIndex={-1}>
              <Settings2 aria-hidden="true" /> Finish setup
            </button>
          )}
        </div>
      </div>
      <div className="pj-text">
        <button type="button" className="pj-name" onClick={() => actions.open(p)} tabIndex={-1} title={name}>
          {name}
        </button>
        <span className="pj-garment" title={categories.join(", ") || undefined}>
          {p.catalogImport ? <Library aria-hidden="true" /> : <Shirt aria-hidden="true" />}
          <span>
            {categories.join(", ") || "No category"}
            {p.catalogImport ? " · from the library" : ""}
          </span>
        </span>
        <span className="lo-specs" style={{ "--n": 3 } as CSSProperties}>
          <span title={plural(p.parts.length, "part")}>
            <Layers aria-hidden="true" /> {plural(p.parts.length, "part")}
          </span>
          <span title={plural(sizes, "size")}>
            <Ruler aria-hidden="true" /> {sizeRange(p)}
          </span>
          <span title={plural(p.attributes.length, "print field")}>
            <Type aria-hidden="true" /> {plural(p.attributes.length, "field")}
          </span>
        </span>
        <span className="pj-foot">
          <span className="lo-use">
            {projects || orders ? (
              <>
                {plural(projects, "project")} · {plural(orders, "order")}
              </>
            ) : (
              "Not used yet"
            )}
          </span>
          <time dateTime={p.updatedAt} title={`Edited ${new Date(p.updatedAt).toLocaleString()}`}>
            <Clock aria-hidden="true" />
            {relativeTime(p.updatedAt)}
          </time>
        </span>
      </div>
    </article>
  );
}
