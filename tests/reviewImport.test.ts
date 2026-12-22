import { describe, expect, it } from "vitest";
import { checkBatch, importBatchId, SAFE_REVIEW_ID, toAdditions, type ReviewBatch } from "../shared/review";

const art = { vw: 10, vh: 10, groups: [{ color: "#c2410c", d: "M0 0H10V10Z", original: "#c2410c", share: 0 }] };
const batch: ReviewBatch = {
  id: importBatchId(new Date(2026, 11, 20, 9, 5, 7), 3, "Ab9!"),
  title: "Orange Swoosh",
  createdAt: "2026-12-20T09:05:07.000Z",
  items: [
    { id: "e1", kind: "element", label: "Swoosh", group: "Swooshes", art, source: "design.eps" },
    { id: "p1", kind: "pattern", label: "Dots", group: "Dots", tile: { d: "M0 0H1V1Z", w: 4, h: 4 }, scale: 0.05, angle: 30, source: "design.eps" },
    { id: "e2", kind: "element", label: "Made by Claude", group: "Swooshes", art },
  ],
};

describe("batch import review batches", () => {
  it("makes safe, dated ids", () => {
    expect(batch.id).toBe("imp-20261220-090507-ab90-3");
    expect(SAFE_REVIEW_ID.test(batch.id)).toBe(true);
  });

  it("accepts imported items and rejects broken pattern scale", () => {
    expect(checkBatch(batch).items).toHaveLength(3);
    expect(() => checkBatch({ ...batch, items: [{ ...batch.items[1], scale: 3 }] })).toThrow(/scale/);
  });

  it("keeps an import untagged and keeps its pattern scale and angle", () => {
    const decisions = Object.fromEntries(batch.items.map((i) => [i.id, { status: "approved" as const, at: "x" }]));
    const { additions } = toAdditions({ batch, decisions });
    const imported = additions.shapes!.find((s) => s.label === "Swoosh");
    expect(imported?.madeFor).toBeUndefined();
    expect(additions.shapes!.find((s) => s.label === "Made by Claude")?.madeFor).toEqual(["esports"]);
    expect(additions.patterns![0]).toMatchObject({ scale: 0.05, angle: 30 });
  });
});

describe("batch import templates", () => {
  const part = { background: "#ffffff", layers: [] };
  const template = { id: "pending", name: "Gold Swoosh", group: "Imported", colors: ["#111111", "#c2410c", "#ffffff", "#111111"], layers: [], snapshot: { front: part, back: part, other: part } };
  const tb = { ...batch, items: [{ id: "t1", kind: "template", label: "Gold Swoosh Away", group: "Waves", template, source: "design.eps" }] } as unknown as ReviewBatch;

  it("checks a template item and adds it as a template with the reviewer's name", () => {
    expect(checkBatch(tb).items[0].kind).toBe("template");
    expect(() => checkBatch({ ...tb, items: [{ ...tb.items[0], template: undefined }] })).toThrow(/no template/);
    const { additions, ids } = toAdditions({ batch: tb, decisions: { t1: { status: "approved", at: "x", label: "Renamed" } } });
    expect(additions.templates?.[0]).toMatchObject({ id: ids.t1, name: "Renamed", group: "Waves" });
    expect(ids.t1.startsWith("itpl_")).toBe(true);
  });
});
