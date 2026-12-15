import { useState, type DragEvent, type MouseEvent, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronRight,
  Circle,
  CornerLeftDown,
  Eye,
  EyeOff,
  Folder,
  GripVertical,
  ImagePlus,
  Layers,
  Lock,
  MoreHorizontal,
  PanelRightClose,
  PenTool,
  Square,
  Type,
  Unlock,
} from "lucide-react";
import type { DesignLayer, ShapeLayer, TextLayer } from "@shared/design";
import { clipBases, groupMembers } from "@shared/layerOps";
import type { Editor } from "./types";

/** What a row shows: a text layer's words, anything else its name. */
function layerLabel(l: DesignLayer) {
  return l.kind === "text" ? (l as TextLayer).text || l.name : l.name;
}

function LayerIcon({ l }: { l: DesignLayer }) {
  if (l.kind === "text") return <Type aria-hidden="true" />;
  if (l.kind === "image") return <ImagePlus aria-hidden="true" />;
  if (l.kind === "vector") return <PenTool aria-hidden="true" />;
  return (l as ShapeLayer).shape === "ellipse" ? <Circle aria-hidden="true" /> : <Square aria-hidden="true" />;
}

const LAYER_DRAG = "application/x-shuzee-layer";

/** Inline rename: Enter or leaving the field saves, Esc cancels. */
function Rename({ value, label, onDone }: { value: string; label: string; onDone: (next: string | null) => void }) {
  return (
    <input
      className="layer-rename"
      aria-label={label}
      defaultValue={value}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => onDone(e.currentTarget.value.trim() || null)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onDone(null);
      }}
    />
  );
}

/**
 * The Layers panel, docked on the right as in Photoshop and Figma. Top first; groups fold; clipped layers sit
 * indented under their base. Right-click any row for the full menu; double-click a name to rename it.
 */
