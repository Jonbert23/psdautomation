import type { DesignTemplate } from "@shared/designTemplates";
import { TEMPLATE_ADDED } from "@shared/templateDates";

/**
 * When a template was added: online-library templates by their last publish, built-in ones from the library's
 * records (shared/templateDates.ts). Unknown (just added, or made on this computer) counts as newest.
 */
function addedAt(t: DesignTemplate): number {
  const when = t.cloud?.updatedAt ?? TEMPLATE_ADDED[t.id];
  const ms = when ? Date.parse(when) : NaN;
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

/** The templates, newest first; ones added at the same time keep their order. */
export function newestFirst(list: readonly DesignTemplate[]): DesignTemplate[] {
  return list
    .map((t, i) => ({ t, i, at: addedAt(t) }))
    .sort((a, b) => (a.at === b.at ? a.i - b.i : b.at - a.at))
    .map((x) => x.t);
}
