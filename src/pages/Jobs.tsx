import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronDown, ChevronRight, FileText, FolderOpen, History, Loader2, RefreshCw, XCircle } from "lucide-react";
import type { AutomationJob, GarmentProfile, ProductionOrder } from "@shared/types";
import { FilterTabs } from "../components/FilterTabs";
import { HeroBanner } from "../components/hero";
import { Banner, EmptyState, PageHeader, PageLoading, StatusBadge } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { dateTime, duration, fileName, folderOf, plural, relativeTime } from "../lib/format";

export function JobsPage() {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [jobs, setJobs] = useState<AutomationJob[] | null>(null);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState<string | null>(hash ? hash.slice(1) : null);

  const load = useCallback(async () => {
    try {
      const [j, o, p] = await Promise.all([api().jobs.list(), api().orders.list(), api().profiles.list()]);
      setJobs(j);
      setOrders(o);
      setProfiles(p);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const anyRunning = (jobs ?? []).some((j) => j.status === "running" || j.status === "queued");
  useEffect(() => {
    if (!anyRunning) return;
    const t = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(t);
  }, [anyRunning, load]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => document.getElementById(`run-${open}`)?.scrollIntoView({ block: "nearest" }));
  }, [open, jobs]);

  const sorted = useMemo(() => [...(jobs ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [jobs]);
  const visible = filter === "failed" ? sorted.filter((j) => j.status === "failed") : sorted;
  // Long lists arrive a page at a time as they scroll into view.
  const paged = usePagedList(visible, 20, [filter]);
  const order = (id: string) => orders.find((o) => o.id === id);
  const layout = (id: string) => profiles.find((p) => p.id === id);

  function rowLabel(job: AutomationJob, orderItemId: string): string {
    const o = order(job.orderId);
    const p = layout(job.profileId);
    const row = o?.items.find((r) => r.id === orderItemId);
    if (!row || !p) return "Garment";
    const index = o!.items.indexOf(row) + 1;
    const first = [...p.attributes].sort((a, b) => a.sortOrder - b.sortOrder).find((a) => row.attributeValues[a.id]);
    const size = p.sizes.find((s) => s.id === row.sizeId)?.label;
    return [`Row ${index}`, first ? String(row.attributeValues[first.id]) : "", size].filter(Boolean).join(" · ");
  }

  if (jobs === null && !error) return <PageLoading label="Loading runs" />;

  const failedCount = sorted.filter((j) => j.status === "failed").length;

  return (
    <>
      <PageHeader title="Runs" />
      <HeroBanner
        compact
        art="runs"
        eyebrow="Results"
        title="Every run, with its files"
        actions={
          <>
            <button className="btn lg accent" type="button" onClick={() => navigate("/orders")}>
              Go to orders
            </button>
            <button className="btn lg on-dark" type="button" onClick={() => void load()}>
              <RefreshCw aria-hidden="true" /> Refresh
            </button>
          </>
        }
      >
        See what was produced, open the output folder, or find out why a garment failed.
      </HeroBanner>
      {error ? (
        <Banner tone="error" title="Could not load runs" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {sorted.length === 0 ? (
        <EmptyState
          icon={History}
          title="No runs yet"
          actions={
            <button className="btn primary" type="button" onClick={() => navigate("/orders")}>
              Go to orders
            </button>
          }
        >
          Open an order and click Run. The result shows up here.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <FilterTabs
              label="Run status"
              value={filter}
              onChange={setFilter}
              items={[
                { id: "all", label: "All", count: sorted.length },
                { id: "failed", label: "Failed", count: failedCount },
              ]}
            />
          </div>
          {visible.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No failed runs" compact>
              Every run finished without errors.
            </EmptyState>
          ) : (
            <>
              <ul className="run-list">
                {paged.visible.map((j) => {
                  const o = order(j.orderId);
                  const expanded = open === j.id;
                  const done = j.items.filter((i) => i.status === "completed").length;
                  const failed = j.items.filter((i) => i.status === "failed");
                  const running = j.status === "running" || j.status === "queued";
                  const outputs = j.items.flatMap((i) => i.outputPaths);
                  const folder = o?.outputFolder || (outputs[0] ? folderOf(outputs[0]) : "");
                  return (
                    <li key={j.id} id={`run-${j.id}`} className="run-row">
                      <button
                        type="button"
                        className="run-row-head"
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? null : j.id)}
                      >
                        {running ? (
                          <Loader2 className="spin run-icon" aria-hidden="true" />
                        ) : j.status === "completed" ? (
                          <CheckCircle2 className="ok-icon" aria-hidden="true" />
                        ) : j.status === "cancelled" ? (
                          <XCircle className="warn-icon" aria-hidden="true" />
                        ) : (
                          <XCircle className="bad-icon" aria-hidden="true" />
                        )}
                        <span style={{ minWidth: 0 }}>
                          <span className="list-row-title">{o?.name || "Deleted order"}</span>
                          <span className="list-row-sub">
                            {dateTime(j.startedAt || j.createdAt)}
                            {j.completedAt ? ` · took ${duration(j.startedAt, j.completedAt)}` : ""} · {done} of {plural(j.items.length, "garment")} ·{" "}
                            {j.engine === "builtin" ? "Built-in renderer" : "Photoshop"}
                          </span>
                        </span>
                        <StatusBadge status={j.status} />
                        {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
                      </button>
                      {expanded ? (
                        <div className="run-detail">
                          {failed.length ? (
                            <Banner tone="error" title={`${plural(failed.length, "garment")} failed`}>
                              {[...new Set(failed.map((f) => f.error?.message ?? "Unknown error"))].slice(0, 3).join(" ")}
                            </Banner>
                          ) : null}
                          <div className="btn-row">
                            {o ? (
                              <button className="btn sm" type="button" onClick={() => navigate(`/orders/${o.id}`)}>
                                {j.status === "failed" ? "Open order to fix and run again" : "Open order"}
                              </button>
                            ) : null}
                            {folder ? (
                              <button className="btn sm" type="button" onClick={() => void api().system.openPath(folder)}>
                                <FolderOpen aria-hidden="true" /> Open output folder
                              </button>
                            ) : null}
                            {j.logPath ? (
                              <button className="btn sm ghost" type="button" onClick={() => void api().system.openPath(j.logPath!)}>
                                <FileText aria-hidden="true" /> Open log
                              </button>
                            ) : null}
                            <span className="hint">Started {relativeTime(j.startedAt || j.createdAt)}</span>
                          </div>
                          <div className="run-items">
                            {j.items.map((item) => (
                              <div key={item.id} className="run-item">
                                <span>
                                  <StatusBadge status={item.status} />
                                </span>
                                <span>
                                  <strong>{rowLabel(j, item.orderItemId)}</strong>
                                  {item.error ? <div className="err">{item.error.message}</div> : null}
                                  {item.outputPaths.map((path) => (
                                    <div key={path} className="path">
                                      <button className="link-btn" type="button" title={path} onClick={() => void api().system.showItem(path)}>
                                        {fileName(path)}
                                      </button>
                                    </div>
                                  ))}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {paged.more}
            </>
          )}
        </>
      )}
    </>
  );
}