export function LayersDock({ ed, open, onToggle }: { ed: Editor; open: boolean; onToggle: () => void }) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; inFront: boolean } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  if (!open) {
    return (
      <section className="cv-card layers-card closed" aria-label="Layers">
        <div className="card-head">
          <h2>Layers</h2>
          <button type="button" className="icon-mini" onClick={onToggle} title="Show layers (F7)" aria-label="Show layers" aria-expanded={false}>
            <Layers aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  const part = ed.part;
  /** Layers title, then the parts as one scrollable row of tabs. */
  const layersHead = (
    <>
      <div className="card-head">
        <h2 id="layers-h">Layers</h2>
        <button type="button" className="icon-mini" onClick={onToggle} title="Hide layers (F7)" aria-label="Hide layers" aria-expanded={true}>
          <PanelRightClose aria-hidden="true" />
        </button>
      </div>
      {ed.parts.length ? (
        <div
          className="dock-parts"
          role="tablist"
          aria-label="Parts"
          // A mouse wheel scrolls the tabs sideways.
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const i = ed.parts.findIndex((p) => p.id === ed.sel?.partId);
            const next = ed.parts[(i + (e.key === "ArrowRight" ? 1 : ed.parts.length - 1)) % ed.parts.length];
            if (!next) return;
            e.preventDefault();
            ed.selectPart(next.id);
            const list = e.currentTarget;
            requestAnimationFrame(() => list.querySelector<HTMLElement>(".on")?.focus());
          }}
        >
          {ed.parts.map((p) => {
            const on = ed.sel?.partId === p.id;
            const n = ed.design.parts[p.id]?.layers.length ?? 0;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={on}
                tabIndex={on || (!ed.sel && p === ed.parts[0]) ? 0 : -1}
                className={on ? "on" : ""}
                title={`${p.name}: ${n} layer${n === 1 ? "" : "s"}`}
                ref={(el) => {
                  if (el && on) el.scrollIntoView({ block: "nearest", inline: "nearest" });
                }}
                onClick={() => ed.selectPart(p.id)}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
  if (!ed.sel || !part) {
    return (
      <aside className="cv-left" aria-label="Parts and layers">
        <section className="cv-card layers-card" aria-labelledby="layers-h">
          {layersHead}
          <p className="dock-empty">Pick a part above, or click one on the canvas, to see its layers.</p>
        </section>
      </aside>
    );
  }

  const order = part.layers;
  const bases = clipBases(order);
  const isBase = new Set(bases.filter((b) => b >= 0).map((b) => order[b].id));
  const layers = [...order].reverse();
  const selected = new Set(ed.selectedIds);
  const groups = new Map((part.groups ?? []).map((g) => [g.id, g]));

  const finish = () => {
    setDragId(null);
    setDrop(null);
  };
  const startDrag = (e: DragEvent, id: string) => {
    e.dataTransfer.setData(LAYER_DRAG, id);
    e.dataTransfer.effectAllowed = "move";
    setDragId(id);
  };
  /** A group row carries its group, a selected layer the whole selection. */
  const carried = (id: string) => (id.startsWith("group:") ? groupMembers(part, id.slice(6)) : selected.has(id) ? ed.selectedIds : [id]);
  /** Right-click: act on what's selected, selecting the row first when it isn't. */
  const menuFor = (e: MouseEvent, select: () => void, alreadySelected: boolean) => {
    e.preventDefault();
    if (!alreadySelected) select();
    ed.openMenu(e.clientX, e.clientY);
  };

  /** The ⋯ button: the same menu, opened under the button. */
  const moreFor = (e: MouseEvent, select: () => void, alreadySelected: boolean) => {
    if (!alreadySelected) select();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    ed.openMenu(r.left, r.bottom + 4);
  };

  const rows: ReactNode[] = [];
  let openGroup: string | undefined;
  layers.forEach((l, i) => {
    const g = l.groupId ? groups.get(l.groupId) : undefined;
    if (g && openGroup !== g.id) {
      openGroup = g.id;
      const members = groupMembers(part, g.id);
      const allOn = members.every((id) => selected.has(id));
      rows.push(
        <li
          key={`group:${g.id}`}
          className={["layer-group-row", allOn ? "on" : "", g.hidden ? "is-hidden" : "", g.locked ? "is-locked" : "", dragId === `group:${g.id}` ? "dragging" : ""].filter(Boolean).join(" ")}
          draggable={renaming !== `group:${g.id}`}
          onDragStart={(e) => startDrag(e, `group:${g.id}`)}
          onDragEnd={finish}
          onContextMenu={(e) => menuFor(e, () => ed.selectGroup(g.id), allOn)}
        >
          <button type="button" className="icon-mini fold" aria-expanded={!g.collapsed} aria-label={g.collapsed ? `Open ${g.name}` : `Fold ${g.name}`} onClick={() => ed.patchGroup(g.id, { collapsed: !g.collapsed })}>
            {g.collapsed ? <ChevronRight aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
          </button>
          {renaming === `group:${g.id}` ? (
            <Rename
              value={g.name}
              label="Group name"
              onDone={(name) => {
                if (name && name !== g.name) ed.patchGroup(g.id, { name });
                setRenaming(null);
              }}
            />
          ) : (
            <button type="button" className="layer-name" aria-pressed={allOn} title={`${g.name}: click to select, double-click to rename`} onClick={() => ed.selectGroup(g.id)} onDoubleClick={() => setRenaming(`group:${g.id}`)}>
              <Folder aria-hidden="true" />
              <span>{g.name}</span>
              <span className="layer-count">{members.length}</span>
            </button>
          )}
          <span className="row-toggles">
            <button type="button" className={g.hidden ? "icon-mini active" : "icon-mini"} aria-label={g.hidden ? `Show ${g.name}` : `Hide ${g.name}`} title={g.hidden ? "Show" : "Hide"} onClick={() => ed.patchGroup(g.id, { hidden: !g.hidden })}>
              {g.hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
            <button type="button" className={g.locked ? "icon-mini active" : "icon-mini"} aria-label={g.locked ? `Unlock ${g.name}` : `Lock ${g.name}`} title={g.locked ? "Unlock" : "Lock"} onClick={() => ed.patchGroup(g.id, { locked: !g.locked })}>
              {g.locked ? <Lock aria-hidden="true" /> : <Unlock aria-hidden="true" />}
            </button>
            <button type="button" className="icon-mini row-more" aria-label={`More for ${g.name}`} title="More" aria-haspopup="menu" onClick={(e) => moreFor(e, () => ed.selectGroup(g.id), allOn)}>
              <MoreHorizontal aria-hidden="true" />
            </button>
          </span>
        </li>,
      );
    }
    if (!g) openGroup = undefined;
    if (g?.collapsed) return;
    const clipped = bases[order.length - 1 - i] >= 0;
    const label = layerLabel(l);
    const canRename = l.kind !== "text";
    rows.push(
      <li
        key={l.id}
        className={[
          selected.has(l.id) ? "on" : "",
          g ? "in-group" : "",
          clipped ? "clipped" : "",
          g?.hidden || l.hidden ? "is-hidden" : "",
          l.locked ? "is-locked" : "",
          dragId === l.id ? "dragging" : "",
          drop?.id === l.id ? (drop.inFront ? "drop-above" : "drop-below") : "",
        ]
          .filter(Boolean)
          .join(" ")}
        draggable={renaming !== l.id}
        onDragStart={(e) => startDrag(e, l.id)}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(LAYER_DRAG)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const r = e.currentTarget.getBoundingClientRect();
          // The list is top first, so the upper half of a row means "in front of it".
          const inFront = e.clientY < r.top + r.height / 2;
          if (drop?.id !== l.id || drop.inFront !== inFront) setDrop({ id: l.id, inFront });
        }}
        onDrop={(e) => {
          const id = e.dataTransfer.getData(LAYER_DRAG);
          e.preventDefault();
          if (id && drop) {
            const ids = carried(id);
            if (!ids.includes(drop.id)) ed.moveLayers(ids, drop.id, drop.inFront);
          }
          finish();
        }}
        onDragEnd={finish}
        onContextMenu={(e) => menuFor(e, () => ed.selectLayer(l.id), selected.has(l.id))}
      >
        <span className="layer-grip" aria-hidden="true">
          <GripVertical />
        </span>
        {clipped ? (
          <span className="clip-mark" title="Clipped: shows only inside the layer below">
            <CornerLeftDown aria-hidden="true" />
          </span>
        ) : null}
        {renaming === l.id ? (
          <Rename
            value={l.name}
            label="Layer name"
            onDone={(name) => {
              if (name && name !== l.name) ed.patchLayer(l.id, { name });
              setRenaming(null);
            }}
          />
        ) : (
          <button
            type="button"
            className={isBase.has(l.id) ? "layer-name clip-base" : "layer-name"}
            aria-pressed={selected.has(l.id)}
            title={canRename ? `${label}: double-click to rename` : label}
            onClick={(e) => (e.shiftKey || e.metaKey || e.ctrlKey ? ed.toggleLayer(l.id) : ed.selectLayer(l.id))}
            onDoubleClick={() => canRename && setRenaming(l.id)}
          >
            <LayerIcon l={l} />
            <span>{label}</span>
          </button>
        )}
        <span className="row-toggles">
          <button type="button" className={l.hidden ? "icon-mini active" : "icon-mini"} aria-label={l.hidden ? `Show ${l.name}` : `Hide ${l.name}`} title={l.hidden ? "Show" : "Hide"} onClick={() => ed.patchLayer(l.id, { hidden: !l.hidden })}>
            {l.hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </button>
          <button type="button" className={l.locked ? "icon-mini active" : "icon-mini"} aria-label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`} title={l.locked ? "Unlock" : "Lock"} onClick={() => ed.patchLayer(l.id, { locked: !l.locked })}>
            {l.locked ? <Lock aria-hidden="true" /> : <Unlock aria-hidden="true" />}
          </button>
          <button type="button" className="icon-mini row-more" aria-label={`More for ${l.name}`} title="More" aria-haspopup="menu" onClick={(e) => moreFor(e, () => ed.selectLayer(l.id), selected.has(l.id))}>
            <MoreHorizontal aria-hidden="true" />
          </button>
        </span>
      </li>,
    );
  });

  return (
    <aside className="cv-left" aria-label="Parts and layers">
      <section className="cv-card layers-card" aria-labelledby="layers-h">
        {layersHead}
        {layers.length === 0 ? (
          <p className="dock-empty">Nothing on this part yet. Open Add on the left for templates, elements and text.</p>
        ) : (
          <ol className="layer-list" onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDrop(null)}>
            {rows}
          </ol>
        )}
        <p className="dock-foot">Right-click or ⋯ for group, clip, arrange and more.</p>
      </section>
    </aside>
  );
}
