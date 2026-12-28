import { describe, expect, it } from "vitest";
import { usageStats } from "../shared/usageStats";

const now = new Date(2026, 11, 28, 15, 0);
const at = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString();
const job = (startedAt: string, status: string, files: number) => ({ id: startedAt, orderId: "o", profileId: "p", status, progress: 1, startedAt, createdAt: startedAt, items: [{ id: "i", orderItemId: "x", status, progress: 1, outputPaths: Array(files).fill("f.png") }] });

describe("usage counts for the admin console", () => {
  it("counts projects, orders, runs, files and profiles, in total, this month and today", () => {
    const db = {
      designs: [{ createdAt: at(28) }, { createdAt: at(3) }, { createdAt: new Date(2026, 10, 30).toISOString() }],
      orders: [{ createdAt: at(28, 8), items: [{ quantity: 12 }, { quantity: 6 }] }, { createdAt: at(10), items: [{ quantity: 3 }] }],
      jobs: [job(at(28, 10), "completed", 18), job(at(20), "failed", 2)],
      profiles: [{}, {}, {}],
    } as never;
    const u = usageStats(db, now);
    expect(u).toMatchObject({ projects: 3, projectsMonth: 2, projectsToday: 1, orders: 2, ordersMonth: 2, ordersToday: 1, biggestOrder: 18, runs: 2, runsMonth: 2, runsToday: 1, failedRuns: 1, files: 20, filesMonth: 20, filesToday: 18, profiles: 3 });
    expect(u.lastProjectAt).toBe(at(28));
    expect(u.lastRunAt).toBe(at(28, 10));
  });

  it("works on an empty app", () => {
    expect(usageStats({ designs: [], orders: [], jobs: [], profiles: [] } as never, now)).toMatchObject({ projects: 0, biggestOrder: 0, files: 0, lastProjectAt: undefined });
  });
});
