import { describe, expect, it } from "vitest";
import type { Design } from "../shared/design";
import type { GarmentProfile, ProductionOrder } from "../shared/types";
import { filterProjects, mostUsedLayouts, recentLayouts } from "../src/lib/projects";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const profile = (id: string, name: string, updated = day(5)) => ({ id, name, updatedAt: updated }) as GarmentProfile;
const design = (id: string, name: string, profileId: string, updated: string, created = updated) =>
  ({ id, name, profileId, updatedAt: updated, createdAt: created, parts: {}, referenceSizeId: "" }) as Design;

const profiles = [profile("p1", "Basketball jersey"), profile("p2", "Polo", day(1))];
const designs = [
  design("d1", "Tigers home", "p1", day(1), day(40)),
  design("d2", "Eagles away", "p1", day(20), day(20)),
  design("d3", "Office polo", "p2", day(3), day(3)),
];
const orders = [{ id: "o1", designId: "d2" }] as ProductionOrder[];
const base = { query: "", layout: "all", edited: "any" as const, withOrders: false, sort: "edited" as const };

describe("filterProjects", () => {
  it("sorts by last edited by default", () => {
    expect(filterProjects(designs, profiles, orders, base, NOW).map((d) => d.id)).toEqual(["d1", "d3", "d2"]);
  });
  it("searches project and layout names", () => {
    expect(filterProjects(designs, profiles, orders, { ...base, query: "POLO" }, NOW).map((d) => d.id)).toEqual(["d3"]);
    expect(filterProjects(designs, profiles, orders, { ...base, query: "basketball" }, NOW).map((d) => d.id)).toEqual(["d1", "d2"]);
  });
  it("filters by layout, date and orders", () => {
    expect(filterProjects(designs, profiles, orders, { ...base, layout: "p2" }, NOW).map((d) => d.id)).toEqual(["d3"]);
    expect(filterProjects(designs, profiles, orders, { ...base, edited: "7" }, NOW).map((d) => d.id)).toEqual(["d1", "d3"]);
    expect(filterProjects(designs, profiles, orders, { ...base, withOrders: true }, NOW).map((d) => d.id)).toEqual(["d2"]);
  });
  it("sorts by name and by newest", () => {
    expect(filterProjects(designs, profiles, orders, { ...base, sort: "name" }, NOW).map((d) => d.id)).toEqual(["d2", "d3", "d1"]);
    expect(filterProjects(designs, profiles, orders, { ...base, sort: "created" }, NOW).map((d) => d.id)).toEqual(["d3", "d2", "d1"]);
  });
});

describe("layout ordering", () => {
  it("recentLayouts lists each layout once, newest project first, skipping unusable ones", () => {
    expect(recentLayouts(designs, profiles, () => true).map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(recentLayouts(designs, profiles, (p) => p.id !== "p1").map((p) => p.id)).toEqual(["p2"]);
  });
  it("mostUsedLayouts puts the layout with most projects first", () => {
    expect(mostUsedLayouts(profiles, designs).map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(mostUsedLayouts(profiles, []).map((p) => p.id)).toEqual(["p2", "p1"]);
  });
});
