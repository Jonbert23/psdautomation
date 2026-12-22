import fs from "node:fs";
import path from "node:path";
import { checkBatch, cleanDecisions, SAFE_REVIEW_ID, sortBatches, type ReviewBatchState, type ReviewDecision, type ReviewStatus } from "../shared/review";

/**
 * Review batches on this computer (see shared/review.ts): <userData>/library/review/<batch>/batch.json from
 * scripts/library/review.py, and decisions.json beside it, written here.
 */
export class ReviewStore {
  private readonly dir: string;

  constructor(userDataDir: string) {
    this.dir = path.join(userDataDir, "library", "review");
  }

  /** Every readable batch with its decisions; broken ones are listed in `skipped` with the reason. */
  list(): { batches: ReviewBatchState[]; skipped: { folder: string; reason: string }[] } {
    if (!fs.existsSync(this.dir)) return { batches: [], skipped: [] };
    const batches: ReviewBatchState[] = [];
    const skipped: { folder: string; reason: string }[] = [];
    for (const folder of fs.readdirSync(this.dir)) {
      const file = path.join(this.dir, folder, "batch.json");
      if (!fs.existsSync(file)) continue;
      try {
        const batch = checkBatch(JSON.parse(fs.readFileSync(file, "utf8")));
        if (batch.id !== folder) throw new Error(`The folder is named ${folder} but the batch says ${batch.id}.`);
        batches.push({ batch, decisions: cleanDecisions(batch, readJson(path.join(this.dir, folder, "decisions.json"))) });
      } catch (e) {
        skipped.push({ folder, reason: (e as Error).message });
      }
    }
    return { batches: sortBatches(batches), skipped };
  }

  /** Add a new batch (a batch import in the app); its id must be new. */
  create(raw: unknown): ReviewBatchState {
    const batch = checkBatch(raw);
    const folder = path.join(this.dir, batch.id);
    if (fs.existsSync(folder)) throw new Error(`There is already a batch ${batch.id}.`);
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, "batch.json");
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(batch));
    fs.renameSync(tmp, file);
    return { batch, decisions: {} };
  }

  /** Set (or with status null, clear) the verdict on items of one batch. Returns the batch as it now stands. */
  decide(batchId: string, changes: { itemId: string; status: ReviewStatus | null; note?: string; label?: string; group?: string }[]): ReviewBatchState {
    const state = this.read(batchId);
    const now = new Date().toISOString();
    for (const c of changes) {
      if (!state.batch.items.some((i) => i.id === c.itemId)) throw new Error(`Batch ${batchId} has no item ${c.itemId}.`);
      if (c.status === null) {
        if (state.decisions[c.itemId]?.added) throw new Error("It is already in the library; remove it there first.");
        delete state.decisions[c.itemId];
        continue;
      }
      const old = state.decisions[c.itemId];
      const next: ReviewDecision = { ...old, status: c.status, at: now };
      for (const k of ["note", "label", "group"] as const) {
        const v = c[k];
        if (v === undefined) continue;
        if (v.trim()) next[k] = v.trim().slice(0, k === "note" ? 2000 : 80);
        else delete next[k];
      }
      state.decisions[c.itemId] = next;
    }
    return this.save(state);
  }

  /** Record that items went into the library (library ids by item). */
  markAdded(batchId: string, ids: Record<string, string>): ReviewBatchState {
    const state = this.read(batchId);
    for (const [itemId, libId] of Object.entries(ids)) {
      const d = state.decisions[itemId];
      if (d?.status === "approved") d.added = libId;
    }
    return this.save(state);
  }

  private read(batchId: string): ReviewBatchState {
    if (!SAFE_REVIEW_ID.test(batchId)) throw new Error("Unknown batch.");
    const folder = path.join(this.dir, batchId);
    const batch = checkBatch(JSON.parse(fs.readFileSync(path.join(folder, "batch.json"), "utf8")));
    return { batch, decisions: cleanDecisions(batch, readJson(path.join(folder, "decisions.json"))) };
  }

  private save(state: ReviewBatchState): ReviewBatchState {
    const file = path.join(this.dir, state.batch.id, "decisions.json");
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state.decisions, null, 1));
    fs.renameSync(tmp, file);
    return state;
  }
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}
