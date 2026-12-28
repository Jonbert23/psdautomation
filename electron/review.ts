import fs from "node:fs";
import path from "node:path";
import {
  checkBatch,
  cleanDecisions,
  lightItem,
  MAX_PREVIEW_CHARS,
  PREVIEW_URL,
  SAFE_REVIEW_ID,
  sortBatches,
  type GeneratedQueued,
  type ReviewBatch,
  type ReviewBatchState,
  type ReviewDecision,
  type ReviewStatus,
} from "../shared/review";

/**
 * Review batches on this computer (see shared/review.ts): <userData>/library/review/<batch>/batch.json from
 * scripts/library/review.py or a batch import, decisions.json beside it, written here, and previews.json (the cards'
 * small pictures, made by the Review page).
 *
 * Batches can be huge (an imported template can be 100 MB), so lists never carry artwork: each batch's light copy
 * (`lightItem`) is kept in summary.json beside it and in memory, and redone only when batch.json changes. The whole
 * batch is read only when it is opened (`batch`).
 */
export class ReviewStore {
  private readonly dir: string;
  private readonly light = new Map<string, { key: string; batch: ReviewBatch }>();

  constructor(userDataDir: string) {
    this.dir = path.join(userDataDir, "library", "review");
  }

  /** Every readable batch without its artwork (first previews only), with decisions; broken ones in `skipped`. */
  list(): { batches: ReviewBatchState[]; skipped: { folder: string; reason: string }[] } {
    if (!fs.existsSync(this.dir)) return { batches: [], skipped: [] };
    const batches: ReviewBatchState[] = [];
    const skipped: { folder: string; reason: string }[] = [];
    for (const folder of fs.readdirSync(this.dir)) {
      if (!SAFE_REVIEW_ID.test(folder) || !fs.existsSync(path.join(this.dir, folder, "batch.json"))) continue;
      try {
        const batch = this.lightBatch(folder);
        const previews = this.previews(folder);
        // The list shows three pictures per batch; the rest come with the batch.
        const items = batch.items.map((it, i) => (i < 3 && previews[it.id] ? { ...it, preview: previews[it.id] } : it));
        batches.push({ batch: { ...batch, items }, decisions: cleanDecisions(batch, readJson(path.join(this.dir, folder, "decisions.json"))) });
      } catch (e) {
        skipped.push({ folder, reason: (e as Error).message });
      }
    }
    return { batches: sortBatches(batches), skipped };
  }

  /** Every batch in full, artwork included (a batch import uses it to skip assets already waiting here). Slow. */
  listFull(): ReviewBatchState[] {
    if (!fs.existsSync(this.dir)) return [];
    const out: ReviewBatchState[] = [];
    for (const folder of fs.readdirSync(this.dir)) {
      if (!SAFE_REVIEW_ID.test(folder) || !fs.existsSync(path.join(this.dir, folder, "batch.json"))) continue;
      try {
        out.push(this.read(folder));
      } catch {
        // Unreadable: the list reports it.
      }
    }
    return out;
  }

  /** One batch in full, with every preview made so far. */
  batch(batchId: string): ReviewBatchState {
    const state = this.read(batchId);
    const previews = this.previews(batchId);
    return { ...state, batch: { ...state.batch, items: state.batch.items.map((it) => (previews[it.id] ? { ...it, preview: previews[it.id] } : it)) } };
  }

  /** Add a new batch (a batch import or generated designs); its id must be new. Returns it without artwork. */
  create(raw: unknown): ReviewBatchState {
    const batch = checkBatch(raw);
    const folder = path.join(this.dir, batch.id);
    if (fs.existsSync(folder)) throw new Error(`There is already a batch ${batch.id}.`);
    fs.mkdirSync(folder, { recursive: true });
    // Previews and colours are the app's own; they never go into batch.json.
    const clean = { ...batch, items: batch.items.map(({ preview, colors, ...it }) => (void preview, void colors, it)) };
    writeAtomic(path.join(folder, "batch.json"), JSON.stringify(clean));
    return { batch: this.lightBatch(batch.id), decisions: {} };
  }

  /** Set (or with status null, clear) the verdict on items of one batch. Returns the batch, without artwork. */
  decide(batchId: string, changes: { itemId: string; status: ReviewStatus | null; note?: string; label?: string; group?: string }[]): ReviewBatchState {
    const state = this.lightState(batchId);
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
    const state = this.lightState(batchId);
    for (const [itemId, libId] of Object.entries(ids)) {
      const d = state.decisions[itemId];
      if (d?.status === "approved") d.added = libId;
    }
    return this.save(state);
  }

  /** The saved previews of one batch (small; the cards need nothing else). */
  previewsOf(batchId: string): Record<string, string> {
    if (!SAFE_REVIEW_ID.test(batchId)) return {};
    return this.previews(batchId);
  }

