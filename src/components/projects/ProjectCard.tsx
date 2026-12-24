import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Clock, Copy, MoreHorizontal, Pencil, PenLine, Shirt, Trash2 } from "lucide-react";
import { documentColors } from "@shared/designTemplates";
import type { Design } from "@shared/design";
import type { GarmentProfile } from "@shared/types";
import { plural, relativeTime } from "../../lib/format";
import { GarmentThumb } from "../GarmentThumb";
import { designTileGradient } from "../../lib/tileGradient";

export interface ProjectActions {
  open: (d: Design) => void;
  copy: (d: Design) => void;
  order: (d: Design) => void;
  rename: (d: Design) => void;
  remove: (d: Design) => void;
}

/** The ⋯ menu on a project: a small list anchored under its button. */
function MoreMenu({ design, actions, canOrder }: { design: Design; actions: ProjectActions; canOrder: boolean }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) {
        if (e instanceof KeyboardEvent) e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", close, true);
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>(".pj-menu button")?.focus());
    return () => {
      document.removeEventListener("pointerdown", close, true);
      document.removeEventListener("keydown", close, true);
    };
  }, [open]);
  const run = (fn: (d: Design) => void) => () => {
    setOpen(false);
    fn(design);
  };
  return (
    <div className="pj-more" ref={wrap}>
      <button
        type="button"
        className="pj-icon"
        aria-label={`More actions for ${design.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <MoreHorizontal aria-hidden="true" />
      </button>
      {open ? (
        <div className="pj-menu" role="menu" onClick={(e) => e.stopPropagation()}>
          <button type="button" role="menuitem" onClick={run(actions.copy)}>
            <Copy aria-hidden="true" /> Make a copy
          </button>
          <button type="button" role="menuitem" disabled={!canOrder} onClick={run(actions.order)}>
            <ClipboardList aria-hidden="true" /> Use in an order
          </button>
          <button type="button" role="menuitem" onClick={run(actions.rename)}>
            <Pencil aria-hidden="true" /> Rename
          </button>
          <hr />
          <button type="button" role="menuitem" className="danger" onClick={run(actions.remove)}>
            <Trash2 aria-hidden="true" /> Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The kit's main colours, most used first, as small dots. */
function KitColours({ design, max }: { design: Design; max: number }) {
  const colours = useMemo(() => documentColors(design).slice(0, max), [design, max]);
  if (!colours.length) return null;
  return (
    <span className="pj-colours" title={colours.join("  ")}>
      {colours.map((c) => (
        <i key={c} style={{ background: c }} />
      ))}
      <span className="sr-only">Colours: {colours.join(", ")}</span>
    </span>
  );
}

/**
 * A project as a card: the garment picture is the card. Hovering or focusing it brings up Open and Order;
 * underneath, the name (two lines before it cuts), the garment it's on, its colours, when it was edited and
 * how many orders use it. `feature` is the big first card on Home.
 */
export function ProjectCard({
  design,
  profile,
  orders,
  actions,
  size = "md",
}: {
  design: Design;
  profile: GarmentProfile | undefined;
  orders: number;
  actions: ProjectActions;
  size?: "md" | "lg" | "feature";
}) {
  const w = size === "feature" ? 620 : size === "lg" ? 300 : 260;
  const h = size === "feature" ? 380 : Math.round(w * 0.6);
  const edited = new Date(design.updatedAt);
  const layoutName = profile ? profile.name || "Untitled layout" : "";
  const tile = useMemo(() => designTileGradient(design), [design]);
  return (
    <article className="pj-card" data-size={size} role="listitem">
      <div className="pj-pic">
        <button type="button" className="pj-open" onClick={() => actions.open(design)} aria-label={`Open ${design.name} in Studio`}>
          <GarmentThumb profile={profile} design={design} width={w} height={h} style={tile} />
        </button>
        {orders ? (
          <span className="pj-flag" title={`Used in ${plural(orders, "order")}`}>
            <ClipboardList aria-hidden="true" /> {orders}
            <span className="sr-only"> {orders === 1 ? "order" : "orders"}</span>
          </span>
        ) : null}
        <div className="pj-hover">
          <button type="button" className="pj-icon" aria-label={`Make a copy of ${design.name}`} title="Make a copy" onClick={() => actions.copy(design)}>
            <Copy aria-hidden="true" />
          </button>
          <MoreMenu design={design} actions={actions} canOrder={Boolean(profile)} />
        </div>
        <div className="pj-bar">
          <button type="button" className="pj-bar-btn main" onClick={() => actions.open(design)} tabIndex={-1}>
            <PenLine aria-hidden="true" /> Open
          </button>
          <button type="button" className="pj-bar-btn" disabled={!profile} onClick={() => actions.order(design)} aria-label={`Use ${design.name} in an order`}>
            <ClipboardList aria-hidden="true" /> Order
          </button>
        </div>
      </div>
      <div className="pj-text">
        <button type="button" className="pj-name" onClick={() => actions.open(design)} tabIndex={-1} title={design.name}>
          {design.name}
        </button>
        <span className="pj-garment" title={layoutName || undefined}>
          {profile ? (
            <>
              <Shirt aria-hidden="true" />
              <span>{layoutName}</span>
            </>
          ) : (
            <span className="badge warn">Layout deleted</span>
          )}
        </span>
        <span className="pj-foot">
          <KitColours design={design} max={size === "feature" ? 6 : 4} />
          <time dateTime={design.updatedAt} title={`Edited ${edited.toLocaleString()}`}>
            <Clock aria-hidden="true" />
            {relativeTime(design.updatedAt)}
          </time>
        </span>
      </div>
    </article>
  );
}

/** One row of the list view. */
export function ProjectRow({ design, profile, orders, actions }: { design: Design; profile: GarmentProfile | undefined; orders: number; actions: ProjectActions }) {
  const tile = useMemo(() => designTileGradient(design), [design]);
  return (
    <div className="pj-row" role="row">
      <button type="button" className="pj-row-open" role="cell" onClick={() => actions.open(design)}>
        <GarmentThumb profile={profile} design={design} width={88} height={52} className="pj-row-thumb" style={tile} />
        <span className="pj-row-name">{design.name}</span>
      </button>
      <span role="cell" className="pj-row-cell">{profile ? profile.name || "Untitled layout" : <span className="badge warn">Layout deleted</span>}</span>
      <span role="cell" className="pj-row-cell mono">{orders ? plural(orders, "order") : "—"}</span>
      <span role="cell" className="pj-row-cell mono">{relativeTime(design.updatedAt)}</span>
      <span role="cell" className="pj-row-actions">
        <MoreMenu design={design} actions={actions} canOrder={Boolean(profile)} />
      </span>
    </div>
  );
}
