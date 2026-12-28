import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { GeneratedShare } from "../electron/generatedShare";
import { ReviewStore } from "../electron/review";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0H10V10Z" fill="#123456"/></svg>';

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gshare-"));
  const file = path.join(dir, "g1.svg");
  fs.writeFileSync(file, SVG);
  return { dir, file };
}

describe("generated designs sent to the admin's review", () => {
  it("keeps a design in the outbox while offline, then sends it", async () => {
    const { dir, file } = setup();
    let online = false;
    const sent: Record<string, unknown>[] = [];
    const share = new GeneratedShare(dir, async (name, data) => {
      if (!online) throw new Error("offline");
      sent.push({ name, ...data });
      return { ok: true };
    });
    share.send([{ id: "g1", at: 1, path: file, mode: "extract", prompt: "waves" }]);
    await share.flush();
    expect(fs.existsSync(path.join(dir, "generated-outbox.json"))).toBe(true);
    online = true;
    await share.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ name: "submitGeneratedDesign", id: "g1", mode: "extract", prompt: "waves" });
    expect(zlib.gunzipSync(Buffer.from(String(sent[0].data), "base64")).toString()).toBe(SVG);
    expect(fs.existsSync(path.join(dir, "generated-outbox.json"))).toBe(false);
  });

  it("brings other accounts' designs into the review queue with who made them, then marks them received", async () => {
    const { dir } = setup();
    const acked: unknown[] = [];
    const share = new GeneratedShare(dir, async (name, data) => {
      if (name === "takeGeneratedDesigns")
        return acked.length ? { ok: true, designs: [] } : { ok: true, more: false, designs: [{ submissionId: "u1_g9", email: "a@b.c", generatedAt: "2026-12-25T08:00:00.000Z", mode: "describe", prompt: "blue", data: zlib.gzipSync(SVG).toString("base64") }] };
      acked.push(data.ids);
      return { ok: true };
    });
    const review = new ReviewStore(dir);
    expect(await share.pull((e) => review.queueGenerated(e))).toBe(1);
    const [q] = review.takeGenerated();
    expect(q).toMatchObject({ id: "sub-u1_g9", by: "a@b.c", mode: "describe", prompt: "blue", svg: SVG });
    expect(acked).toEqual([["u1_g9"]]);
    review.clearGenerated([q.id]);
    expect(fs.existsSync(q.path)).toBe(false);
  });
});