  /** Keep a card's small picture (made by the Review page) so it is never drawn again. */
  setPreview(batchId: string, itemId: string, dataUrl: string): boolean {
    if (!SAFE_REVIEW_ID.test(batchId) || !SAFE_REVIEW_ID.test(itemId)) return false;
    if (typeof dataUrl !== "string" || dataUrl.length > MAX_PREVIEW_CHARS || !PREVIEW_URL.test(dataUrl)) return false;
    if (!this.lightBatch(batchId).items.some((i) => i.id === itemId)) return false;
    const previews = this.previews(batchId);
    previews[itemId] = dataUrl;
    writeAtomic(path.join(this.dir, batchId, "previews.json"), JSON.stringify(previews));
    return true;
  }

  /* ───────── designs from the generator, waiting to become a review batch ───────── */

  private get queueFile() {
    return path.join(this.dir, "generated-queue.json");
  }

  /** Called when the generator keeps new vector designs (template admin only). */
  queueGenerated(entries: GeneratedQueued[]): void {
    if (!entries.length) return;
    fs.mkdirSync(this.dir, { recursive: true });
    const now = this.generatedQueue();
    const ids = new Set(now.map((e) => e.id));
    writeAtomic(this.queueFile, JSON.stringify([...now, ...entries.filter((e) => !ids.has(e.id))].slice(-200)));
  }

  generatedQueue(): GeneratedQueued[] {
    const raw = readJson(this.queueFile);
    return Array.isArray(raw) ? (raw as GeneratedQueued[]).filter((e) => e && typeof e.id === "string" && typeof e.path === "string") : [];
  }

  /** The queued designs with their SVG source (a few at a time; files that are gone are dropped). */
  takeGenerated(limit = 10): (GeneratedQueued & { svg: string })[] {
    const out: (GeneratedQueued & { svg: string })[] = [];
    const missing: string[] = [];
    for (const e of this.generatedQueue()) {
      if (out.length >= limit) break;
      try {
        out.push({ ...e, svg: fs.readFileSync(e.path, "utf8") });
      } catch {
        missing.push(e.id);
      }
    }
    if (missing.length) this.clearGenerated(missing);
    return out;
  }

  clearGenerated(ids: string[]): void {
    const drop = new Set(ids);
    const all = this.generatedQueue();
    // Designs other accounts sent are copies made for the review: removed once they are in a batch.
    const incoming = path.join(this.dir, "incoming") + path.sep;
    for (const e of all) if (drop.has(e.id) && path.resolve(e.path).startsWith(incoming)) fs.rmSync(e.path, { force: true });
    const left = all.filter((e) => !drop.has(e.id));
    if (left.length) writeAtomic(this.queueFile, JSON.stringify(left));
    else fs.rmSync(this.queueFile, { force: true });
  }

  /* ───────── storage ───────── */

  private read(batchId: string): ReviewBatchState {
    if (!SAFE_REVIEW_ID.test(batchId)) throw new Error("Unknown batch.");
    const folder = path.join(this.dir, batchId);
    const batch = checkBatch(JSON.parse(fs.readFileSync(path.join(folder, "batch.json"), "utf8")));
    if (batch.id !== batchId) throw new Error(`The folder is named ${batchId} but the batch says ${batch.id}.`);
    return { batch, decisions: cleanDecisions(batch, readJson(path.join(folder, "decisions.json"))) };
  }

  /** The batch without artwork: from memory, else summary.json, else made from batch.json (once per change). */
  private lightBatch(batchId: string): ReviewBatch {
    if (!SAFE_REVIEW_ID.test(batchId)) throw new Error("Unknown batch.");
    const folder = path.join(this.dir, batchId);
    const st = fs.statSync(path.join(folder, "batch.json"));
    const key = `${st.size}:${Math.round(st.mtimeMs)}`;
    const hit = this.light.get(batchId);
    if (hit?.key === key) return hit.batch;
    const summaryFile = path.join(folder, "summary.json");
    const saved = readJson(summaryFile) as { key?: string; batch?: ReviewBatch };
    let batch: ReviewBatch;
    if (saved.key === key && saved.batch && Array.isArray(saved.batch.items)) batch = saved.batch;
    else {
      const full = this.read(batchId).batch;
      batch = { ...full, items: full.items.map((it) => lightItem(it)) };
      try {
        writeAtomic(summaryFile, JSON.stringify({ key, batch }));
      } catch {
        // A read-only folder: it is made again next time.
      }
    }
    this.light.set(batchId, { key, batch });
    return batch;
  }

  private lightState(batchId: string): ReviewBatchState {
    const batch = this.lightBatch(batchId);
    return { batch, decisions: cleanDecisions(batch, readJson(path.join(this.dir, batchId, "decisions.json"))) };
  }

  private previews(batchId: string): Record<string, string> {
    const raw = readJson(path.join(this.dir, batchId, "previews.json"));
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, string>) : {};
  }

  private save(state: ReviewBatchState): ReviewBatchState {
    writeAtomic(path.join(this.dir, state.batch.id, "decisions.json"), JSON.stringify(state.decisions, null, 1));
    return state;
  }
}

function writeAtomic(file: string, text: string) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}
