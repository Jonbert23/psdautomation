import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { batchStage, checkBatch, cleanDecisions, libraryId, sortBatches, tally, toAdditions, type ReviewBatch, type ReviewBatchState } from "../shared/review";
import { checkAdditions } from "../shared/importedLibrary";
import { promotedId } from "../shared/libraryCloud";
import { ReviewStore } from "../electron/review";
import sample from "../src/dev/reviewSample.json";

const art = { vw: 10, vh: 20, groups: [{ color: "#1c1917", d: "M0 0L10 0L10 20Z", original: "#1c1917", share: 0 }] };
const batch = (id = "b1", extra: Partial<ReviewBatch> = {}): ReviewBatch => ({
  id,
  title: "Test batch",
  createdAt: "2026-12-15T10:00:00Z",
  items: [
    { id: "01", kind: "element", label: "Blade", group: "Side panels & frames", art },
    { id: "02", kind: "background", label: "Grunge", group: "Grunge", art },
    { id: "03", kind: "pattern", label: "Dots", group: "Dots", tile: { w: 8, h: 8, d: "M0 0L4 0L4 4Z" } },
  ],
  ...extra,
});

describe("checkBatch", () => {
  it("accepts the sample batch the dev mock shows", () => {
    expect(checkBatch(sample).items).toHaveLength(10);
  });
  it("refuses broken batches with a plain reason", () => {
    expect(() => checkBatch({ ...batch(), id: "../etc" })).toThrow(/valid id/);
    expect(() => checkBatch({ ...batch(), items: [] })).toThrow(/no items/);
    expect(() => checkBatch(batch("b1", { items: [{ ...batch().items[0], art: undefined }] }))).toThrow(/no artwork/);
    expect(() => checkBatch(batch("b1", { items: [batch().items[0], batch().items[0]] }))).toThrow(/repeated id/);
    expect(() => checkBatch(batch("b1", { items: [{ ...batch().items[0], sketch: "javascript:alert(1)" }] }))).toThrow(/sketch/);
  });
});

describe("decisions", () => {
  it("keeps only well-formed verdicts for items of the batch", () => {
    const d = cleanDecisions(batch(), { "01": { status: "approved", at: "x" }, "99": { status: "approved" }, "02": { status: "maybe" }, "03": { status: "changes", note: "  thinner  " } });
    expect(Object.keys(d)).toEqual(["01", "03"]);
    expect(d["03"].note).toBe("thinner");
  });
  it("tallies and stages a batch", () => {
    const s: ReviewBatchState = { batch: batch(), decisions: { "01": { status: "approved", at: "" } } };
    expect(tally(s)).toMatchObject({ total: 3, approved: 1, open: 2, toAdd: 1 });
    expect(batchStage(tally(s))).toBe("waiting");
    s.decisions["02"] = { status: "rejected", at: "" };
    s.decisions["03"] = { status: "changes", at: "", note: "x" };
    expect(batchStage(tally(s))).toBe("to-add");
    s.decisions["01"].added = "ielm_b1_01";
    expect(batchStage(tally(s))).toBe("done");
  });
  it("lists batches waiting for a verdict first, newest first", () => {
    const done: ReviewBatchState = { batch: batch("old", { createdAt: "2026-12-16T00:00:00Z" }), decisions: { "01": { status: "rejected", at: "" }, "02": { status: "rejected", at: "" }, "03": { status: "rejected", at: "" } } };
    const a: ReviewBatchState = { batch: batch("a", { createdAt: "2026-12-14T00:00:00Z" }), decisions: {} };
    const b: ReviewBatchState = { batch: batch("b", { createdAt: "2026-12-15T00:00:00Z" }), decisions: {} };
    expect(sortBatches([done, a, b]).map((s) => s.batch.id)).toEqual(["b", "a", "old"]);
  });
});

describe("toAdditions", () => {
  it("turns approved items into library additions with the reviewer's name and category", () => {
    const s: ReviewBatchState = {
      batch: batch(),
      decisions: { "01": { status: "approved", at: "", label: "Twin blades", group: "Blades & swooshes" }, "02": { status: "approved", at: "" }, "03": { status: "approved", at: "", added: "x" } },
    };
    const { additions, ids } = toAdditions(s);
    expect(() => checkAdditions(additions)).not.toThrow();
    expect(additions.shapes?.[0]).toMatchObject({ id: "ielm_b1_01", label: "Twin blades", group: "Blades & swooshes", imported: true });
    expect(additions.backgrounds?.[0].id).toBe("ibg_b1_02");
    expect(additions.patterns).toEqual([]); // already in the library
    expect(ids).toEqual({ "01": "ielm_b1_01", "02": "ibg_b1_02" });
  });
  it("gives ids that publish under es-up-…", () => {
    expect(promotedId("element", libraryId("element", "b20261216a", "07"))).toBe("es-up-e-b20261216a-07");
  });
  it("passes the library's own checks for patterns too", () => {
    const s: ReviewBatchState = { batch: batch(), decisions: { "03": { status: "approved", at: "" } } };
    expect(() => checkAdditions(toAdditions(s).additions)).not.toThrow();
  });
});

describe("ReviewStore", () => {
  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "review-"));
    const folder = path.join(dir, "library", "review", "b1");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "batch.json"), JSON.stringify(batch()));
    fs.mkdirSync(path.join(dir, "library", "review", "broken"));
    fs.writeFileSync(path.join(dir, "library", "review", "broken", "batch.json"), "{not json");
    return { dir, store: new ReviewStore(dir), folder };
  }
  it("lists batches and reports the broken ones", () => {
    const { store } = setup();
    const r = store.list();
    expect(r.batches.map((b) => b.batch.id)).toEqual(["b1"]);
    expect(r.skipped.map((s) => s.folder)).toEqual(["broken"]);
  });
  it("saves verdicts beside the batch, clears them, and records what went into the library", () => {
    const { store, folder } = setup();
    store.decide("b1", [{ itemId: "01", status: "changes", note: " sharper tips " }, { itemId: "02", status: "approved", label: "Rough grunge" }]);
    const saved = JSON.parse(fs.readFileSync(path.join(folder, "decisions.json"), "utf8"));
    expect(saved["01"]).toMatchObject({ status: "changes", note: "sharper tips" });
    expect(saved["02"].label).toBe("Rough grunge");
    store.decide("b1", [{ itemId: "01", status: null }]);
    store.markAdded("b1", { "02": "ibg_b1_02" });
    const list = store.list().batches[0];
    expect(list.decisions["01"]).toBeUndefined();
    expect(list.decisions["02"].added).toBe("ibg_b1_02");
    expect(() => store.decide("b1", [{ itemId: "02", status: null }])).toThrow(/already in the library/);
  });
  it("refuses unknown batches and items", () => {
    const { store } = setup();
    expect(() => store.decide("../x", [])).toThrow(/Unknown batch/);
    expect(() => store.decide("b1", [{ itemId: "99", status: "approved" }])).toThrow(/no item 99/);
  });
});
