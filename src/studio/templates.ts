import { useEffect, useSyncExternalStore } from "react";
import { categoryOf, RETIRED_CATEGORIES } from "@shared/templateCategories";
import { DESIGN_TEMPLATES, TEMPLATE_GROUPS, type DesignTemplate } from "@shared/designTemplates";
import { mergeTemplates, type TemplateEdits } from "@shared/templateAdmin";
import { api } from "../lib/api";
import { loadCanManage } from "../lib/adminAccess";
import type { CloudTemplate } from "@shared/libraryCloud";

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
/** Templates from the online library (after the built-in ones; a built-in id keeps the built-in copy). */
let cloud: DesignTemplate[] = [];
const library = () => [...imported, ...DESIGN_TEMPLATES, ...cloud].map(filed);

/**
 * Never show a retired category ("Original designs", "Test designs", "Generated designs"): an online or older copy
 * that still carries one is filed where the built-in design of the same name now is, else under Geometric.
 */
function filed(t: DesignTemplate): DesignTemplate {
  if (!RETIRED_CATEGORIES.includes(t.group)) return t;
  const same = DESIGN_TEMPLATES.find((b) => b.id === t.id || b.name === t.name);
  return { ...t, group: categoryOf(same?.group) };
}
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
  for (const g of [...new Set(list.map((t) => filed(t).group))].reverse()) if (!TEMPLATE_GROUPS.includes(g)) TEMPLATE_GROUPS.unshift(g);
  state = { ...state, list: mergeTemplates(library(), state.edits) };
  for (const l of listeners) l();
}

/** Called when the online catalogue loads or a template's body is downloaded. Hidden ones show only once downloaded. */
export function setCloudTemplates(list: readonly CloudTemplate[], bodies: ReadonlyMap<string, DesignTemplate>) {
  const builtIn = new Set([...imported, ...DESIGN_TEMPLATES].map((t) => t.id));
  cloud = list
    .filter((c) => !builtIn.has(c.id) && (c.status === "live" || bodies.has(c.id)))
    .map((c) => {
      const body = bodies.get(c.id);
      const meta = { version: c.version, thumbUrl: c.thumbUrl, ready: !!body, updatedAt: c.updatedAt };
      if (body) return { ...body, id: c.id, name: c.name, group: c.group, cloud: meta };
      const colors = [...c.colors, "#1c1917", "#c2410c", "#44403c", "#ffffff"].slice(0, 4) as DesignTemplate["colors"];
      return { id: c.id, name: c.name, group: c.group, colors, layers: [], cloud: meta };
    });
  for (const g of cloud.map((t) => filed(t).group)) if (!TEMPLATE_GROUPS.includes(g)) TEMPLATE_GROUPS.push(g);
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
  loading = Promise.all([api().templates.edits(), loadCanManage()])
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
