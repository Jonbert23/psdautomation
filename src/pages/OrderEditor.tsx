import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  ClipboardPaste,
  Copy,
  FolderOpen,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
  XCircle,
} from "lucide-react";
import type { AutomationJob, GarmentProfile, OrderItem, ProductionOrder } from "@shared/types";
import { createId } from "@shared/ids";
import { emptyOrder, emptyOrderItem, normalizeOrder } from "@shared/orders";
import { BUILTIN_TOKENS } from "@shared/naming";
import { profileReadyForAutomation, validateOrder } from "@shared/validation";
import { profileReuseReady } from "@shared/steps";
import { Banner, Dialog, EmptyState, PageHeader, PageLoading, useFeedback } from "../components/kit";
import { api } from "../lib/api";
import { fileName, plural } from "../lib/format";
import { duplicateNames, parsePastedRows, pasteColumns, previewFileNames, rowIsBlank } from "../lib/orderTools";
import { useGuardedNavigate, useUnsavedChanges } from "../lib/unsaved";
import type { Design } from "@shared/design";
import { startDesign } from "../studio/startDesign";

type RunState =
  | { phase: "running"; startedAt: number; total: number; builtin: boolean; orderId?: string }
  | { phase: "done"; job: AutomationJob }
  | { phase: "error"; message: string };

function snapshot(o: ProductionOrder | null) {
  if (!o) return "";
  const { updatedAt: _u, status: _s, ...rest } = o;
  return JSON.stringify(rest);
}

