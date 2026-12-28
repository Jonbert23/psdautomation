import type { AppDatabase } from "./types";

/**
 * Counts of the work kept in the app, sent to the website with the app's regular check-in so the admin console can
 * show each shop's usage. Only numbers and dates leave the computer, never the projects or orders themselves.
 * "Month" and "today" follow this computer's clock.
 */
export interface UsageStats {
  projects: number;
  projectsMonth: number;
  projectsToday: number;
  lastProjectAt?: string;
  orders: number;
  ordersMonth: number;
  ordersToday: number;
  lastOrderAt?: string;
  /** Most pieces in one order. */
  biggestOrder: number;
  runs: number;
  runsMonth: number;
  runsToday: number;
  lastRunAt?: string;
  failedRuns: number;
  /** Files the runs produced. */
  files: number;
  filesMonth: number;
  filesToday: number;
  profiles: number;
}

type Db = Pick<AppDatabase, "designs" | "orders" | "jobs" | "profiles">;

export function usageStats(db: Db, now = new Date()): UsageStats {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = (v?: string) => {
    const t = v ? Date.parse(v) : NaN;
    return Number.isFinite(t) ? t : NaN;
  };
  const latest = (list: (string | undefined)[]) => {
    const t = Math.max(...list.map(time).filter(Number.isFinite));
    return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
  };
  const since = (list: (string | undefined)[], from: number) => list.filter((v) => time(v) >= from).length;

  const projects = db.designs.map((d) => d.createdAt);
  const orders = db.orders.map((o) => o.createdAt);
  const runs = db.jobs.map((j) => j.startedAt ?? j.createdAt);
  const filesOf = (j: Db["jobs"][number]) => j.items.reduce((n, i) => n + (i.outputPaths?.length ?? 0), 0);
  const filesSince = (from: number) => db.jobs.filter((j) => time(j.startedAt ?? j.createdAt) >= from).reduce((n, j) => n + filesOf(j), 0);

  return {
    projects: projects.length,
    projectsMonth: since(projects, monthStart),
    projectsToday: since(projects, dayStart),
    lastProjectAt: latest(projects),
    orders: orders.length,
    ordersMonth: since(orders, monthStart),
    ordersToday: since(orders, dayStart),
    lastOrderAt: latest(orders),
    biggestOrder: Math.max(0, ...db.orders.map((o) => o.items.reduce((n, i) => n + (Number(i.quantity) || 0), 0))),
    runs: runs.length,
    runsMonth: since(runs, monthStart),
    runsToday: since(runs, dayStart),
    lastRunAt: latest(runs),
    failedRuns: db.jobs.filter((j) => j.status === "failed").length,
    files: db.jobs.reduce((n, j) => n + filesOf(j), 0),
    filesMonth: filesSince(monthStart),
    filesToday: filesSince(dayStart),
    profiles: db.profiles.length,
  };
}
