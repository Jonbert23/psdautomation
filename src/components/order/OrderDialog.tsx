import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, FileImage, Loader2, Maximize2, Play, Plus } from "lucide-react";
import { profileReuseReady } from "@shared/steps";
import { Banner, Dialog, PageLoading, useFeedback } from "../kit";
import { GarmentThumb } from "../GarmentThumb";
import { designTileGradient } from "../../lib/tileGradient";
import { plural, relativeTime } from "../../lib/format";
import { useUnsavedChanges } from "../../lib/unsaved";
import { CustomerField, NameField, NamingField, OutputFolderField, PsdFileField, SaveAsField, SourceToggle, useNewProject } from "./OrderFields";
import { OrderRowsTable } from "./OrderRowsTable";
import { FileNamesCard, OrderChecklist } from "./OrderChecklist";
import { RunBody, RunFooter, runTitle } from "./RunViews";
import { canJump, initialStep, moveStep, sizeTotals, STEP_LABELS, stepBlocker, type OrderStep } from "./orderSteps";
import { useOrderDraft, useSaveShortcut } from "./useOrderDraft";
import "../../styles/order-modal.css";

/**
 * New order / edit order as one wide dialog over the page you're on, in three steps:
 * 1 Project (layout + project or Photoshop file), 2 Players (the rows), 3 Output (name, files, checks, Run).
 * After Run the same dialog shows the progress and the result.
 */
