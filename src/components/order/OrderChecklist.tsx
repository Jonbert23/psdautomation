import { AlertTriangle, CheckCircle2, Circle, FolderOpen } from "lucide-react";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";
import type { OrderStep } from "./orderSteps";
import type { OrderDraft } from "./useOrderDraft";

/** "Before you run": what is done and what still needs fixing. In the dialog each open item jumps to its step. */
export function OrderChecklist({ d, onJump }: { d: OrderDraft; onJump?: (step: OrderStep) => void }) {
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Before you run</h2>
          <p>{d.allOk ? "Everything is ready." : "Fix these, then run."}</p>
        </div>
      </div>
      <div className="card-body">
        <ul className="check-list-v">
          {d.checklist.map((c) => (
            <li key={c.text} className={c.ok ? "check-item ok" : "check-item bad"}>
              {c.ok ? <CheckCircle2 aria-hidden="true" /> : <Circle aria-hidden="true" />}
              <span>
                <span className="sr-only">{c.ok ? "Done: " : "To do: "}</span>
                {!c.ok && onJump ? (
                  <button type="button" className="link-btn" onClick={() => onJump(c.step)}>
                    {c.text}
                  </button>
                ) : (
                  c.text
                )}
              </span>
            </li>
          ))}
        </ul>
        {d.showErrors && d.issues.some((i) => i.path.startsWith("items.")) ? (
          <ul className="hint" style={{ marginTop: 10, paddingLeft: 16, listStyle: "disc" }}>
            {d.issues
              .filter((i) => i.path.startsWith("items."))
              .slice(0, 5)
              .map((i) => {
                const n = Number(i.path.split(".")[1]) + 1;
                return <li key={i.path + i.code}>{i.message.startsWith("Row") ? i.message : `Row ${n}: ${i.message}`}</li>;
              })}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

export function FileNamesCard({ d }: { d: OrderDraft }) {
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>File names</h2>
          <p>{plural(d.names.length, "file")} per type</p>
        </div>
      </div>
      <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {d.names.slice(0, 3).map((n, i) => (
          <div key={`${n}-${i}`} className="name-preview">
            {n}
          </div>
        ))}
        {d.names.length > 3 ? <span className="hint">and {d.names.length - 3} more</span> : null}
        {d.collisions.length > 0 ? (
          <p className="check-item bad" style={{ marginTop: 6 }}>
            <AlertTriangle aria-hidden="true" style={{ color: "var(--warn)" }} />
            <span>
              {plural(d.collisions.length, "file name")} repeat, so later files overwrite earlier ones. Add a token like <code>{"{item}"}</code> to the pattern.
            </span>
          </p>
        ) : null}
      </div>
    </section>
  );
}

export function LastRunCard({ d, onDetails }: { d: OrderDraft; onDetails: (jobId: string) => void }) {
  const job = d.lastJob;
  if (!job || !d.order) return null;
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Last run</h2>
          <p>
            {job.items.filter((i) => i.status === "completed").length} of {plural(job.items.length, "garment")} produced
          </p>
        </div>
        <span className={`badge ${job.status === "completed" ? "ok" : job.status === "failed" ? "bad" : "active"}`}>
          {job.status === "completed" ? "Done" : job.status === "failed" ? "Failed" : "Running"}
        </span>
      </div>
      <div className="card-body btn-row">
        <button className="btn sm" type="button" onClick={() => onDetails(job.id)}>
          Details
        </button>
        {d.order.outputFolder ? (
          <button className="btn sm" type="button" onClick={() => void api().system.openPath(d.order!.outputFolder)}>
            <FolderOpen aria-hidden="true" /> Open folder
          </button>
        ) : null}
      </div>
    </section>
  );
}
