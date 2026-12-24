import type { Design } from "@shared/design";
import type { GarmentProfile, ProductionOrder } from "@shared/types";

export type EditedWithin = "any" | "7" | "30";
export type ProjectSort = "edited" | "name" | "created";

export interface ProjectFilter {
  query: string;
  layout: string;
  edited: EditedWithin;
  withOrders: boolean;
  sort: ProjectSort;
}

const DAY = 86_400_000;

/** The Projects page list: search (name or layout), layout, edited within, has orders, then sorted. */
export function filterProjects(
  designs: Design[],
  profiles: GarmentProfile[],
  orders: ProductionOrder[],
  f: ProjectFilter,
  now = Date.now(),
): Design[] {
  const needle = f.query.trim().toLowerCase();
  const since = f.edited === "any" ? 0 : now - Number(f.edited) * DAY;
  const layoutName = (d: Design) => profiles.find((p) => p.id === d.profileId)?.name ?? "";
  const out = designs.filter((d) => {
    if (f.layout !== "all" && d.profileId !== f.layout) return false;
    if (since && Date.parse(d.updatedAt) < since) return false;
    if (f.withOrders && !orders.some((o) => o.designId === d.id)) return false;
    return !needle || `${d.name} ${layoutName(d)}`.toLowerCase().includes(needle);
  });
  return out.sort((a, b) =>
    f.sort === "name" ? a.name.localeCompare(b.name) : f.sort === "created" ? b.createdAt.localeCompare(a.createdAt) : b.updatedAt.localeCompare(a.updatedAt),
  );
}

/** Layouts of the newest projects, newest first, each once, only those `usable` allows. */
export function recentLayouts(designs: Design[], profiles: GarmentProfile[], usable: (p: GarmentProfile) => boolean, max = 4): GarmentProfile[] {
  const seen = new Set<string>();
  const out: GarmentProfile[] = [];
  for (const d of [...designs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const p = profiles.find((x) => x.id === d.profileId);
    if (p && !seen.has(p.id) && usable(p)) {
      seen.add(p.id);
      out.push(p);
      if (out.length >= max) break;
    }
  }
  return out;
}

/** Most-used layouts first (by number of projects), then the most recently edited. */
export function mostUsedLayouts(profiles: GarmentProfile[], designs: Design[], max = 5): GarmentProfile[] {
  const uses = (p: GarmentProfile) => designs.filter((d) => d.profileId === p.id).length;
  return [...profiles].sort((a, b) => uses(b) - uses(a) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, max);
}