export function OrderDialog({
  id,
  params,
  onClose,
  onCreated,
  onFullScreen,
  onDetails,
}: {
  id: string | undefined;
  params: URLSearchParams;
  onClose: () => void;
  onCreated: (id: string) => void;
  /** Switch to the full-page editor for this saved order. */
  onFullScreen: (id: string) => void;
  onDetails: (jobId: string) => void;
}) {
  const { toast } = useFeedback();
  const d = useOrderDraft({ id, params, onCreated });
  const { order, profile } = d;
  const [step, setStep] = useState<OrderStep>(1);
  const [leaving, setLeaving] = useState(false);
  const [tried, setTried] = useState(false);
  const started = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Pick the opening step once the order has loaded.
  useEffect(() => {
    if (!d.loaded || started.current || !order) return;
    started.current = true;
    setStep(initialStep({ existing: Boolean(id), designGiven: Boolean(params.get("design") && order.designId) }));
  }, [d.loaded, order]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each step starts calm: problems show in red only after Next (or Run) was pressed on it.
  const keepErrors = useRef(false);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
    if (keepErrors.current) keepErrors.current = false;
    else {
      setTried(false);
      d.setShowErrors(false);
    }
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  useUnsavedChanges(d.dirty && !d.running);
  useSaveShortcut(Boolean(order) && !leaving, () => {
    if (!d.saving && !d.running) void save();
  });

  async function save() {
    if (await d.save()) toast("Order saved.");
  }

  /** Only the dialog on top reacts: Escape in "Paste rows" or a confirm must not also try to close the order. */
  function onTop() {
    const all = document.querySelectorAll(".dialog-backdrop");
    const top = all[all.length - 1];
    return Boolean(top && rootRef.current && top.contains(rootRef.current));
  }

  function requestClose() {
    if (d.running || leaving || !onTop()) return;
    if (d.dirty) setLeaving(true);
    else onClose();
  }

  const blockers: Record<OrderStep, string> = order
    ? { 1: stepBlocker(1, order, profile, d.designs), 2: stepBlocker(2, order, profile, d.designs), 3: stepBlocker(3, order, profile, d.designs) }
    : { 1: "", 2: "", 3: "" };

  function go(to: OrderStep) {
    if (canJump(step, to, blockers)) setStep(to);
    else {
      setTried(true);
      d.setShowErrors(true);
    }
  }

  function next() {
    const moved = moveStep(step, "next", blockers[step]);
    if (moved === step) {
      setTried(true);
      d.setShowErrors(true);
    }
    setStep(moved);
  }

  async function run() {
    d.setShowErrors(true);
    setTried(true);
    for (const s of [1, 2, 3] as OrderStep[]) {
      if (blockers[s]) {
        if (s !== step) keepErrors.current = true;
        setStep(s);
        return;
      }
    }
    await d.startRun();
  }

  async function fullScreen() {
    if (!order) return;
    if (!id || d.dirty) {
      const saved = await d.save();
      if (!saved) return;
      onFullScreen(saved.id);
    } else onFullScreen(id);
  }

  /* ---------- the run, in place of the steps ---------- */
  if (d.run && order) {
    const running = d.run.phase === "running";
    const failed = d.run.phase === "error";
    return (
      <Dialog
        title={runTitle(d.run)}
        size="wide"
        locked={running}
        onClose={running ? () => undefined : failed ? () => d.setRun(null) : onClose}
        initialFocus={running ? ".dialog-body" : undefined}
        footer={
          running ? undefined : (
            <RunFooter
              run={d.run}
              outputFolder={order.outputFolder}
              onClose={failed ? () => d.setRun(null) : onClose}
              closeLabel={failed ? "Back to the order" : "Done"}
              onDetails={onDetails}
            />
          )
        }
      >
        <div ref={rootRef} className="om om-run">
          <RunBody run={d.run} />
        </div>
      </Dialog>
    );
  }

  const title = id ? order?.name.trim() || "Untitled order" : "New order";

  if (!d.loaded || !order) {
    return (
      <Dialog title={title} size="wide" onClose={onClose}>
        <div ref={rootRef} className="om om-empty">
          {!d.loaded ? (
            <PageLoading label="Loading order" />
          ) : (
            <>
              {d.error ? <Banner tone="error">{d.error}</Banner> : null}
              <p>
                <strong>{id ? "This order no longer exists." : "Finish a layout first."}</strong>{" "}
                {id ? "It may have been deleted, or the workspace was restored from a backup." : "Orders are built from a layout that has its parts, sizes and PNG presets in place."}
              </p>
            </>
          )}
        </div>
      </Dialog>
    );
  }

  const totals = sizeTotals(order, profile);
  const isLast = step === 3;
  // On the last step, say what still stops the run, even when it belongs to an earlier step.
  const firstBlocked = ([1, 2, 3] as OrderStep[]).find((s) => blockers[s]);
  const reason = isLast
    ? firstBlocked
      ? firstBlocked === 3
        ? blockers[3]
        : `${STEP_LABELS[firstBlocked]}: ${blockers[firstBlocked]}`
      : ""
    : tried
      ? blockers[step]
      : "";
  const runLabel = order.designId ? "Run order" : "Run in Photoshop";

  return (
    <>
      <Dialog
        title={title}
        size="wide"
        onClose={requestClose}
        initialFocus=".om-steps .on"
        footer={
          <div className="om-foot">
            <button type="button" className="btn ghost" onClick={() => void fullScreen()} disabled={d.saving} title="Open this order in the full-page editor">
              <Maximize2 aria-hidden="true" /> Open full screen
            </button>
            <span className="om-status" aria-live="polite">
              {d.dirty ? "Unsaved changes" : id ? "All changes saved" : ""}
            </span>
            <span className="spacer" />
            {reason ? (
              <span className="om-reason" role="status">
                {reason}
              </span>
            ) : null}
            {step > 1 ? (
              <button type="button" className="btn" onClick={() => setStep(moveStep(step, "back", ""))}>
                Back
              </button>
            ) : null}
            {isLast ? (
              <>
                <button type="button" className="btn" disabled={d.saving || (!d.dirty && Boolean(id))} onClick={() => void save()} title="Save (Ctrl+S)">
                  {d.saving ? <Loader2 className="spin" aria-hidden="true" /> : null}
                  Save for later
                </button>
                <button type="button" className="btn primary" disabled={!profile} aria-disabled={Boolean(firstBlocked)} data-blocked={firstBlocked ? "" : undefined} onClick={() => void run()}>
                  <Play aria-hidden="true" /> {runLabel}
                </button>
              </>
            ) : (
              <button type="button" className="btn primary" aria-disabled={Boolean(blockers[step])} data-blocked={blockers[step] ? "" : undefined} onClick={next}>
                Next: {STEP_LABELS[(step + 1) as OrderStep]}
              </button>
            )}
          </div>
        }
      >
        <div ref={rootRef} className="om" data-step={step}>
          <nav className="om-steps" aria-label="Order steps">
            {step > 1 ? (
              <button type="button" className="om-back" aria-label={`Back to ${STEP_LABELS[(step - 1) as OrderStep]}`} onClick={() => setStep(moveStep(step, "back", ""))}>
                <ArrowLeft aria-hidden="true" />
              </button>
            ) : (
              <span className="om-back-space" aria-hidden="true" />
            )}
            {([1, 2, 3] as OrderStep[]).map((s, i) => {
              const done = s < step && !blockers[s];
              return (
                <span key={s} className="om-step-wrap">
                  {i ? <span className="om-step-line" data-done={s <= step ? "" : undefined} aria-hidden="true" /> : null}
                  <button
                    type="button"
                    className={s === step ? "om-step on" : done ? "om-step done" : "om-step"}
                    aria-current={s === step ? "step" : undefined}
                    onClick={() => go(s)}
                  >
                    <span className="om-step-dot" aria-hidden="true">
                      {done ? <Check /> : s}
                    </span>
                    {STEP_LABELS[s]}
                  </button>
                </span>
              );
            })}
          </nav>
          {d.error ? (
            <Banner tone="error" title="Could not save the order" onClose={() => d.setError("")}>
              {d.error}
            </Banner>
          ) : null}
          {!profile ? (
            <Banner tone="warn" title="The layout for this order was deleted">
              Pick another layout. The rows will be cleared because the fields and sizes differ.
            </Banner>
          ) : null}
          <div className="om-body" ref={bodyRef}>
            {step === 1 ? <ProjectStep d={d} /> : step === 2 ? <PlayersStep d={d} totalsText={totals.text} /> : <OutputStep d={d} onJump={go} />}
          </div>
        </div>
      </Dialog>
      {leaving ? (
        <Dialog
          title="Save this order?"
          onClose={() => setLeaving(false)}
          initialFocus=".dialog-foot .btn.primary"
          footer={
            <>
              <button type="button" className="btn" onClick={() => setLeaving(false)}>
                Keep editing
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  setLeaving(false);
                  onClose();
                }}
              >
                Discard
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={d.saving}
                onClick={async () => {
                  const ok = await d.save();
                  setLeaving(false);
                  if (ok) {
                    toast("Order saved.");
                    onClose();
                  }
                }}
              >
                Save
              </button>
            </>
          }
        >
          <p>You have changes that are not saved yet. Save them as a draft you can run later, or discard them.</p>
        </Dialog>
      ) : null}
    </>
  );
}

