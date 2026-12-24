import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, Copy, Plus, Search, Trash2 } from "lucide-react";
import { profileCategoryIds } from "@shared/defaults";
import { createId } from "@shared/ids";
import type { AutomationJob, Category, GarmentProfile, ProductionOrder } from "@shared/types";
import { profileReuseReady } from "@shared/steps";
import { FilterPill, SheetHeader } from "../components/SheetHeader";
import { FolderCard, FolderGrid } from "../components/hero";
import { Banner, EmptyState, PageLoading, StatusBadge, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { plural, relativeTime } from "../lib/format";

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "open", label: "Not run yet" },
  { id: "failed", label: "Failed" },
  { id: "completed", label: "Done" },
];

export function OrdersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // Orders open as a dialog over this list (see App.tsx): the list is what stays drawn underneath.
  const background = location.pathname === "/orders" ? location : { ...location, pathname: "/orders", search: "", hash: "", state: null };
  const openOrder = (path: string) => navigate(path, { state: { background } });
  const { confirm, toast } = useFeedback();
  const [orders, setOrders] = useState<ProductionOrder[] | null>(null);
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [params] = useSearchParams();
  // The side panel's places land here with ?status=.
  const [status, setStatus] = useState(() => params.get("status") ?? "all");
  useEffect(() => setStatus(params.get("status") ?? "all"), [params]);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const [o, p, c, j] = await Promise.all([api().orders.list(), api().profiles.list(), api().categories.list(), api().jobs.list()]);
    setOrders(o);
    setProfiles(p);
    setCategories(c);
    setJobs(j);
  }

  // Also reloads when an order dialog over this list closes (the location changes back to the list).
  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, [location.key]);

  const list = orders ?? [];
  const readyLayouts = profiles.filter((p) => p.status === "active" && profileReuseReady(p));
  const layout = (id: string) => profiles.find((p) => p.id === id);
  const lastRun = (orderId: string) =>
    jobs.filter((j) => j.orderId === orderId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return list
      .filter((o) => {
        if (status === "open" && ["completed", "failed"].includes(o.status)) return false;
        if (status !== "all" && status !== "open" && o.status !== status) return false;
        if (category !== "all") {
          const p = profiles.find((x) => x.id === o.profileId);
          if (!p || !profileCategoryIds(p).includes(category)) return false;
        }
        const hay = `${o.name} ${o.customerName} ${profiles.find((p) => p.id === o.profileId)?.name ?? ""}`.toLowerCase();
        return hay.includes(needle);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [list, profiles, status, category, query]);
  // Long lists arrive a page at a time as they scroll into view.
  const paged = usePagedList(filtered, 24, [status, category, query]);

  async function remove(o: ProductionOrder) {
    const ok = await confirm({
      title: `Delete order “${o.name || "Untitled"}”?`,
      body: "The order and its rows are removed. Files that were already produced stay in their output folder.",
      confirmLabel: "Delete order",
      danger: true,
    });
    if (!ok) return;
    try {
      await api().orders.delete(o.id);
      await refresh();
      toast(`Deleted “${o.name || "Untitled"}”.`, {
        label: "Undo",
        run: () => {
          void api()
            .orders.save(o)
            .then(refresh)
            .catch((e: Error) => setError(e.message));
        },
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function duplicate(o: ProductionOrder) {
    try {
      const copy = await api().orders.save({
        ...o,
        id: createId("ord"),
        name: `${o.name || "Order"} (copy)`,
        status: "draft",
        items: o.items.map((row) => ({ ...row, id: createId("row") })),
        createdAt: new Date().toISOString(),
      });
      openOrder(`/orders/${copy.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const statusCount = (id: string) =>
    id === "all"
      ? list.length
      : id === "open"
        ? list.filter((o) => !["completed", "failed"].includes(o.status)).length
        : list.filter((o) => o.status === id).length;

  const canCreate = readyLayouts.length > 0;

  return (
    <>
      <SheetHeader
        title="Orders"
        description={canCreate ? "One order is one batch: rows of names, numbers and sizes, printed from a project or a Photoshop file." : "Finish a layout first to start an order."}
        search={list.length ? { value: query, onChange: setQuery, placeholder: "Search by order, customer or layout", label: "Search orders" } : undefined}
      >
        {list.length ? (
          <>
            {STATUS_TABS.map((t) => (
              <button key={t.id} type="button" className="cpill" aria-pressed={status === t.id} onClick={() => setStatus(t.id)}>
                {t.label} <span className="num">{statusCount(t.id)}</span>
              </button>
            ))}
            {categories.length > 1 ? (
              <FilterPill label="Category" value={category} all="all" onChange={setCategory} options={[{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
            ) : null}
          </>
        ) : null}
      </SheetHeader>
      <div className="sheet-toolbar">
        <button className="btn" type="button" onClick={() => navigate("/runs")}>
          See runs
        </button>
        <button className="btn accent" type="button" disabled={!canCreate} title={canCreate ? undefined : "Finish a layout first"} onClick={() => openOrder("/orders/new")}>
          <Plus aria-hidden="true" /> New order
        </button>
      </div>
      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}

      {orders === null && !error ? (
        <PageLoading label="Loading orders" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={canCreate ? "No orders yet" : "Finish a layout to start ordering"}
          actions={
            canCreate ? (
              <button className="btn primary" type="button" onClick={() => openOrder("/orders/new")}>
                <Plus aria-hidden="true" /> New order
              </button>
            ) : (
              <button className="btn primary" type="button" onClick={() => navigate(profiles.length ? "/layouts" : "/layouts/new")}>
                {profiles.length ? "Open layouts" : "Create a layout"}
              </button>
            )
          }
        >
          {canCreate
            ? "Start an order, pick a project, type the names and sizes, then run it."
            : "Orders are built from a layout that has its parts, sizes and presets in place."}
        </EmptyState>
      ) : (
        <>
          {filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No orders match"
              actions={
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setStatus("all");
                    setCategory("all");
                  }}
                >
                  Clear filters
                </button>
              }
            >
              Try another word, status or category.
            </EmptyState>
          ) : (
            <>
              <FolderGrid label="Orders">
                {paged.visible.map((o) => {
                  const p = layout(o.profileId);
                  const run = lastRun(o.id);
                  const qty = o.items.reduce((sum, r) => sum + (r.quantity || 0), 0);
                  const name = o.name || "Untitled order";
                  return (
                    <FolderCard
                      key={o.id}
                      listItem
                      onOpen={() => openOrder(`/orders/${o.id}`)}
                      label={p ? p.name || "Untitled layout" : <span className="field-error">Layout deleted</span>}
                      badge={<StatusBadge status={o.status} />}
                      title={name}
                      detail={`${plural(o.items.length, "row")} · ${qty} pcs${o.customerName ? ` · ${o.customerName}` : ""}${run ? ` · last run ${relativeTime(run.completedAt || run.createdAt)}` : ""}`}
                      meta={`Edited ${relativeTime(o.updatedAt)}`}
                      foot={
                        <>
                          <button className="btn sm ghost icon-btn" type="button" aria-label={`Duplicate ${name}`} title="Duplicate order" onClick={() => void duplicate(o)}>
                            <Copy aria-hidden="true" />
                          </button>
                          <button className="btn sm ghost icon-btn" type="button" aria-label={`Delete ${name}`} title="Delete order" onClick={() => void remove(o)}>
                            <Trash2 aria-hidden="true" />
                          </button>
                        </>
                      }
                    />
                  );
                })}
              </FolderGrid>
              {paged.more}
            </>
          )}
          <p className="hint" style={{ marginTop: 12 }}>
            {plural(filtered.length, "order")} shown
          </p>
        </>
      )}
    </>
  );
}
