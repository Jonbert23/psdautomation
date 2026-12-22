import { useSyncExternalStore } from "react";
import { setDeletedAssets } from "@shared/elements";
import { api } from "../lib/api";
import { syncCloudLibrary, useCloudLibrary } from "./cloudLibrary";

/**
 * Library assets the template admin deleted. Deleting never removes the artwork: templates and saved designs that use
 * an asset keep finding it by id. It only leaves the panels people pick from — on this computer, and, for assets that
 * are in the online library, for every subscriber (the online copy is hidden).
 */

let ids: string[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: string[]) {
  ids = next;
  setDeletedAssets(next);
  for (const l of listeners) l();
}

/** Read this computer's list once (called at start, for everyone). */
export function loadDeletedAssets(): Promise<void> {
  if (!loading) loading = api().assets.deleted().then(set, () => undefined);
  return loading;
}

export function useDeletedAssets(): string[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ids,
  );
}

export interface DeleteResult {
  /** Online copies that couldn't be hidden (offline, busy): deleted here only, for now. */
  failedOnline: string[];
}

/** Delete (or bring back) assets: here, and for the online ones, for subscribers too. */
export async function setAssetsDeleted(list: string[], deleted: boolean, onlineIds: ReadonlySet<string>, onProgress?: (done: number, total: number) => void): Promise<DeleteResult> {
  set(await api().assets.setDeleted(list, deleted));
  const online = list.filter((id) => onlineIds.has(id));
  const failedOnline: string[] = [];
  for (const [i, id] of online.entries()) {
    onProgress?.(i, online.length);
    try {
      await api().library.hide("asset", id, deleted);
    } catch {
      failedOnline.push(id);
    }
  }
  if (online.length) await syncCloudLibrary().catch(() => undefined);
  return { failedOnline };
}

/** Ids in the online catalogue, and which of them are hidden there. */
export function useOnlineAssets(): { ids: Set<string>; hidden: Set<string> } {
  const cloud = useCloudLibrary();
  return { ids: new Set(cloud.assets.map((a) => a.id)), hidden: new Set(cloud.assets.filter((a) => a.status === "hidden").map((a) => a.id)) };
}
