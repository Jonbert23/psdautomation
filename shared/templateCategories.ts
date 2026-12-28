/**
 * The design template categories (style chips in Templates). Every template — built in, imported, generated or from
 * the online library — goes in one of these, by its look. The owner removed "Original designs", "Test designs" and
 * "Generated designs" on 2026-12-24 and said never to make them again: where a design comes from is not a category.
 */
export const TEMPLATE_CATEGORIES = [
  "Blades & claws",
  "Yokes & armour",
  "Sashes & splits",
  "Tech & HUD",
  "Geometric",
  "Shards & bursts",
  "Waves & flow",
  "Organic & flow",
  "Tribal & ornament",
  "Grunge & texture",
  "Halftone & pop",
  "Art deco & lines",
] as const;

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

/** Category names that must never be used (they name a source, not a style). */
export const RETIRED_CATEGORIES = ["Original designs", "Test designs", "Generated designs"];

/** A template's category as it should be shown: retired or empty ones fall back to `fallback`. */
export function categoryOf(group: string | undefined, fallback: TemplateCategory = "Geometric"): string {
  return !group || RETIRED_CATEGORIES.includes(group) ? fallback : group;
}
