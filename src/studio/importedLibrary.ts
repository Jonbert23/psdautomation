import { loadDeletedAssets } from "./deletedAssets";
import { useEffect, useSyncExternalStore } from "react";
import { getLibraryVersion, installImported, subscribeLibrary } from "@shared/elements";
import { emptyImportedLibrary, normalizeImported, type ImportedAdditions, type ImportedLibrary, type ImportedRemovals } from "@shared/importedLibrary";
import { api } from "../lib/api";
import { setImportedTemplates } from "./templates";

/**
 * This computer's imported elements, patterns, backgrounds and templates. Loaded once; installing puts the elements and
 * patterns into the library panels and the templates into the Templates panel.
 */
let current: ImportedLibrary = emptyImportedLibrary();
let loading: Promise<ImportedLibrary> | null = null;

function install(lib: ImportedLibrary): ImportedLibrary {
  current = lib;
  installImported(lib.shapes, lib.patterns, lib.backgrounds);
  setImportedTemplates(lib.templates);
  return lib;
}

export function loadImportedLibrary(force = false): Promise<ImportedLibrary> {
  if (loading && !force) return loading;
  loading = api()
    .imports.library()
    .then((lib) => install(normalizeImported(lib)))
    .catch(() => current);
  return loading;
}

export const importedLibrary = (): ImportedLibrary => current;

/** Re-renders when imported elements or patterns change, and loads them the first time. */
export function useLibraryVersion(): number {
  useEffect(() => {
    void loadImportedLibrary();
    // Assets the admin deleted leave the panels (templates keep using them).
    void loadDeletedAssets();
  }, []);
  return useSyncExternalStore(subscribeLibrary, getLibraryVersion);
}

/** Admin changes (each checked again in the main process); the panels update when they are done. */
export const importActions = {
  async add(additions: ImportedAdditions) {
    return install(normalizeImported(await api().imports.add(additions)));
  },
  async remove(removals: ImportedRemovals) {
    return install(normalizeImported(await api().imports.remove(removals)));
  },
};
