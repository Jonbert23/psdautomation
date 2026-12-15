import { useEffect, useSyncExternalStore } from "react";
import { fillCloud, installCloud, PATTERNS, SHAPES, BACKGROUNDS } from "@shared/elements";
import type { DesignTemplate } from "@shared/designTemplates";
import { isPayload, itemKey, templateRefs, type CloudAsset, type CloudCatalog, type CloudTemplate, type LibrarySnapshot } from "@shared/libraryCloud";
import { api } from "../lib/api";
import { setCloudTemplates } from "./templates";

/**
 * The online library in the Studio (see shared/libraryCloud.ts). On start the panels get the catalogue as last synced,
 * with the artwork already on this computer; a sync then brings in what is new. An item's artwork is downloaded the
 * first time it is used: clicked, dragged, or needed by a template being applied.
 */

export interface CloudStatus {
  /** The catalogue has been read (from this computer at least). */
  loaded: boolean;
  syncing: boolean;
  /** The last sync failed (usually: offline). The panels show the library as last synced. */
  offline: boolean;
  syncedAt: string | null;
  admin: boolean;
  /** Ids being downloaded right now (cards show a spinner). */
  pending: ReadonlySet<string>;
  /** Assets and templates in the catalogue. */
  assets: readonly CloudAsset[];
  templates: readonly CloudTemplate[];
  /** Downloaded template bodies, by id. */
  bodies: ReadonlyMap<string, DesignTemplate>;
}

let status: CloudStatus = { loaded: false, syncing: false, offline: false, syncedAt: null, admin: false, pending: new Set(), assets: [], templates: [], bodies: new Map() };
const listeners = new Set<() => void>();
let started: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

function set(next: Partial<CloudStatus>) {
  status = { ...status, ...next };
  for (const l of listeners) l();
}

function install(snap: LibrarySnapshot) {
  const cat: CloudCatalog = snap.catalog;
  const assets = cat.items.filter((i): i is CloudAsset => i.type === "asset");
  const templates = cat.items.filter((i): i is CloudTemplate => i.type === "template");
  const payloads = new Map<string, unknown>();
  for (const a of assets) {
    const p = snap.payloads[itemKey(a)];
    if (p !== undefined && isPayload(a.kind, p)) payloads.set(a.id, p);
  }
  installCloud(assets, payloads);
  set({ loaded: true, syncedAt: cat.syncedAt, admin: cat.admin, assets, templates });
  setCloudTemplates(templates, status.bodies);
}

/** Read the catalogue and start syncing (once; again every 30 minutes and when asked). */
export function startCloudLibrary(): Promise<void> {
  if (started) return started;
  started = api()
    .library.catalog()
    .then(install)
    .catch(() => set({ loaded: true }))
    .then(() => syncCloudLibrary());
  timer ??= setInterval(() => void syncCloudLibrary(), 30 * 60 * 1000);
  return started;
}

export async function syncCloudLibrary(): Promise<void> {
  if (status.syncing) return;
  set({ syncing: true });
  try {
    install(await api().library.sync());
    set({ syncing: false, offline: false });
  } catch {
    set({ syncing: false, offline: true });
  }
}

export function useCloudLibrary(): CloudStatus {
  useEffect(() => {
    void startCloudLibrary();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

const cloudAsset = (id: string) => status.assets.find((a) => a.id === id);

/** Whether a panel item (by id) still needs its artwork downloaded. */
export function needsDownload(id: string): boolean {
  const def = SHAPES.find((s) => s.id === id) ?? BACKGROUNDS.find((b) => b.id === id) ?? PATTERNS.find((p) => p.id === id);
  return !!def?.cloud && !def.cloud.ready;
}

/**
 * Download the artwork of these library assets (those not on this computer yet) and put it into the panels.
 * Resolves with the reasons for any that couldn't be had; the rest are ready to use.
 */
export async function ensureAssets(ids: readonly string[]): Promise<string[]> {
  const want = [...new Set(ids)].filter((id) => needsDownload(id) && cloudAsset(id));
  if (!want.length) return [];
  set({ pending: new Set([...status.pending, ...want]) });
  try {
    const r = await api().library.ensure(want.map((id) => ({ type: "asset" as const, id })));
    for (const id of want) {
      const p = r.payloads[`asset:${id}`];
      const a = cloudAsset(id);
      if (a && p !== undefined && isPayload(a.kind, p)) fillCloud(a, p);
    }
    return [...new Set(r.failed.map((f) => f.reason))];
  } catch {
    return ["Couldn't reach the online library. Check your connection and try again."];
  } finally {
    const left = new Set(status.pending);
    for (const id of want) left.delete(id);
    set({ pending: left });
  }
}

/**
 * A template ready to apply: its own body downloaded (online templates) and every library asset it uses on this
 * computer. Null, with the reason, when something is missing.
 */
export async function prepareTemplate(t: DesignTemplate): Promise<{ template: DesignTemplate | null; problem?: string }> {
  let full = t;
  const online = status.templates.find((x) => x.id === t.id);
  if (online && !status.bodies.has(t.id)) {
    set({ pending: new Set([...status.pending, t.id]) });
    try {
      const r = await api().library.ensure([{ type: "template", id: t.id }]);
      const body = r.payloads[`template:${t.id}`];
      if (!isPayload("template", body)) return { template: null, problem: r.failed[0]?.reason ?? "This template couldn't be downloaded." };
      const bodies = new Map(status.bodies).set(t.id, body as DesignTemplate);
      set({ bodies });
      setCloudTemplates(status.templates, bodies);
    } catch {
      return { template: null, problem: "Couldn't reach the online library. Check your connection and try again." };
    } finally {
      const left = new Set(status.pending);
      left.delete(t.id);
      set({ pending: left });
    }
  }
  if (online) full = status.bodies.get(t.id) ?? t;
  const problems = await ensureAssets([...templateRefs(full), ...(online?.assetIds ?? [])]);
  if (problems.length) return { template: null, problem: problems[0] };
  return { template: full };
}

/** Test hook: forget everything (the store is module-wide). */
export function resetCloudLibraryForTests() {
  started = null;
  if (timer) clearInterval(timer);
  timer = null;
  status = { loaded: false, syncing: false, offline: false, syncedAt: null, admin: false, pending: new Set(), assets: [], templates: [], bodies: new Map() };
}
