import { useEffect, useMemo, useState } from "react";
import { CloudUpload, Eye, EyeOff, LayoutTemplate, RefreshCw, Search, Shapes, Grid3x3, Wallpaper } from "lucide-react";
import { Banner, EmptyState, PageHeader, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { plural } from "../lib/format";
import { importedLibrary, useLibraryVersion } from "../studio/importedLibrary";
import { useTemplates } from "../studio/templates";
import { syncCloudLibrary, startCloudLibrary, useCloudLibrary } from "../studio/cloudLibrary";
import { publishPlan, publishRows, type PublishRow, type PublishState } from "../studio/publishList";
import { assetThumb, templateThumb } from "../studio/publishThumbs";
import { ElementThumb } from "../studio/editor/ElementThumb";
import { TemplateThumb } from "../studio/editor/TemplateBrowser";
import { libraryBackground, libraryElement, libraryPattern, type BackgroundDef, type PatternDef, type ShapeDef } from "@shared/elements";
import type { CloudItemType, LibrarySnapshot } from "@shared/libraryCloud";
import type { DesignLayer } from "@shared/design";

/**
 * Template admin: put what you make online. Everything saved from Import designs, the uploaded assets and original
 * designs in this version of the app, and what the terminal queued; publish a selection (assets first, then
 * templates), or hide an item from new use. Subscribers get new items at their next sync, without an app update.
 */

type Filter = PublishState | "queued";
type KindFilter = "all" | "element" | "background" | "pattern" | "template";

const KIND_LABEL: Record<PublishRow["kind"], string> = { element: "Element", background: "Background", pattern: "Pattern", template: "Template" };
const KINDS: { id: KindFilter; label: string; icon?: typeof Shapes }[] = [
  { id: "all", label: "All" },
  { id: "element", label: "Elements", icon: Shapes },
  { id: "background", label: "Backgrounds", icon: Wallpaper },
  { id: "pattern", label: "Patterns", icon: Grid3x3 },
  { id: "template", label: "Templates", icon: LayoutTemplate },
];
const SOURCE_LABEL: Record<PublishRow["source"], string> = { imported: "Imports", "built-in": "Built into the app", original: "Original design" };

function previewLayer(r: PublishRow): DesignLayer | null {
  if (!r.asset) return null;
  if (r.kind === "element") return libraryElement(r.asset.def as ShapeDef, 1);
  if (r.kind === "background") return libraryBackground(r.asset.def as BackgroundDef);
  return { ...libraryPattern(r.asset.def as PatternDef, "#1c1917"), opacity: 0.75 };
}

interface Progress {
  done: number;
  total: number;
  current: string;
  failed: { label: string; reason: string }[];
}

export function PublishLibraryPage() {
  const { canManage } = useTemplates();
  const { toast } = useFeedback();
  useLibraryVersion();
  const cloud = useCloudLibrary();
  const [snap, setSnap] = useState<LibrarySnapshot | null>(null);
  const [outbox, setOutbox] = useState<{ type: CloudItemType; id: string }[]>([]);
  const [filter, setFilter] = useState<Filter>("new");
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");

  async function refresh(sync: boolean) {
    setError("");
    try {
      if (sync) await syncCloudLibrary();
      setSnap(await api().library.catalog());
      setOutbox(await api().library.outbox());
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void startCloudLibrary().then(() => refresh(false));
  }, []);

  const rows = useMemo(() => (snap ? publishRows(snap.catalog, importedLibrary(), outbox) : []), [snap, outbox, cloud.assets]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = (f: Filter) => rows.filter((r) => (f === "queued" ? r.queued : r.state === f)).length;
  const shown = rows.filter(
    (r) =>
      (filter === "queued" ? r.queued : r.state === filter) &&
      (kind === "all" || r.kind === kind) &&
      `${r.label} ${r.group} ${r.id}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const allShown = shown.length > 0 && shown.every((r) => selected.has(r.key));
  const pickedRows = rows.filter((r) => selected.has(r.key));
  // Rows (each with a drawn preview) arrive a page at a time; select-all still covers every row shown.
  const paged = usePagedList(shown, 40, [filter, kind, query]);

  if (!canManage) {
    return (
      <>
        <PageHeader title="Library" />
        <EmptyState icon={CloudUpload} title="Only the template admin publishes">
          Sign in with the template admin account to put designs and assets online.
        </EmptyState>
      </>
    );
  }

  function toggle(key: string, on: boolean) {
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  async function publish() {
    const plan = publishPlan(rows, selected);
    if (plan.missing.length) {
      setError(`Some templates use assets that aren't on this computer: ${plan.missing.slice(0, 6).join(", ")}. Import them, or leave those templates out.`);
      return;
    }
    const failed: Progress["failed"] = [];
    const done: { type: CloudItemType; id: string }[] = [];
    const failedAssets = new Set<string>();
    let stopped = "";
    setError("");
    for (const [i, r] of plan.order.entries()) {
      if (stopped) {
        failed.push({ label: r.label, reason: "Not tried: publishing stopped." });
        continue;
      }
      setProgress({ done: i, total: plan.order.length, current: r.label, failed });
      try {
        if (r.asset && r.kind !== "template") {
          await api().library.publishAsset({
            kind: r.kind,
            id: r.id,
            label: r.label,
            group: r.group,
            tags: r.asset.tags,
            payload: r.asset.payload,
            thumb: assetThumb(r.kind, r.asset.def),
            creature: r.creature,
            sourceDesign: r.asset.sourceDesign,
          });
        } else if (r.template) {
          const blocked = r.template.assetIds.filter((id) => failedAssets.has(id));
          if (blocked.length) throw new Error(`Its assets didn't publish: ${blocked.slice(0, 3).join(", ")}.`);
          await api().library.publishTemplate({ template: r.template.body, thumb: await templateThumb(r.template.body), assetIds: r.template.assetIds, ref: r.template.ref });
        }
        done.push({ type: r.type, id: r.id });
      } catch (e) {
        if (r.type === "asset") failedAssets.add(r.id);
        const reason = (e as Error).message;
        failed.push({ label: r.label, reason });
        // A used-up plan or a server that keeps refusing: stop, rather than fail every item after it.
        if (/monthly limit|Base44 is busy|Google Drive (isn.t connected|connection has expired|refused|sign-in failed)/i.test(reason)) stopped = reason;
      }
    }
    if (stopped) setError(`${stopped} Nothing after “${failed.find((f) => f.reason === stopped)?.label ?? ""}” was tried; select the rest and publish again later.`);
    setProgress({ done: plan.order.length, total: plan.order.length, current: "", failed });
    if (done.length) await api().library.clearOutbox(done).catch(() => undefined);
    setSelected(new Set());
    await refresh(false);
    await syncCloudLibrary();
    const extra = plan.added.length ? ` (with ${plural(plan.added.length, "asset")} its templates need)` : "";
    toast(failed.length ? `Published ${done.length} of ${plan.order.length}${extra}. ${plural(failed.length, "item")} didn't go online.` : `Published ${plural(done.length, "item")}${extra}. Subscribers get them at their next sync.`);
  }

  async function setHidden(r: PublishRow, hidden: boolean) {
    try {
      await api().library.hide(r.type, r.id, hidden);
      await refresh(false);
      toast(hidden ? `“${r.label}” is hidden from new use. Designs that use it keep working.` : `“${r.label}” is listed again.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const busy = !!progress && progress.done < progress.total;
  const FILTERS: { id: Filter; label: string }[] = [
    { id: "new", label: "Not online" },
    { id: "online", label: "Online" },
    { id: "hidden", label: "Hidden" },
    ...(outbox.length ? [{ id: "queued" as const, label: "Queued from the terminal" }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Library"
        description="Publish what you make so subscribers can download it. They get new items at their next sync, without an app update."
        actions={
          <button type="button" className="btn" onClick={() => void refresh(true)} disabled={cloud.syncing || busy}>
            <RefreshCw aria-hidden="true" className={cloud.syncing ? "spin" : undefined} /> Check online
          </button>
        }
      />
      {error ? (
        <Banner tone="error" title="Something didn't work" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {cloud.offline ? (
        <Banner tone="warn" title="You're offline">
          Showing the library as last synced. Publishing needs a connection.
        </Banner>
      ) : null}
      {outbox.length && filter !== "queued" ? (
        <Banner
          tone="info"
          title={`${plural(outbox.length, "item")} queued from the terminal`}
          actions={
            <button type="button" className="btn sm" onClick={() => {
              setFilter("queued");
              setSelected(new Set(rows.filter((r) => r.queued && r.state === "new").map((r) => r.key)));
            }}>
              Review and select them
            </button>
          }
        >
          Designs approved in the terminal wait here until you publish them.
        </Banner>
      ) : null}
      {progress ? (
        <div className={busy ? "pub-progress" : "pub-progress done"} role="status" aria-live="polite">
          <div className="pub-progress-bar" aria-hidden="true">
            <span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </div>
          <p>
            {busy ? `Publishing ${progress.done + 1} of ${progress.total}: ${progress.current}` : `Finished: ${progress.total - progress.failed.length} of ${progress.total} published.`}
          </p>
          {!busy && progress.failed.length ? (
            <ul className="pub-failed">
              {progress.failed.map((f, i) => (
                <li key={i}>
                  <strong>{f.label}</strong>: {f.reason}
                </li>
              ))}
            </ul>
          ) : null}
          {!busy ? (
            <button type="button" className="link-btn" onClick={() => setProgress(null)}>
              Close
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="pub-toolbar">
        <div className="seg" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? "on" : undefined} onClick={() => setFilter(f.id)}>
              {f.label} <span className="seg-count">{count(f.id)}</span>
            </button>
          ))}
        </div>
        <label className="pub-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search the library</span>
          <input type="search" placeholder="Search by name, category or id" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <div className="pub-kinds" role="group" aria-label="Type">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className={kind === k.id ? "chip on" : "chip"} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            {k.icon ? <k.icon aria-hidden="true" /> : null}
            {k.label}
          </button>
        ))}
      </div>

      {!snap ? (
        <p className="cv-hint" role="status">Loading the library…</p>
      ) : !shown.length ? (
        <EmptyState icon={CloudUpload} title={filter === "new" ? "Everything here is online" : "Nothing to show"} compact>
          {filter === "new" ? "New imports and designs show here until you publish them." : "Try another filter or search."}
        </EmptyState>
      ) : (
        <div className="table-wrap pub-table">
          <table>
            <thead>
              <tr>
                <th className="pub-check">
                  <input type="checkbox" aria-label={allShown ? "Clear the selection" : `Select all ${shown.length} shown`} checked={allShown} onChange={(e) => setSelected((s) => {
                    const next = new Set(s);
                    for (const r of shown) if (e.target.checked) next.add(r.key); else next.delete(r.key);
                    return next;
                  })} disabled={busy} />
                </th>
                <th>Preview</th>
                <th>Name</th>
                <th>Type</th>
                <th>Category</th>
                <th>From</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {paged.visible.map((r) => {
                const layer = previewLayer(r);
                return (
                  <tr key={r.key} className={selected.has(r.key) ? "on" : undefined}>
                    <td className="pub-check">
                      <input type="checkbox" aria-label={`Select ${r.label}`} checked={selected.has(r.key)} onChange={(e) => toggle(r.key, e.target.checked)} disabled={busy} />
                    </td>
                    <td>
                      {layer ? (
                        // On the panel tint, so white and pale artwork still shows.
                        <span className="pub-thumb">
                          <ElementThumb layer={layer} background={r.kind === "pattern" ? "#f5f5f4" : null} size={40} lazy />
                        </span>
                      ) : r.template ? (
                        <span className="pub-tpl">
                          <TemplateThumb t={r.template.body} role="front" />
                          <TemplateThumb t={r.template.body} role="back" />
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span className="pub-name">{r.label}</span>
                      <span className="pub-id mono">{r.id}</span>
                      {r.creature ? <span className="badge warn plain" title="Mascot or creature art: never used in original designs">Creature art</span> : null}
                    </td>
                    <td>{KIND_LABEL[r.kind]}</td>
                    <td>{r.group}</td>
                    <td>{r.source === "original" && r.template?.ref ? `Original ${r.template.ref}` : SOURCE_LABEL[r.source]}</td>
                    <td>
                      {r.state === "new" ? <span className="badge plain">Not online</span> : r.state === "hidden" ? <span className="badge warn">Hidden</span> : <span className="badge ok">Online · v{r.version}</span>}
                      {r.queued ? <span className="badge active plain">Queued</span> : null}
                    </td>
                    <td className="pub-act">
                      {r.state === "online" ? (
                        <button type="button" className="btn sm ghost" onClick={() => void setHidden(r, true)} disabled={busy} aria-label={`Hide ${r.label}`}>
                          <EyeOff aria-hidden="true" /> Hide
                        </button>
                      ) : r.state === "hidden" ? (
                        <button type="button" className="btn sm ghost" onClick={() => void setHidden(r, false)} disabled={busy} aria-label={`Show ${r.label} again`}>
                          <Eye aria-hidden="true" /> Show
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {paged.more}
        </div>
      )}

      {pickedRows.length ? (
        <div className="pub-bar" role="region" aria-label="Publish the selection">
          <span>
            {plural(pickedRows.length, "item")} selected
            {pickedRows.some((r) => r.state !== "new") ? " (online ones go up as a new version)" : ""}
          </span>
          <button type="button" className="btn ghost" onClick={() => setSelected(new Set())} disabled={busy}>
            Clear
          </button>
          <button type="button" className="btn accent" onClick={() => void publish()} disabled={busy || cloud.offline}>
            <CloudUpload aria-hidden="true" /> Publish {plural(pickedRows.length, "item")}
          </button>
        </div>
      ) : null}
    </>
  );
}