type Draft = ReturnType<typeof useOrderDraft>;

/* ---------- 1 Project ---------- */
function ProjectStep({ d }: { d: Draft }) {
  const newProject = useNewProject(d);
  const order = d.order!;
  const ready = d.profiles.filter(profileReuseReady);
  const other = d.profiles.filter((p) => !profileReuseReady(p));
  return (
    <div className="om-step-body">
      <section>
        <h3 className="om-h">Layout</h3>
        <div className="om-layouts" role="radiogroup" aria-label="Layout">
          {ready.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={p.id === order.profileId}
              className={p.id === order.profileId ? "om-layout on" : "om-layout"}
              disabled={d.running}
              onClick={() => p.id !== order.profileId && void d.changeLayout(p.id)}
            >
              <GarmentThumb profile={p} width={120} height={72} />
              <span className="om-layout-name">{p.name || "Untitled"}</span>
            </button>
          ))}
          {other.length ? (
            <span className="om-note">
              {plural(other.length, "layout")} not finished yet {other.length === 1 ? "isn't" : "aren't"} shown.
            </span>
          ) : null}
        </div>
      </section>

      <section>
        <div className="om-row">
          <h3 className="om-h" id="order-design-source">
            Print from
          </h3>
          <SourceToggle d={d} />
        </div>
        {d.source === "studio" ? (
          d.layoutDesigns.length ? (
            <div className="om-projects" role="radiogroup" aria-label="Project">
              {d.layoutDesigns.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  role="radio"
                  aria-checked={order.designId === x.id}
                  className={order.designId === x.id ? "om-project on" : "om-project"}
                  onClick={() => d.patch({ designId: x.id })}
                >
                  <GarmentThumb profile={d.profile ?? undefined} design={x} width={200} height={120} style={designTileGradient(x)} />
                  {order.designId === x.id ? (
                    <span className="om-tick" aria-hidden="true">
                      <Check />
                    </span>
                  ) : null}
                  <span className="om-project-name">{x.name}</span>
                  <span className="om-project-meta">Edited {relativeTime(x.updatedAt)}</span>
                </button>
              ))}
              <button type="button" className="om-project om-new" onClick={() => void newProject()}>
                <span className="om-new-face">
                  <Plus aria-hidden="true" />
                </span>
                <span className="om-project-name">New project</span>
                <span className="om-project-meta">Opens in Studio</span>
              </button>
            </div>
          ) : (
            <div className="om-empty-box">
              <p>No projects for this layout yet. Make one in Studio, or print from a Photoshop file instead.</p>
              <button type="button" className="btn" onClick={() => void newProject()}>
                <Plus aria-hidden="true" /> New project
              </button>
            </div>
          )
        ) : (
          <div className="form-grid om-psd">
            <PsdFileField d={d} />
            <p className="hint span-2">
              <FileImage aria-hidden="true" className="om-inline-icon" /> Runs in Photoshop on this PC. Studio projects are produced inside the app instead.
            </p>
          </div>
        )}
        {order.designId && !d.orderDesign ? <p className="field-error">The chosen project was deleted. Pick another.</p> : null}
      </section>
    </div>
  );
}