export function OrderEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const guarded = useGuardedNavigate();
  const { confirm, toast } = useFeedback();
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [order, setOrder] = useState<ProductionOrder | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [run, setRun] = useState<RunState | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [lastJob, setLastJob] = useState<AutomationJob | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [source, setSource] = useState<"studio" | "psd" | null>(null);
  const namingRef = useRef<HTMLInputElement>(null);

  const profile = useMemo(() => profiles.find((p) => p.id === order?.profileId) ?? null, [profiles, order?.profileId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, designList] = await Promise.all([
          api().profiles.list().then((all) => all.filter((p) => p.status === "active")),
          api().designs.list().catch(() => [] as Design[]),
        ]);
        if (cancelled) return;
        setProfiles(list);
        setDesigns(designList);
        if (id) {
          const found = await api().orders.get(id);
          if (found) {
            const normal = normalizeOrder(found);
            setOrder(normal);
            setSaved(snapshot(normal));
            const jobs = await api().jobs.list();
            setLastJob(jobs.filter((j) => j.orderId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null);
          }
        } else {
          const usable = list.filter(profileReuseReady);
          const preferred = params.get("layout") || params.get("profile");
          const selected = usable.find((p) => p.id === preferred) ?? usable[0];
          if (selected) {
            const settings = await api().settings.get().catch(() => null);
            const fromDesign = params.get("design");
            const fresh = {
              ...emptyOrder(selected),
              outputFolder: settings?.lastOutputFolder ?? "",
              // Opened from Studio's "Use in an order": start with that design picked.
              designId: fromDesign && selected.id === preferred ? fromDesign : undefined,
            };
            setOrder(fresh);
            setSaved(snapshot(fresh));
          }
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, params]);

  const dirty = Boolean(order) && snapshot(order) !== saved;
  useUnsavedChanges(dirty && run?.phase !== "running");

  const patch = useCallback((next: Partial<ProductionOrder>) => setOrder((o) => (o ? { ...o, ...next } : o)), []);

  const patchRow = useCallback(
    (rowId: string, next: Partial<OrderItem>) =>
      setOrder((o) => (o ? { ...o, items: o.items.map((row) => (row.id === rowId ? { ...row, ...next } : row)) } : o)),
    [],
  );

  const setAttr = useCallback(
    (rowId: string, attrId: string, value: string | number | boolean | null) =>
      setOrder((o) =>
        o
          ? {
              ...o,
              items: o.items.map((row) =>
                row.id === rowId ? { ...row, attributeValues: { ...row.attributeValues, [attrId]: value } } : row,
              ),
            }
          : o,
      ),
    [],
  );

  async function changeLayout(profileId: string) {
    const next = profiles.find((p) => p.id === profileId);
    if (!next || !order || !profile) return;
    const hasData = order.items.some((row) => !rowIsBlank(row, profile));
    if (hasData) {
      const ok = await confirm({
        title: `Switch to “${next.name || "Untitled"}”?`,
        body: `This layout has different fields and sizes, so the ${plural(order.items.length, "row")} you typed will be cleared. The design file, output folder and file name settings are kept.`,
        confirmLabel: "Switch and clear rows",
        danger: true,
      });
      if (!ok) return;
    }
    setOrder({
      ...emptyOrder(next),
      id: order.id,
      name: order.name,
      customerName: order.customerName,
      notes: order.notes,
      designTemplatePath: order.designTemplatePath,
      // A Studio design belongs to one layout, so it can't follow the order to another.
      designId: undefined,
      outputFolder: order.outputFolder,
      exportFormats: order.exportFormats,
      namingTemplate: order.namingTemplate,
      createdAt: order.createdAt,
    });
  }

  async function browseDesign() {
    const file = await api().dialogs.openFile({
      title: "Choose the design file for this order",
      filters: [{ name: "Photoshop document", extensions: ["psd", "psb"] }],
    });
    if (file) patch({ designTemplatePath: file });
  }

  async function browseOutput() {
    const folder = await api().dialogs.openFolder("Where should the finished files go?");
    if (folder) patch({ outputFolder: folder });
  }

  async function save(quiet = false): Promise<ProductionOrder | null> {
    if (!order) return null;
    setError("");
    setSaving(true);
    try {
      const result = normalizeOrder(await api().orders.save(order));
      setOrder(result);
      setSaved(snapshot(result));
      if (order.outputFolder) void api().settings.update({ lastOutputFolder: order.outputFolder }).catch(() => undefined);
      if (!id) navigate(`/orders/${result.id}`, { replace: true });
      if (!quiet) toast("Order saved.");
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!saving && run?.phase !== "running") void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function startRun() {
    if (!order || !profile) return;
    setShowErrors(true);
    const ready = profileReadyForAutomation(profile);
    const check = validateOrder(order, profile);
    if (!ready.ok || !check.ok) {
      document.querySelector(".order-side")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const total = order.items.reduce((sum, r) => sum + Math.max(1, r.quantity || 1), 0);
    setRun({ phase: "running", startedAt: Date.now(), total, builtin: Boolean(order.designId) });
    try {
      const savedOrder = normalizeOrder(await api().orders.save({ ...order, status: "queued" }));
      setOrder(savedOrder);
      setSaved(snapshot(savedOrder));
      if (!id) navigate(`/orders/${savedOrder.id}`, { replace: true });
      setRun((r) => (r?.phase === "running" ? { ...r, orderId: savedOrder.id } : r));
      void api().settings.update({ lastOutputFolder: savedOrder.outputFolder }).catch(() => undefined);
      const job = await api().jobs.runOrder(savedOrder.id);
      setLastJob(job);
      setRun({ phase: "done", job });
      const updated = await api().orders.get(savedOrder.id);
      if (updated) {
        const normal = normalizeOrder(updated);
        setOrder(normal);
        setSaved(snapshot(normal));
      }
    } catch (e) {
      setRun({ phase: "error", message: (e as Error).message });
    }
  }

  if (!loaded) return <PageLoading label="Loading order" />;

  if (!order) {
    return (
      <>
        <PageHeader title={id ? "Order not found" : "New order"} back={{ label: "Orders", onClick: () => navigate("/orders") }} />
        {error ? <Banner tone="error">{error}</Banner> : null}
        <EmptyState
          title={id ? "This order no longer exists" : "Finish a layout first"}
          actions={
            <button className="btn primary" type="button" onClick={() => navigate(id ? "/orders" : profiles.length ? "/layouts" : "/layouts/new")}>
              {id ? "Back to orders" : profiles.length ? "Open layouts" : "Create a layout"}
            </button>
          }
        >
          {id
            ? "It may have been deleted, or the workspace was restored from a backup."
            : "Orders are built from a layout that has its parts, sizes and PNG presets in place."}
        </EmptyState>
      </>
    );
  }

  const attrs = [...(profile?.attributes ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const sizes = [...(profile?.sizes ?? [])].filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  const layoutCheck = profile ? profileReadyForAutomation(profile) : null;
  const issues = profile ? validateOrder(order, profile).issues : [];
  const issueAt = (path: string) => issues.find((i) => i.path === path);
  const rowIssue = (index: number, key: string) => (showErrors ? issues.find((i) => i.path === `items.${index}.${key}`) : undefined);
  const names = profile ? previewFileNames(order, profile) : [];
  const collisions = duplicateNames(names);
  const totalPieces = order.items.reduce((sum, r) => sum + Math.max(1, r.quantity || 1), 0);
  const running = run?.phase === "running";
  const fieldErr = (path: string) => (showErrors ? issueAt(path) : undefined);
  const layoutDesigns = designs.filter((d) => d.profileId === order.profileId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const orderDesign = order.designId ? designs.find((d) => d.id === order.designId) : undefined;
  const designSource = source ?? (order.designId ? "studio" : order.designTemplatePath ? "psd" : layoutDesigns.length ? "studio" : "psd");

  const checklist: { ok: boolean; text: string }[] = [
    { ok: Boolean(layoutCheck?.ok), text: layoutCheck?.ok ? "Layout is complete" : layoutCheck?.issues[0]?.message ?? "Pick a layout" },
    { ok: !issueAt("name"), text: issueAt("name") ? "Give the order a name" : "Order has a name" },
    {
      ok: !issueAt("designTemplatePath") && (!order.designId || Boolean(orderDesign)),
      text: order.designId
        ? orderDesign
          ? `Studio design: ${orderDesign.name}`
          : "The chosen Studio design was deleted"
        : issueAt("designTemplatePath")
          ? "Pick a Studio design or a design file"
          : `Design file: ${fileName(order.designTemplatePath)}`,
    },
    { ok: !issueAt("outputFolder"), text: issueAt("outputFolder") ? "Pick an output folder" : "Output folder chosen" },
    { ok: !issueAt("exportFormats"), text: issueAt("exportFormats") ? "Tick at least one file type" : "File type chosen" },
    { ok: !issueAt("namingTemplate"), text: issueAt("namingTemplate")?.message ?? "File name pattern is valid" },
    {
      ok: !issues.some((i) => i.path === "items" || i.path.startsWith("items.")),
      text: (() => {
        const n = issues.filter((i) => i.path === "items" || i.path.startsWith("items.")).length;
        if (issueAt("items")) return "Add at least one row";
        return n ? `${plural(n, "problem")} in the rows` : `${plural(order.items.length, "row")} filled in`;
      })(),
    },
  ];
  const allOk = checklist.every((c) => c.ok);

  function insertToken(token: string) {
    if (!order) return;
    const input = namingRef.current;
    const value = order.namingTemplate;
    const at = input?.selectionStart ?? value.length;
    const sep = at > 0 && !/[_\-\s]$/.test(value.slice(0, at)) ? "_" : "";
    const next = `${value.slice(0, at)}${sep}{${token}}${value.slice(at)}`;
    patch({ namingTemplate: next });
    requestAnimationFrame(() => input?.focus());
  }

  return (
    <>
      <PageHeader
        back={{ label: "Orders", onClick: () => void guarded("/orders") }}
        title={order.name.trim() || (id ? "Untitled order" : "New order")}
        description={profile ? `Layout: ${profile.name || "Untitled"} · ${plural(order.items.length, "row")} · ${totalPieces} pcs` : undefined}
        actions={
          <>
            <span className="hint" aria-live="polite" style={{ alignSelf: "center" }}>
              {dirty ? "Unsaved changes" : id ? "All changes saved" : ""}
            </span>
            <button className="btn" type="button" disabled={saving || running || (!dirty && Boolean(id))} onClick={() => void save()} title="Save (Ctrl+S)">
              {saving ? <Loader2 className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
              Save
            </button>
            <button className="btn primary" type="button" disabled={running || !profile} onClick={() => void startRun()}>
              {running ? <Loader2 className="spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {order?.designId ? "Run" : "Run in Photoshop"}
            </button>
          </>
        }
      />
      {error ? (
        <Banner tone="error" title="Could not save the order" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {!profile ? (
        <Banner tone="warn" title="The layout for this order was deleted">
          Pick another layout below. The rows will be cleared because the fields and sizes differ.
        </Banner>
      ) : null}

      <div className="order-layout">
        <div>
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Order details</h2>
                <p>What to produce and where the files go.</p>
              </div>
            </div>
            <div className="card-body form-grid">
              <div className="field">
                <label htmlFor="order-name">Order name</label>
                <input
                  id="order-name"
                  className={fieldErr("name") ? "input invalid" : "input"}
                  value={order.name}
                  placeholder="e.g. Tigers FC home kit"
                  aria-invalid={Boolean(fieldErr("name"))}
                  onChange={(e) => patch({ name: e.target.value })}
                  autoFocus={!id}
                />
                {fieldErr("name") ? <span className="field-error">Give the order a name.</span> : null}
              </div>
              <div className="field">
                <label htmlFor="order-layout">Layout</label>
                <select
                  id="order-layout"
                  className="select"
                  value={profile ? order.profileId : ""}
                  onChange={(e) => void changeLayout(e.target.value)}
                  disabled={running}
                >
                  {!profile ? <option value="">Pick a layout</option> : null}
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id} disabled={!profileReuseReady(p)}>
                      {p.name || "Untitled"}
                      {profileReuseReady(p) ? "" : " (not finished)"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="order-customer">
                  Customer or team <span className="optional">(optional)</span>
                </label>
                <input id="order-customer" className="input" value={order.customerName} onChange={(e) => patch({ customerName: e.target.value })} />
              </div>
              <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="field-label" style={{ marginBottom: 6 }}>
                  Save as
                </legend>
                <div className="check-list">
                  {(
                    [
                      ["savePsd", "PSD"],
                      ["savePng", "PNG"],
                      ["saveJpg", "JPG"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="check-chip">
                      <input
                        type="checkbox"
                        checked={order.exportFormats[key]}
                        onChange={(e) => patch({ exportFormats: { ...order.exportFormats, [key]: e.target.checked } })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                {issueAt("exportFormats") ? <span className="field-error">Tick at least one file type.</span> : null}
              </fieldset>
              <div className="field span-2">
                <span className="field-label" id="order-design-source">Design</span>
                <div className="seg" role="radiogroup" aria-labelledby="order-design-source">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={designSource === "studio"}
                    className={designSource === "studio" ? "on" : ""}
                    onClick={() => {
                      setSource("studio");
                      if (!order.designId && layoutDesigns[0]) patch({ designId: layoutDesigns[0].id });
                    }}
                  >
                    Studio design
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={designSource === "psd"}
                    className={designSource === "psd" ? "on" : ""}
                    onClick={() => {
                      setSource("psd");
                      patch({ designId: undefined });
                    }}
                  >
                    Photoshop file
                  </button>
                </div>
              </div>
              {designSource === "studio" ? (
                <div className="field span-2">
                  <label htmlFor="order-studio-design">Studio design</label>
                  <div className="path-row">
                    <select
                      id="order-studio-design"
                      className={fieldErr("designTemplatePath") || (order.designId && !orderDesign) ? "input invalid" : "input"}
                      value={order.designId ?? ""}
                      onChange={(e) => patch({ designId: e.target.value || undefined })}
                    >
                      <option value="">{layoutDesigns.length ? "Choose a design" : "No designs for this layout yet"}</option>
                      {order.designId && !orderDesign ? <option value={order.designId}>Deleted design</option> : null}
                      {layoutDesigns.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    {orderDesign ? (
                      <button className="btn" type="button" onClick={() => void guarded(`/designs/${orderDesign.id}`)}>
                        Open in Studio
                      </button>
                    ) : profile ? (
                      <button
                        className="btn"
                        type="button"
                        onClick={async () => {
                          try {
                            const d = await startDesign(profile, designs);
                            void guarded(`/designs/${d.id}`);
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        New design
                      </button>
                    ) : null}
                  </div>
                  <span className={fieldErr("designTemplatePath") ? "field-error" : "hint"}>
                    Produced inside the app at the exact pixel sizes of the layout's presets. Photoshop is not needed.
                  </span>
                </div>
              ) : (
              <div className="field span-2">
                <label htmlFor="order-design">Design file</label>
                <div className="path-row">
                  <input
                    id="order-design"
                    className={fieldErr("designTemplatePath") ? "input mono invalid" : "input mono"}
                    value={order.designTemplatePath}
                    placeholder="C:\Designs\tigers-home.psd"
                    onChange={(e) => patch({ designTemplatePath: e.target.value })}
                  />
                  <button className="btn" type="button" onClick={() => void browseDesign()}>
                    Browse…
                  </button>
                </div>
                <span className={fieldErr("designTemplatePath") ? "field-error" : "hint"}>
                  The PSD or PSB with a layer or group for each part. It is opened read-only and never saved over.
                </span>
              </div>
              )}
              <div className="field span-2">
                <label htmlFor="order-output">Output folder</label>
                <div className="path-row">
                  <input
                    id="order-output"
                    className={fieldErr("outputFolder") ? "input mono invalid" : "input mono"}
                    value={order.outputFolder}
                    placeholder="C:\Production\Tigers"
                    onChange={(e) => patch({ outputFolder: e.target.value })}
                  />
                  <button className="btn" type="button" onClick={() => void browseOutput()}>
                    Browse…
                  </button>
                  {order.outputFolder ? (
                    <button
                      className="btn icon-btn"
                      type="button"
                      aria-label="Open output folder"
                      title="Open folder"
                      onClick={() => void api().system.openPath(order.outputFolder)}
                    >
                      <FolderOpen aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {fieldErr("outputFolder") ? <span className="field-error">Pick the folder where finished files are saved.</span> : null}
              </div>
              <div className="field span-2">
                <label htmlFor="order-naming">File name pattern</label>
                <input
                  ref={namingRef}
                  id="order-naming"
                  className={issueAt("namingTemplate") ? "input mono invalid" : "input mono"}
                  value={order.namingTemplate}
                  onChange={(e) => patch({ namingTemplate: e.target.value })}
                />
                <div className="token-row" aria-label="Insert a token">
                  {[...BUILTIN_TOKENS, ...attrs.map((a) => a.key)].map((t) => (
                    <button key={t} type="button" className="token" onClick={() => insertToken(t)}>
                      {`{${t}}`}
                    </button>
                  ))}
                </div>
                {issueAt("namingTemplate") ? <span className="field-error">{issueAt("namingTemplate")?.message}</span> : null}
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section-head">
              <h2>
                Rows <span className="muted num">({order.items.length})</span>
              </h2>
              <div className="btn-row">
                <button className="btn sm" type="button" disabled={!profile} onClick={() => setPasteOpen(true)}>
                  <ClipboardPaste aria-hidden="true" /> Paste rows…
                </button>
              </div>
            </div>
            {order.items.length === 0 ? (
              <EmptyState
                title="No rows yet"
                compact
                actions={
                  <>
                    <button className="btn primary" type="button" disabled={!profile} onClick={() => profile && patch({ items: [emptyOrderItem(profile)] })}>
                      <Plus aria-hidden="true" /> Add row
                    </button>
                    <button className="btn" type="button" disabled={!profile} onClick={() => setPasteOpen(true)}>
                      <ClipboardPaste aria-hidden="true" /> Paste from a spreadsheet
                    </button>
                  </>
                }
              >
                Each row is one garment design: a name, a number and a size, for example.
              </EmptyState>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="row-index">#</th>
                      {attrs.map((attr) => (
                        <th key={attr.id}>
                          {attr.displayName || attr.key}
                          {attr.required ? <span aria-hidden="true"> *</span> : null}
                        </th>
                      ))}
                      <th style={{ width: 110 }}>Size</th>
                      <th style={{ width: 84 }}>Qty</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((row, index) => {
                      const sizeErr = rowIssue(index, "sizeId");
                      const qtyErr = rowIssue(index, "quantity");
                      return (
                        <tr key={row.id}>
                          <td className="row-index">{index + 1}</td>
                          {attrs.map((attr) => {
                            const err = rowIssue(index, attr.key);
                            const value = row.attributeValues[attr.id];
                            const label = `${attr.displayName || attr.key}, row ${index + 1}`;
                            return (
                              <td key={attr.id}>
                                {attr.type === "checkbox" ? (
                                  <input type="checkbox" aria-label={label} checked={Boolean(value)} onChange={(e) => setAttr(row.id, attr.id, e.target.checked)} />
                                ) : attr.type === "select" ? (
                                  <select
                                    className={err ? "select invalid" : "select"}
                                    aria-label={label}
                                    aria-invalid={Boolean(err)}
                                    title={err?.message}
                                    value={value === null || value === undefined ? "" : String(value)}
                                    onChange={(e) => setAttr(row.id, attr.id, e.target.value)}
                                  >
                                    <option value="">—</option>
                                    {attr.options.map((o) => (
                                      <option key={o.value} value={o.value}>
                                        {o.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    className={err ? "input invalid" : "input"}
                                    aria-label={label}
                                    aria-invalid={Boolean(err)}
                                    title={err?.message}
                                    inputMode={attr.type === "number" ? "numeric" : undefined}
                                    value={value === null || value === undefined ? "" : String(value)}
                                    onChange={(e) => setAttr(row.id, attr.id, e.target.value)}
                                  />
                                )}
                              </td>
                            );
                          })}
                          <td>
                            <select
                              className={sizeErr ? "select invalid" : "select"}
                              aria-label={`Size, row ${index + 1}`}
                              aria-invalid={Boolean(sizeErr)}
                              value={row.sizeId}
                              onChange={(e) => patchRow(row.id, { sizeId: e.target.value })}
                            >
                              {!sizes.some((s) => s.id === row.sizeId) ? <option value={row.sizeId}>Pick a size</option> : null}
                              {sizes.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              className={qtyErr ? "input num invalid" : "input num"}
                              aria-label={`Quantity, row ${index + 1}`}
                              type="number"
                              min={1}
                              value={row.quantity}
                              onChange={(e) => patchRow(row.id, { quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
                            />
                          </td>
                          <td className="actions">
                            <button
                              className="btn sm ghost icon-btn"
                              type="button"
                              aria-label={`Duplicate row ${index + 1}`}
                              title="Duplicate row"
                              onClick={() => {
                                const items = [...order.items];
                                items.splice(index + 1, 0, { ...row, id: createId("row") });
                                patch({ items });
                              }}
                            >
                              <Copy aria-hidden="true" />
                            </button>
                            <button
                              className="btn sm ghost icon-btn"
                              type="button"
                              aria-label={`Delete row ${index + 1}`}
                              title="Delete row"
                              onClick={() => {
                                const before = order.items;
                                patch({ items: order.items.filter((r) => r.id !== row.id) });
                                if (profile && !rowIsBlank(row, profile)) toast(`Deleted row ${index + 1}.`, { label: "Undo", run: () => patch({ items: before }) });
                              }}
                            >
                              <Trash2 aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="table-foot">
                  <button
                    className="btn sm"
                    type="button"
                    disabled={!profile}
                    onClick={() => {
                      if (!profile) return;
                      patch({ items: [...order.items, emptyOrderItem(profile)] });
                      requestAnimationFrame(() => {
                        const rows = document.querySelectorAll<HTMLElement>(".table-wrap tbody tr");
                        rows[rows.length - 1]?.querySelector<HTMLElement>("input, select")?.focus();
                      });
                    }}
                  >
                    <Plus aria-hidden="true" /> Add row
                  </button>
                  <span className="hint">{totalPieces} pieces in total</span>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="order-side" aria-label="Run checks">
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Before you run</h2>
                <p>{allOk ? "Everything is ready." : "Fix these, then run."}</p>
              </div>
            </div>
            <div className="card-body">
              <ul className="check-list-v">
                {checklist.map((c) => (
                  <li key={c.text} className={c.ok ? "check-item ok" : "check-item bad"}>
                    {c.ok ? <CheckCircle2 aria-hidden="true" /> : <Circle aria-hidden="true" />}
                    <span>
                      <span className="sr-only">{c.ok ? "Done: " : "To do: "}</span>
                      {c.text}
                    </span>
                  </li>
                ))}
              </ul>
              {showErrors && issues.some((i) => i.path.startsWith("items.")) ? (
                <ul className="hint" style={{ marginTop: 10, paddingLeft: 16, listStyle: "disc" }}>
                  {issues
                    .filter((i) => i.path.startsWith("items."))
                    .slice(0, 5)
                    .map((i) => {
                      const n = Number(i.path.split(".")[1]) + 1;
                      return <li key={i.path + i.code}>{i.message.startsWith("Row") ? i.message : `Row ${n}: ${i.message}`}</li>;
                    })}
                </ul>
              ) : null}
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <div>
                <h2>File names</h2>
                <p>{plural(names.length, "file")} per type</p>
              </div>
            </div>
            <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {names.slice(0, 3).map((n, i) => (
                <div key={`${n}-${i}`} className="name-preview">
                  {n}
                </div>
              ))}
              {names.length > 3 ? <span className="hint">and {names.length - 3} more</span> : null}
              {collisions.length > 0 ? (
                <p className="check-item bad" style={{ marginTop: 6 }}>
                  <AlertTriangle aria-hidden="true" style={{ color: "var(--warn)" }} />
                  <span>
                    {plural(collisions.length, "file name")} repeat, so later files overwrite earlier ones. Add a token like{" "}
                    <code>{"{item}"}</code> to the pattern.
                  </span>
                </p>
              ) : null}
            </div>
          </section>
          {lastJob ? (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Last run</h2>
                  <p>
                    {lastJob.items.filter((i) => i.status === "completed").length} of {plural(lastJob.items.length, "garment")} produced
                  </p>
                </div>
                <span className={`badge ${lastJob.status === "completed" ? "ok" : lastJob.status === "failed" ? "bad" : "active"}`}>
                  {lastJob.status === "completed" ? "Done" : lastJob.status === "failed" ? "Failed" : "Running"}
                </span>
              </div>
              <div className="card-body btn-row">
                <button className="btn sm" type="button" onClick={() => navigate(`/runs#${lastJob.id}`)}>
                  Details
                </button>
                {order.outputFolder ? (
                  <button className="btn sm" type="button" onClick={() => void api().system.openPath(order.outputFolder)}>
                    <FolderOpen aria-hidden="true" /> Open folder
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}
        </aside>
      </div>

      {pasteOpen && profile ? (
        <PasteDialog
          profile={profile}
          onClose={() => setPasteOpen(false)}
          onAdd={(rows, replace) => {
            const onlyBlank = order.items.length === 1 && rowIsBlank(order.items[0], profile);
            const keep = replace || onlyBlank ? [] : order.items;
            patch({ items: [...keep, ...rows] });
            setPasteOpen(false);
            toast(`Added ${plural(rows.length, "row")}.`);
          }}
        />
      ) : null}
      {run ? <RunDialog run={run} outputFolder={order.outputFolder} onClose={() => setRun(null)} onDetails={(jobId) => navigate(`/runs#${jobId}`)} /> : null}
    </>
  );
}

function PasteDialog({
  profile,
  onClose,
  onAdd,
}: {
  profile: GarmentProfile;
  onClose: () => void;
  onAdd: (rows: OrderItem[], replace: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(false);
  const columns = pasteColumns(profile);
  const parsed = text.trim() ? parsePastedRows(text, profile) : { rows: [], problems: [] };

  return (
    <Dialog
      title="Paste rows"
      size="medium"
      onClose={onClose}
      initialFocus="textarea"
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="button" disabled={parsed.rows.length === 0} onClick={() => onAdd(parsed.rows, replace)}>
            Add {parsed.rows.length ? plural(parsed.rows.length, "row") : "rows"}
          </button>
        </>
      }
    >
      <p>
        Copy rows from Excel or Google Sheets and paste them here, one garment per line. Columns, in this order:
      </p>
      <div className="token-row">
        {columns.map((c) => (
          <span key={c} className="chip">
            {c}
          </span>
        ))}
      </div>
      <textarea
        className="textarea mono"
        style={{ minHeight: 160 }}
        aria-label="Rows to paste"
        placeholder={columns.join("\t")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {parsed.problems.length ? (
        <Banner tone="warn" title="Some lines need a look">
          <ul>
            {parsed.problems.slice(0, 5).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          Those lines get the first size and can be fixed in the table.
        </Banner>
      ) : null}
      <label className="check-inline">
        <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
        Replace the rows already in the order
      </label>
    </Dialog>
  );
}

function RunDialog({
  run,
  outputFolder,
  onClose,
  onDetails,
}: {
  run: RunState;
  outputFolder: string;
  onClose: () => void;
  onDetails: (jobId: string) => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (run.phase !== "running") return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [run.phase]);

  if (run.phase === "running" && run.builtin) return <BuiltinProgress run={run} />;

  if (run.phase === "running") {
    const secs = Math.max(0, Math.round((now - run.startedAt) / 1000));
    return (
      <Dialog title="Running in Photoshop" onClose={() => undefined} locked initialFocus=".dialog-body">
        <div className="run-panel" aria-live="polite">
          <p>
            Producing {plural(run.total, "file")} per file type. Keep Photoshop open and don't click inside it until this finishes.
          </p>
          <div className="progress indeterminate" role="progressbar" aria-label="Run in progress" />
          <div className="run-stages">
            <div className="run-stage done">
              <CheckCircle2 aria-hidden="true" /> Order saved
            </div>
            <div className="run-stage current">
              <Loader2 className="spin" aria-hidden="true" /> Photoshop is placing the designs · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
            </div>
            <div className="run-stage">
              <Circle aria-hidden="true" /> Collect the results
            </div>
          </div>
          <p className="hint">If Photoshop shows a dialog, close it there. The run continues by itself.</p>
        </div>
      </Dialog>
    );
  }

  if (run.phase === "error") {
    return (
      <Dialog
        title="The run did not finish"
        onClose={onClose}
        footer={
          <button className="btn primary" type="button" onClick={onClose}>
            Close
          </button>
        }
      >
        <Banner tone="error">{run.message}</Banner>
        <p>Common fixes: check the layout's PNG presets and the output folder still exist. For Photoshop orders, close any open dialog in Photoshop and check the design file, then run again.</p>
      </Dialog>
    );
  }

  const done = run.job.items.filter((i) => i.status === "completed").length;
  const failed = run.job.items.filter((i) => i.status === "failed");
  const ok = run.job.status === "completed";
  return (
    <Dialog
      title={ok ? "Run finished" : run.job.status === "cancelled" ? "Run cancelled" : "Run finished with problems"}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={() => onDetails(run.job.id)}>
            Run details
          </button>
          {outputFolder ? (
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                void api().system.openPath(outputFolder);
                onClose();
              }}
            >
              <FolderOpen aria-hidden="true" /> Open output folder
            </button>
          ) : (
            <button className="btn primary" type="button" onClick={onClose}>
              Close
            </button>
          )}
        </>
      }
    >
      <div className="run-stages">
        <div className={ok ? "run-stage done" : "run-stage current"}>
          {ok ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" style={{ color: "var(--bad)" }} />}
          {done} of {run.job.items.length} garments produced
        </div>
      </div>
      {failed.length ? (
        <Banner tone="error" title={`${plural(failed.length, "garment")} failed`}>
          <ul>
            {[...new Set(failed.map((f) => f.error?.message ?? "Unknown error"))].slice(0, 4).map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Banner>
      ) : null}
    </Dialog>
  );
}

/** Progress for orders rendered by the built-in renderer: real per-garment progress and a Cancel button. */
function BuiltinProgress({ run }: { run: Extract<RunState, { phase: "running" }> }) {
  const [job, setJob] = useState<AutomationJob | null>(null);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    if (!run.orderId) return;
    let alive = true;
    const tick = async () => {
      const jobs = await api().jobs.list().catch(() => [] as AutomationJob[]);
      const found = jobs.find((j) => j.orderId === run.orderId && j.status === "running" && Date.parse(j.createdAt) >= run.startedAt - 5000);
      if (alive && found) setJob(found);
    };
    void tick();
    const t = window.setInterval(() => void tick(), 500);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [run.orderId, run.startedAt]);
  const total = job?.items.length ?? run.total;
  const done = job?.items.filter((i) => i.status === "completed" || i.status === "failed").length ?? 0;
  const failed = job?.items.filter((i) => i.status === "failed").length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <Dialog title="Producing the order" onClose={() => undefined} locked initialFocus=".dialog-body">
      <div className="run-panel" aria-live="polite">
        <p>
          {done < total ? `Garment ${Math.min(done + 1, total)} of ${total}` : `${total} of ${total} garments`} · built-in renderer, no Photoshop needed.
        </p>
        <div className="progress" role="progressbar" aria-label="Garments produced" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="hint">
          Each file is checked against the layout's preset sizes and DPI as it is saved.
          {failed ? ` ${plural(failed, "garment")} failed so far; the run carries on with the rest.` : ""}
        </p>
        <div className="run-actions">
          <button
            className="btn"
            type="button"
            disabled={!job || cancelling}
            onClick={() => {
              if (!job) return;
              setCancelling(true);
              void api().jobs.cancel(job.id);
            }}
          >
            {cancelling ? "Stopping after this garment…" : "Cancel"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
