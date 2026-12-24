import { useEffect, useState } from "react";
import { CheckCircle2, Circle, FolderOpen, Loader2, XCircle } from "lucide-react";
import type { AutomationJob } from "@shared/types";
import { Banner, Dialog } from "../kit";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";
import type { RunState } from "./useOrderDraft";

/**
 * What a run shows while it works and when it ends. The full page puts it in its own dialog (`RunDialog`);
 * the order dialog shows the same pieces in place of its steps.
 */

export function runTitle(run: RunState): string {
  if (run.phase === "running") return run.builtin ? "Producing the order" : "Running in Photoshop";
  if (run.phase === "error") return "The run did not finish";
  if (run.job.status === "completed") return "Run finished";
  return run.job.status === "cancelled" ? "Run cancelled" : "Run finished with problems";
}

export function RunBody({ run }: { run: RunState }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (run.phase !== "running") return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [run.phase]);

  if (run.phase === "running" && run.builtin) return <BuiltinProgress run={run} />;

  if (run.phase === "running") {
    const secs = Math.max(0, Math.round((now - run.startedAt) / 1000));
    return (
      <div className="run-panel" aria-live="polite">
        <p>Producing {plural(run.total, "file")} per file type. Keep Photoshop open and don't click inside it until this finishes.</p>
        <div className="progress indeterminate" role="progressbar" aria-label="Run in progress" />
        <div className="run-stages">
          <div className="run-stage done">
            <CheckCircle2 aria-hidden="true" /> Order saved
          </div>
          <div className="run-stage current">
            <Loader2 className="spin" aria-hidden="true" /> Photoshop is placing the designs · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
          </div>
          <div className="run-stage">
            <Circle aria-hidden="true" /> Collect the results
          </div>
        </div>
        <p className="hint">If Photoshop shows a dialog, close it there. The run continues by itself.</p>
      </div>
    );
  }

  if (run.phase === "error") {
    return (
      <>
        <Banner tone="error">{run.message}</Banner>
        <p>
          Common fixes: check the layout's PNG presets and the output folder still exist. For Photoshop orders, close any open dialog in Photoshop and check the
          design file, then run again.
        </p>
      </>
    );
  }

  const done = run.job.items.filter((i) => i.status === "completed").length;
  const failed = run.job.items.filter((i) => i.status === "failed");
  const ok = run.job.status === "completed";
  return (
    <>
      <div className="run-stages">
        <div className={ok ? "run-stage done" : "run-stage current"}>
          {ok ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" style={{ color: "var(--bad)" }} />}
          {done} of {run.job.items.length} garments produced
        </div>
      </div>
      {failed.length ? (
        <Banner tone="error" title={`${plural(failed.length, "garment")} failed`}>
          <ul>
            {[...new Set(failed.map((f) => f.error?.message ?? "Unknown error"))].slice(0, 4).map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Banner>
      ) : null}
    </>
  );
}

/** Buttons under a finished run; nothing while it runs (the run can't be left half-way). */
export function RunFooter({
  run,
  outputFolder,
  onClose,
  onDetails,
  closeLabel = "Close",
}: {
  run: RunState;
  outputFolder: string;
  onClose: () => void;
  onDetails: (jobId: string) => void;
  closeLabel?: string;
}) {
  if (run.phase === "running") return null;
  if (run.phase === "error")
    return (
      <button className="btn primary" type="button" onClick={onClose}>
        {closeLabel}
      </button>
    );
  return (
    <>
      <button className="btn" type="button" onClick={() => onDetails(run.job.id)}>
        Run details
      </button>
      {outputFolder ? (
        <button
          className="btn primary"
          type="button"
          onClick={() => {
            void api().system.openPath(outputFolder);
            onClose();
          }}
        >
          <FolderOpen aria-hidden="true" /> Open output folder
        </button>
      ) : (
        <button className="btn primary" type="button" onClick={onClose}>
          {closeLabel}
        </button>
      )}
    </>
  );
}

export function RunDialog({ run, outputFolder, onClose, onDetails }: { run: RunState; outputFolder: string; onClose: () => void; onDetails: (jobId: string) => void }) {
  const running = run.phase === "running";
  return (
    <Dialog
      title={runTitle(run)}
      onClose={running ? () => undefined : onClose}
      locked={running}
      initialFocus={running ? ".dialog-body" : undefined}
      footer={running ? undefined : <RunFooter run={run} outputFolder={outputFolder} onClose={onClose} onDetails={onDetails} />}
    >
      <RunBody run={run} />
    </Dialog>
  );
}

/** Progress for orders rendered by the built-in renderer: real per-garment progress and a Cancel button. */
function BuiltinProgress({ run }: { run: Extract<RunState, { phase: "running" }> }) {
  const [job, setJob] = useState<AutomationJob | null>(null);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    if (!run.orderId) return;
    let alive = true;
    const tick = async () => {
      const jobs = await api().jobs.list().catch(() => [] as AutomationJob[]);
      const found = jobs.find((j) => j.orderId === run.orderId && j.status === "running" && Date.parse(j.createdAt) >= run.startedAt - 5000);
      if (alive && found) setJob(found);
    };
    void tick();
    const t = window.setInterval(() => void tick(), 500);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [run.orderId, run.startedAt]);
  const total = job?.items.length ?? run.total;
  const done = job?.items.filter((i) => i.status === "completed" || i.status === "failed").length ?? 0;
  const failed = job?.items.filter((i) => i.status === "failed").length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="run-panel" aria-live="polite">
      <p>
        {done < total ? `Garment ${Math.min(done + 1, total)} of ${total}` : `${total} of ${total} garments`} · built-in renderer, no Photoshop needed.
      </p>
      <div className="progress" role="progressbar" aria-label="Garments produced" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="hint">
        Each file is checked against the layout's preset sizes and DPI as it is saved.
        {failed ? ` ${plural(failed, "garment")} failed so far; the run carries on with the rest.` : ""}
      </p>
      <div className="run-actions">
        <button
          className="btn"
          type="button"
          disabled={!job || cancelling}
          onClick={() => {
            if (!job) return;
            setCancelling(true);
            void api().jobs.cancel(job.id);
          }}
        >
          {cancelling ? "Stopping after this garment…" : "Cancel"}
        </button>
      </div>
    </div>
  );
}
