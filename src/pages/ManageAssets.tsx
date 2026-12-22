import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Check, Search, Shapes, Trash2, Undo2 } from "lucide-react";
import { Banner, EmptyState, PageHeader, useFeedback } from "../components/kit";
import { LoadMore } from "../components/LoadMore";
import { plural } from "../lib/format";
import { useTemplates } from "../studio/templates";
import { useLibraryVersion } from "../studio/importedLibrary";
import { startCloudLibrary, useCloudLibrary } from "../studio/cloudLibrary";
import { setAssetsDeleted, useDeletedAssets, useOnlineAssets } from "../studio/deletedAssets";
import { ElementThumb, fitBox } from "../studio/editor/ElementThumb";
import { CloudThumb } from "../studio/editor/cloudUse";
import { BACKGROUNDS, libraryBackground, libraryElement, libraryPattern, PATTERNS, SHAPES, type BackgroundDef, type PatternDef, type ShapeDef } from "@shared/elements";
import { DUPLICATE_SHAPE_IDS } from "@shared/duplicateShapes";
import { REF_SET_MEMBERS } from "@shared/esportsElements";
import { templateRefs } from "@shared/libraryCloud";
import type { DesignLayer } from "@shared/design";

/**
 * Template admin: delete elements, patterns and backgrounds from the library, one at a time or many at once, and bring
 * them back. Deleting only takes an asset out of the panels people pick from; templates and saved designs that use it
 * keep working, because its artwork stays in the app (and online, hidden).
 */

type Kind = "element" | "pattern" | "background";
type View = "library" | "deleted";

interface Row {
  id: string;
  label: string;
  group: string;
  kind: Kind;
  def: ShapeDef | PatternDef | BackgroundDef;
}

const KINDS: { id: Kind; label: string; one: string }[] = [
  { id: "element", label: "Elements", one: "element" },
  { id: "pattern", label: "Patterns", one: "pattern" },
  { id: "background", label: "Backgrounds", one: "background" },
];
const PAGE = 120;

function rowsOf(kind: Kind): Row[] {
  if (kind === "element") return SHAPES.filter((d) => !DUPLICATE_SHAPE_IDS.has(d.id) && !REF_SET_MEMBERS.has(d.id)).map((d) => ({ id: d.id, label: d.label, group: d.group, kind, def: d }));
  if (kind === "pattern") return PATTERNS.map((d) => ({ id: d.id, label: d.label, group: d.category, kind, def: d }));
  return BACKGROUNDS.map((d) => ({ id: d.id, label: d.label, group: d.group, kind, def: d }));
}

/** A jersey front panel is about this wide for its height; shapes without artwork are drawn for one. */
const PANEL_ASPECT = 0.8;

/** An element's own width ÷ height, so its thumbnail is never stretched. */
export function naturalRatio(def: ShapeDef): number {
  if (def.art && def.art.vw > 0 && def.art.vh > 0) return def.art.vw / def.art.vh;
  if (def.square) return 1;
  return def.box && def.box.h > 0 ? (def.box.w / def.box.h) * PANEL_ASPECT : 1;
}

function thumbLayer(r: Row): DesignLayer {
  // ElementThumb fits the layer by its w ÷ h (aspect 1 below), so give it the element's own proportions.
  if (r.kind === "element") return { ...libraryElement(r.def as ShapeDef, 1), ...fitBox(naturalRatio(r.def as ShapeDef)), rotation: 0 };
  if (r.kind === "background") {
    const art = (r.def as BackgroundDef).art;
    return { ...libraryBackground(r.def as BackgroundDef), ...fitBox(art.vh > 0 ? art.vw / art.vh : 1), rotation: 0 };
  }
  return { ...libraryPattern(r.def as PatternDef, "#1c1917"), opacity: 0.8 };
}