/* ---------- 2 Players ---------- */
function PlayersStep({ d, totalsText }: { d: Draft; totalsText: string }) {
  return (
    <div className="om-step-body">
      <p className="om-lead">One row per garment. Type the names and numbers, pick each size, or paste the list from a spreadsheet.</p>
      <OrderRowsTable d={d} sizeChips heading={false} footNote={<span className="om-total num">{totalsText}</span>} />
    </div>
  );
}

/* ---------- 3 Output ---------- */
function OutputStep({ d, onJump }: { d: Draft; onJump: (s: OrderStep) => void }) {
  const order = d.order!;
  const totals = sizeTotals(order, d.profile);
  return (
    <div className="om-output">
      <div className="om-output-main">
        <div className="om-summary">
          <button type="button" onClick={() => onJump(1)}>
            <small>Print from</small>
            <span>{order.designId ? d.orderDesign?.name ?? "Deleted project" : order.designTemplatePath ? order.designTemplatePath.split(/[\\/]/).pop() : "Not chosen"}</span>
          </button>
          <button type="button" onClick={() => onJump(2)}>
            <small>Players</small>
            <span className="num">{totals.text}</span>
          </button>
        </div>
        <div className="form-grid">
          <NameField d={d} autoFocus={!d.id} />
          <CustomerField d={d} />
          <SaveAsField d={d} />
          <div className="field" aria-hidden="true" />
          <OutputFolderField d={d} />
          <NamingField d={d} />
        </div>
      </div>
      <aside className="om-output-side" aria-label="Run checks">
        <OrderChecklist d={d} onJump={onJump} />
        <FileNamesCard d={d} />
      </aside>
    </div>
  );
}
