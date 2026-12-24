import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Loader2, Play, Save } from "lucide-react";
import { Banner, EmptyState, PageHeader, PageLoading, useFeedback } from "../components/kit";
import { plural } from "../lib/format";
import { useGuardedNavigate, useUnsavedChanges } from "../lib/unsaved";
import { OrderDetailsFields } from "../components/order/OrderFields";
import { OrderRowsTable } from "../components/order/OrderRowsTable";
import { FileNamesCard, LastRunCard, OrderChecklist } from "../components/order/OrderChecklist";
import { RunDialog } from "../components/order/RunViews";
import { useOrderDraft, useSaveShortcut } from "../components/order/useOrderDraft";

/**
 * The full-page order editor ("Open full screen" from the order dialog, at /orders/:id/full and /orders/new/full).
 * Everyday orders open in the order dialog over the page you're on; long tables are easier here.
 */
export function OrderEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const guarded = useGuardedNavigate();
  const { toast } = useFeedback();
  const d = useOrderDraft({ id, params, onCreated: (newId) => navigate(`/orders/${newId}/full`, { replace: true }) });
  const { order, profile, loaded, error } = d;

  useUnsavedChanges(d.dirty && !d.running);
  useSaveShortcut(Boolean(order), () => {
    if (!d.saving && !d.running) void save();
  });

  async function save() {
    if (await d.save()) toast("Order saved.");
  }

  async function run() {
    if (!(await d.startRun())) document.querySelector(".order-side")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (!loaded) return <PageLoading label="Loading order" />;

  if (!order) {
    return (
      <>
        <PageHeader title={id ? "Order not found" : "New order"} back={{ label: "Orders", onClick: () => navigate("/orders") }} />
        {error ? <Banner tone="error">{error}</Banner> : null}
        <EmptyState
          title={id ? "This order no longer exists" : "Finish a layout first"}
          actions={
            <button className="btn primary" type="button" onClick={() => navigate(id ? "/orders" : d.profiles.length ? "/layouts" : "/layouts/new")}>
              {id ? "Back to orders" : d.profiles.length ? "Open layouts" : "Create a layout"}
            </button>
          }
        >
          {id ? "It may have been deleted, or the workspace was restored from a backup." : "Orders are built from a layout that has its parts, sizes and PNG presets in place."}
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        back={{ label: "Orders", onClick: () => void guarded("/orders") }}
        title={order.name.trim() || (id ? "Untitled order" : "New order")}
        description={profile ? `Layout: ${profile.name || "Untitled"} · ${plural(order.items.length, "row")} · ${d.totalPieces} pcs` : undefined}
        actions={
          <>
            <span className="hint" aria-live="polite" style={{ alignSelf: "center" }}>
              {d.dirty ? "Unsaved changes" : id ? "All changes saved" : ""}
            </span>
            <button className="btn" type="button" disabled={d.saving || d.running || (!d.dirty && Boolean(id))} onClick={() => void save()} title="Save (Ctrl+S)">
              {d.saving ? <Loader2 className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
              Save
            </button>
            <button className="btn primary" type="button" disabled={d.running || !profile} onClick={() => void run()}>
              {d.running ? <Loader2 className="spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {order.designId ? "Run" : "Run in Photoshop"}
            </button>
          </>
        }
      />
      {error ? (
        <Banner tone="error" title="Could not save the order" onClose={() => d.setError("")}>
          {error}
        </Banner>
      ) : null}
      {!profile ? (
        <Banner tone="warn" title="The layout for this order was deleted">
          Pick another layout below. The rows will be cleared because the fields and sizes differ.
        </Banner>
      ) : null}

      <div className="order-layout">
        <div>
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Order details</h2>
                <p>What to produce and where the files go.</p>
              </div>
            </div>
            <OrderDetailsFields d={d} />
          </section>
          <OrderRowsTable d={d} />
        </div>

        <aside className="order-side" aria-label="Run checks">
          <OrderChecklist d={d} />
          <FileNamesCard d={d} />
          <LastRunCard d={d} onDetails={(jobId) => navigate(`/runs#${jobId}`)} />
        </aside>
      </div>

      {d.run ? <RunDialog run={d.run} outputFolder={order.outputFolder} onClose={() => d.setRun(null)} onDetails={(jobId) => navigate(`/runs#${jobId}`)} /> : null}
    </>
  );
}