export function ManageAssetsPage() {
  const { canManage, list: templates } = useTemplates();
  const { confirm, toast } = useFeedback();
  const version = useLibraryVersion();
  const cloud = useCloudLibrary();
  const deleted = useDeletedAssets();
  const online = useOnlineAssets();
  const [kind, setKind] = useState<Kind>("element");
  const [view, setView] = useState<View>("library");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // The last tile clicked, for Shift-click ranges (a ref, so quick clicks see it at once).
  const anchor = useRef<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [retry, setRetry] = useState<{ ids: string[]; deleted: boolean } | null>(null);

  useEffect(() => {
    void startCloudLibrary();
  }, []);
  // A new list, filter or tab starts with nothing selected.
  useEffect(() => {
    setSelected(new Set());
    anchor.current = null;
    setLimit(PAGE);
  }, [kind, view, group, query]);

  const gone = useMemo(() => new Set([...deleted, ...online.hidden]), [deleted, online.hidden]);
  const all = useMemo(() => ({ element: rowsOf("element"), pattern: rowsOf("pattern"), background: rowsOf("background") }), [version, cloud.assets]); // eslint-disable-line react-hooks/exhaustive-deps
  const inView = all[kind].filter((r) => (view === "deleted") === gone.has(r.id));
  const groups = [...new Set(inView.map((r) => r.group))].sort();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = inView.filter((r) => (!group || r.group === group) && words.every((w) => `${r.label} ${r.group} ${r.id}`.toLowerCase().includes(w)));

  /** How many templates use each asset (so the admin sees deleting is safe for them). */
  const usedBy = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of templates) for (const id of templateRefs(t)) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [templates]);

  if (!canManage) {
    return (
      <>
        <PageHeader title="Assets" />
        <EmptyState icon={Shapes} title="Only the template admin manages assets">
          Sign in with the template admin account to delete or restore library assets.
        </EmptyState>
      </>
    );
  }

  /** Click toggles one; Shift-click selects the range from the last one clicked. */
  function pick(e: MouseEvent, id: string) {
    const from = e.shiftKey ? anchor.current : null;
    anchor.current = id;
    setSelected((s) => {
      const next = new Set(s);
      const ids = shown.map((r) => r.id);
      if (from && ids.includes(from)) {
        const [a, b] = [ids.indexOf(from), ids.indexOf(id)].sort((x, y) => x - y);
        for (const x of ids.slice(a, b + 1)) next.add(x);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function run(ids: string[], del: boolean) {
    setBusy(del ? "Deleting…" : "Restoring…");
    try {
      const r = await setAssetsDeleted(ids, del, online.ids, (done, total) => setBusy(`${del ? "Hiding" : "Showing"} online copies ${done + 1} of ${total}…`));
      setSelected(new Set());
      setRetry(r.failedOnline.length ? { ids: r.failedOnline, deleted: del } : null);
      const what = plural(ids.length, KINDS.find((k) => k.id === kind)!.one);
      toast(del ? `Deleted ${what}.` : `Restored ${what}.`, { label: "Undo", run: () => void run(ids, !del) });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function removeSelected() {
    const ids = [...selected];
    const inTemplates = ids.filter((id) => usedBy.has(id)).length;
    const onlineCount = ids.filter((id) => online.ids.has(id)).length;
    const what = plural(ids.length, KINDS.find((k) => k.id === kind)!.one);
    const ok = await confirm({
      title: `Delete ${what}?`,
      body: (
        <>
          {`They leave the panels people pick from${onlineCount ? `, here and for subscribers (${onlineCount} are online)` : " on this computer"}. `}
          {inTemplates ? `${plural(inTemplates, "of them is", "of them are")} used in templates; those templates keep working. ` : ""}
          You can bring them back from Deleted.
        </>
      ),
      confirmLabel: `Delete ${what}`,
      danger: true,
    });
    if (ok) await run(ids, true);
  }

  const countOf = (k: Kind) => all[k].filter((r) => (view === "deleted") === gone.has(r.id)).length;
  const deletedCount = all[kind].filter((r) => gone.has(r.id)).length;
  const allShown = shown.length > 0 && shown.every((r) => selected.has(r.id));

  return (
    <>
      <PageHeader title="Assets" description="Delete elements, patterns and backgrounds you no longer want people to pick. Templates that use them keep working." />
      {retry ? (
        <Banner
          tone="warn"
          title={`${plural(retry.ids.length, "online copy", "online copies")} didn't change`}
          actions={
            <button type="button" className="btn sm" disabled={!!busy} onClick={() => void run(retry.ids, retry.deleted)}>
              Try again
            </button>
          }
          onClose={() => setRetry(null)}
        >
          They are {retry.deleted ? "deleted" : "restored"} on this computer, but subscribers still {retry.deleted ? "see" : "miss"} them. Check the connection and try again.
        </Banner>
      ) : null}

      <div className="ma-toolbar">
        <div className="seg" role="group" aria-label="Asset type">
          {KINDS.map((k) => (
            <button key={k.id} type="button" className={kind === k.id ? "on" : undefined} aria-pressed={kind === k.id} onClick={() => { setKind(k.id); setGroup(""); }}>
              {k.label} <span className="seg-count">{countOf(k.id)}</span>
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Show">
          <button type="button" className={view === "library" ? "on" : undefined} aria-pressed={view === "library"} onClick={() => setView("library")}>
            In library
          </button>
          <button type="button" className={view === "deleted" ? "on" : undefined} aria-pressed={view === "deleted"} onClick={() => setView("deleted")}>
            Deleted <span className="seg-count">{deletedCount}</span>
          </button>
        </div>
      </div>
      <div className="ma-filters">
        <label className="pub-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search assets</span>
          <input type="search" placeholder="Search by name, category or id" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className="ma-group">
          <span className="sr-only">Category</span>
          <select className="input" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Every category</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        {shown.length ? (
          <label className="ma-all">
            <input
              type="checkbox"
              checked={allShown}
              onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((r) => r.id)) : new Set())}
            />
            Select all {shown.length}
          </label>
        ) : null}
      </div>

      {!shown.length ? (
        <EmptyState icon={view === "deleted" ? Undo2 : Shapes} title={view === "deleted" ? "Nothing deleted" : "Nothing matches"} compact>
          {view === "deleted" ? "Assets you delete wait here, so you can bring them back." : "Try another search or category."}
        </EmptyState>
      ) : (
        <>
          <p className="cv-hint" role="status">
            {plural(shown.length, KINDS.find((k) => k.id === kind)!.one)} · click to select, Shift-click to select a range
          </p>
          <ul className="ma-grid" aria-label={`${KINDS.find((k) => k.id === kind)!.label}${view === "deleted" ? ", deleted" : ""}`}>
            {shown.slice(0, limit).map((r) => {
              const on = selected.has(r.id);
              const uses = usedBy.get(r.id) ?? 0;
              return (
                <li key={r.id}>
                  <button type="button" className={on ? "ma-tile on" : "ma-tile"} aria-pressed={on} onClick={(e) => pick(e, r.id)} title={`${r.label} (${r.id})`}>
                    <span className="ma-check" aria-hidden="true">
                      {on ? <Check /> : null}
                    </span>
                    <span className="ma-thumb">
                      <CloudThumb id={r.id} cloud={r.def.cloud} size={88} background={r.kind === "pattern" ? "#f5f5f4" : null}>
                        <ElementThumb layer={thumbLayer(r)} background={r.kind === "pattern" ? "#f5f5f4" : null} size={88} aspect={1} lazy />
                      </CloudThumb>
                    </span>
                    <span className="ma-name">{r.label}</span>
                    <span className="ma-meta">
                      {r.group}
                      {uses ? <span className="ma-uses">{plural(uses, "template")}</span> : null}
                      {online.ids.has(r.id) ? <span className="ma-online">Online</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {/* The next page arrives as the end of the grid scrolls into view. */}
          <LoadMore hasMore={shown.length > limit} onMore={() => setLimit((l) => l + PAGE)} label={`Show ${Math.min(PAGE, shown.length - limit)} more`} />
        </>
      )}

      {selected.size ? (
        <div className="pub-bar" role="region" aria-label="Selected assets">
          <span>{busy ?? `${plural(selected.size, KINDS.find((k) => k.id === kind)!.one)} selected`}</span>
          <button type="button" className="btn ghost" onClick={() => setSelected(new Set())} disabled={!!busy}>
            Clear
          </button>
          {view === "library" ? (
            <button type="button" className="btn danger-solid" onClick={() => void removeSelected()} disabled={!!busy}>
              <Trash2 aria-hidden="true" /> Delete {selected.size}
            </button>
          ) : (
            <button type="button" className="btn accent" onClick={() => void run([...selected], false)} disabled={!!busy}>
              <Undo2 aria-hidden="true" /> Restore {selected.size}
            </button>
          )}
        </div>
      ) : null}
    </>
  );
}
