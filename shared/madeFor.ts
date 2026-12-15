/**
 * What a design is made for: the kind of team or business that wears it. Templates, shapes and patterns can
 * each be tagged with any of these (`madeFor`), and the Studio's "Made for" picker filters all three at once.
 * The categories start empty; items are tagged as designs are made for them.
 */
export const MADE_FOR = [
  { id: "esports", label: "Esports & gaming" },
  { id: "basketball", label: "Basketball" },
  { id: "volleyball", label: "Volleyball" },
  { id: "football", label: "Football / soccer" },
  { id: "running-cycling", label: "Running, cycling & marathon" },
  { id: "motorsport", label: "Motorsport & riders" },
  { id: "fishing-outdoor", label: "Fishing & outdoor" },
  { id: "office", label: "Office & corporate" },
  { id: "school", label: "School & PE" },
  { id: "healthcare-hospitality", label: "Healthcare & hospitality" },
  { id: "events", label: "Events & reunions" },
  { id: "fitness", label: "Fitness & martial arts" },
] as const;

export type MadeForId = (typeof MADE_FOR)[number]["id"];

export function madeForLabel(id: MadeForId): string {
  return MADE_FOR.find((c) => c.id === id)?.label ?? id;
}

/** True when an item belongs to the chosen category; everything belongs when none is chosen. */
export function isMadeFor(item: { madeFor?: readonly MadeForId[] }, id: MadeForId | null): boolean {
  return !id || !!item.madeFor?.includes(id);
}
