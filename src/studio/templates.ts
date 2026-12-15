import { useEffect, useSyncExternalStore } from "react";
import { DESIGN_TEMPLATES, TEMPLATE_GROUPS, type DesignTemplate } from "@shared/designTemplates";
import { mergeTemplates, type TemplateEdits } from "@shared/templateAdmin";
import { api } from "../lib/api";

/**
 * The template list everyone sees: the built-in library with this computer's admin edits on top. One shared copy,
 * so the Templates panel, the apply dialog and the editor stay in step after an edit or a delete.
 */
interface State {
  edits: TemplateEdits | null;
  list: DesignTemplate[];
  canManage: boolean;
}

let state: State = { edits: null, list: [...DESIGN_TEMPLATES], canManage: false };
/** Templates the admin made from imported EPS/SVG designs (see importedLibrary.ts); listed before the built-in ones. */
let imported: DesignTemplate[] = [];
const library = () => [...imported, ...DESIGN_TEMPLATES];
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  if (next.edits !== undefined) state.list = mergeTemplates(library(), state.edits);
  for (const l of listeners) l();
}

/** Called when the imported library loads or changes. */
export function setImportedTemplates(list: DesignTemplate[]) {
  imported = list;
  // Their groups lead the Templates panel's chips.
  for (const g of [...new Set(list.map((t) => t.group))].reverse()) if (!TEMPLATE_GROUPS.includes(g)) TEMPLATE_GROUPS.unshift(g);
  state = { ...state, list: mergeTemplates(library(), state.edits) };
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Load (once) this computer's edits and whether the signed-in account may manage templates. */
export function loadTemplates(force = false): Promise<void> {
  if (loading && !force) return loading;
  loading = Promise.all([api().templates.edits(), api().templates.canManage().catch(() => false)])
    .then(([edits, canManage]) => set({ edits, canManage }))
    .catch(() => undefined);
  return loading;
}

export function useTemplates(): State {
  useEffect(() => {
    void loadTemplates();
  }, []);
  return useSyncExternalStore(subscribe, () => state);
}

export function templateById(id: string): DesignTemplate | undefined {
  return state.list.find((t) => t.id === id) ?? (state.edits?.saved[id] || library().find((t) => t.id === id));
}

/** Template changes (each checked again in the main process). They update the shared list when done. */
export const templateActions = {
  async save(t: DesignTemplate) {
    set({ edits: await api().templates.save(t) });
  },
  async remove(t: DesignTemplate) {
    set({ edits: await api().templates.delete(t.id, t.name) });
  },
  async restore(ids?: string[]) {
    set({ edits: await api().templates.restore(ids) });
  },
  async reset(id: string) {
    set({ edits: await api().templates.reset(id) });
  },
};

/** True when a built-in or imported template has been edited on this computer (so it can be reset to the original). */
export function isEdited(id: string): boolean {
  return !!state.edits?.saved[id] && library().some((t) => t.id === id);
}
