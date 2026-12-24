import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AutomationJob, GarmentProfile, OrderItem, ProductionOrder } from "@shared/types";
import type { Design } from "@shared/design";
import { emptyOrder, normalizeOrder } from "@shared/orders";
import { profileReadyForAutomation, validateOrder } from "@shared/validation";
import { profileReuseReady } from "@shared/steps";
import { useFeedback } from "../kit";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";
import { duplicateNames, previewFileNames, rowIsBlank } from "../../lib/orderTools";
import { buildChecklist } from "./orderSteps";

export type RunState =
  | { phase: "running"; startedAt: number; total: number; builtin: boolean; orderId?: string }
  | { phase: "done"; job: AutomationJob }
  | { phase: "error"; message: string };

function snapshot(o: ProductionOrder | null) {
  if (!o) return "";
  const { updatedAt: _u, status: _s, ...rest } = o;
  return JSON.stringify(rest);
}

/**
 * Everything an order editor needs, shared by the full-page editor and the order dialog:
 * loading, the draft and its edits, switching layout, saving, validation and running.
 */
export function useOrderDraft({
  id,
  params,
  onCreated,
}: {
  id: string | undefined;
  params: URLSearchParams;
  /** A new order got its id (first save or run): the caller moves its URL to it. */
  onCreated?: (id: string) => void;
}) {
  const { confirm } = useFeedback();
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [order, setOrder] = useState<ProductionOrder | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [run, setRun] = useState<RunState | null>(null);
  const [lastJob, setLastJob] = useState<AutomationJob | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [source, setSource] = useState<"studio" | "psd" | null>(null);
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;
  // The id the draft was loaded for; a new order's first save moves the URL, which must not reload it.
  const loadedFor = useRef<string | null>(null);

  const profile = useMemo(() => profiles.find((p) => p.id === order?.profileId) ?? null, [profiles, order?.profileId]);
  const paramKey = params.toString();

  useEffect(() => {
    if (loadedFor.current !== null && id && order && order.id === id) return;
    loadedFor.current = id ?? "";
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
              // Opened from Studio's "Use in an order": start with that project picked.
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
  }, [id, paramKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = Boolean(order) && snapshot(order) !== saved;
  const running = run?.phase === "running";

  const patch = useCallback((next: Partial<ProductionOrder>) => setOrder((o) => (o ? { ...o, ...next } : o)), []);

  const patchRow = useCallback(
    (rowId: string, next: Partial<OrderItem>) =>
      setOrder((o) => (o ? { ...o, items: o.items.map((row) => (row.id === rowId ? { ...row, ...next } : row)) } : o)),
    [],
  );

  const setAttr = useCallback(
    (rowId: string, attrId: string, value: string | number | boolean | null) =>
      setOrder((o) =>
        o ? { ...o, items: o.items.map((row) => (row.id === rowId ? { ...row, attributeValues: { ...row.attributeValues, [attrId]: value } } : row)) } : o,
      ),
    [],
  );

  async function changeLayout(profileId: string): Promise<boolean> {
    const next = profiles.find((p) => p.id === profileId);
    if (!next || !order) return false;
    const hasData = profile ? order.items.some((row) => !rowIsBlank(row, profile)) : false;
    if (hasData) {
      const ok = await confirm({
        title: `Switch to “${next.name || "Untitled"}”?`,
        body: `This layout has different fields and sizes, so the ${plural(order.items.length, "row")} you typed will be cleared. The design file, output folder and file name settings are kept.`,
        confirmLabel: "Switch and clear rows",
        danger: true,
      });
      if (!ok) return false;
    }
    setOrder({
      ...emptyOrder(next),
      id: order.id,
      name: order.name,
      customerName: order.customerName,
      notes: order.notes,
      designTemplatePath: order.designTemplatePath,
      // A project belongs to one layout, so it can't follow the order to another.
      designId: undefined,
      outputFolder: order.outputFolder,
      exportFormats: order.exportFormats,
      namingTemplate: order.namingTemplate,
      createdAt: order.createdAt,
    });
    return true;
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

  async function save(): Promise<ProductionOrder | null> {
    if (!order) return null;
    setError("");
    setSaving(true);
    try {
      const result = normalizeOrder(await api().orders.save(order));
      setOrder(result);
      setSaved(snapshot(result));
      if (order.outputFolder) void api().settings.update({ lastOutputFolder: order.outputFolder }).catch(() => undefined);
      if (!id) {
        loadedFor.current = result.id;
        onCreatedRef.current?.(result.id);
      }
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  }

  /** Runs the order. Returns false (and shows the problems) when something still needs fixing. */
  async function startRun(): Promise<boolean> {
    if (!order || !profile) return false;
    setShowErrors(true);
    const ready = profileReadyForAutomation(profile);
    const check = validateOrder(order, profile);
    if (!ready.ok || !check.ok) return false;
    const total = order.items.reduce((sum, r) => sum + Math.max(1, r.quantity || 1), 0);
    setRun({ phase: "running", startedAt: Date.now(), total, builtin: Boolean(order.designId) });
    try {
      const savedOrder = normalizeOrder(await api().orders.save({ ...order, status: "queued" }));
      setOrder(savedOrder);
      setSaved(snapshot(savedOrder));
      if (!id) {
        loadedFor.current = savedOrder.id;
        onCreatedRef.current?.(savedOrder.id);
      }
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
    return true;
  }

  // Derived views of the draft.
  const attrs = [...(profile?.attributes ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const sizes = [...(profile?.sizes ?? [])].filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  const issues = order && profile ? validateOrder(order, profile).issues : [];
  const issueAt = (path: string) => issues.find((i) => i.path === path);
  const fieldErr = (path: string) => (showErrors ? issueAt(path) : undefined);
  const rowIssue = (index: number, key: string) => (showErrors ? issues.find((i) => i.path === `items.${index}.${key}`) : undefined);
  const names = order && profile ? previewFileNames(order, profile) : [];
  const collisions = duplicateNames(names);
  const totalPieces = order ? order.items.reduce((sum, r) => sum + Math.max(1, r.quantity || 1), 0) : 0;
  const layoutDesigns = order ? designs.filter((d) => d.profileId === order.profileId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : [];
  const orderDesign = order?.designId ? designs.find((d) => d.id === order.designId) : undefined;
  const designSource: "studio" | "psd" =
    source ?? (order?.designId ? "studio" : order?.designTemplatePath ? "psd" : layoutDesigns.length ? "studio" : "psd");
  const checklist = order ? buildChecklist(order, profile, designs) : [];
  const allOk = checklist.length > 0 && checklist.every((c) => c.ok);

  return {
    id,
    profiles,
    profile,
    order,
    designs,
    loaded,
    error,
    setError,
    saving,
    dirty,
    running,
    run,
    setRun,
    lastJob,
    showErrors,
    setShowErrors,
    source: designSource,
    setSource,
    patch,
    patchRow,
    setAttr,
    changeLayout,
    browseDesign,
    browseOutput,
    save,
    startRun,
    attrs,
    sizes,
    issues,
    issueAt,
    fieldErr,
    rowIssue,
    names,
    collisions,
    totalPieces,
    layoutDesigns,
    orderDesign,
    checklist,
    allOk,
  };
}

export type OrderDraft = ReturnType<typeof useOrderDraft>;

/** Ctrl+S saves while `enabled`. */
export function useSaveShortcut(enabled: boolean, onSave: () => void) {
  const ref = useRef(onSave);
  ref.current = onSave;
  useEffect(() => {
    if (!enabled) return;
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        ref.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
