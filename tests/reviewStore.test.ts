import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ReviewStore } from "../electron/review";

const art = { vw: 100, vh: 100, groups: [{ color: "#112233", d: "M0 0H100V100Z" }] };
const batch = (id: string) => ({ id, title: "Test", createdAt: "2026-12-24T00:00:00Z", items: [1, 2, 3, 4].map((n) => ({ id: `i${n}`, kind: "element", label: `Item ${n}`, group: "Shapes", art })) });

describe("ReviewStore", () => {
  it("lists batches without artwork, keeps previews and verdicts, and opens a batch in full", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rv-"));
    const store = new ReviewStore(dir);
    store.create(batch("b1"));
    const listed = store.list().batches[0];
    expect(listed.batch.items[0].art).toBeUndefined();
    expect(listed.batch.items[0].colors).toEqual(["#112233"]);
    expect(fs.existsSync(path.join(dir, "library/review/b1/summary.json"))).toBe(true);

    const url = "data:image/webp;base64,AAAA";
    expect(store.setPreview("b1", "i1", url)).toBe(true);
    expect(store.setPreview("b1", "i4", url)).toBe(true);
    expect(store.setPreview("b1", "nope", url)).toBe(false);
    expect(store.setPreview("b1", "i2", "javascript:alert(1)")).toBe(false);
    const again = store.list().batches[0].batch.items;
    expect(again[0].preview).toBe(url);
    expect(again[3].preview).toBeUndefined(); // lists carry the first three only

    const decided = store.decide("b1", [{ itemId: "i2", status: "approved" }]);
    expect(decided.decisions.i2.status).toBe("approved");
    const whole = store.batch("b1");
    expect(whole.batch.items[0].art).toEqual(art);
    expect(whole.batch.items[3].preview).toBe(url);
    expect(whole.decisions.i2.status).toBe("approved");
    // batch.json itself never gets the app's previews.
    expect(fs.readFileSync(path.join(dir, "library/review/b1/batch.json"), "utf8")).not.toContain("preview");
  });

  it("queues generated designs until the Review page takes them", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rv-"));
    const store = new ReviewStore(dir);
    const svg = path.join(dir, "a.svg");
    fs.writeFileSync(svg, "<svg/>");
    store.queueGenerated([{ id: "a", at: 1, path: svg, mode: "describe", prompt: "navy waves" }, { id: "gone", at: 2, path: path.join(dir, "missing.svg"), mode: "describe" }]);
    store.queueGenerated([{ id: "a", at: 1, path: svg, mode: "describe" }]);
    const taken = store.takeGenerated();
    expect(taken.map((t) => t.id)).toEqual(["a"]);
    expect(taken[0].svg).toBe("<svg/>");
    expect(store.generatedQueue().map((e) => e.id)).toEqual(["a"]); // the missing file was dropped
    store.clearGenerated(["a"]);
    expect(store.generatedQueue()).toEqual([]);
    expect(store.list().batches).toEqual([]); // the queue file is not a batch
  });
});
