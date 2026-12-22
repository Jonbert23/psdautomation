import { useEffect, useSyncExternalStore } from "react";
import { api } from "./api";

/**
 * Whether the signed-in account is the template admin. Kept apart from studio/templates so the app shell can show the
 * Admin section without loading the whole design library (the main process checks again on every change).
 */
let canManage = false;
let loading: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export function setCanManage(next: boolean) {
  if (next === canManage) return;
  canManage = next;
  for (const l of listeners) l();
}

export function loadCanManage(): Promise<boolean> {
  loading ??= api()
    .templates.canManage()
    .catch(() => false)
    .then((v) => {
      setCanManage(v);
      return v;
    });
  return loading;
}

export function useCanManage(): boolean {
  useEffect(() => {
    void loadCanManage();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => canManage,
  );
}
