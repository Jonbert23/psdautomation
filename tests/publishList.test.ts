import { describe, expect, it } from "vitest";
import { emptyCatalog, type CloudCatalog } from "@shared/libraryCloud";
import { emptyImportedLibrary } from "@shared/importedLibrary";
import { onlineRefs, publishPlan, publishRows } from "../src/studio/publishList";

describe("online library publish list", () => {
  const rows = publishRows(emptyCatalog(), emptyImportedLibrary(), []);

  it("lists the built-in uploads and originals, all not online yet", () => {
    expect(rows.some((r) => r.source === "built-in" && r.id.startsWith("es-up-"))).toBe(true);
    expect(rows.some((r) => r.source === "original" && r.type === "template")).toBe(true);
    expect(rows.every((r) => r.state === "new" && r.version === 0)).toBe(true);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });

  it("shows what is online, hidden and queued", () => {
    const a = rows.find((r) => r.type === "asset")!;
    const b = rows.filter((r) => r.type === "asset")[1];
    const cat: CloudCatalog = {
      ...emptyCatalog(),
      items: [
        { type: "asset", id: a.id, kind: a.kind, version: 3, status: "live" } as never,
        { type: "asset", id: b.id, kind: b.kind, version: 1, status: "hidden" } as never,
      ],
    };
    const next = publishRows(cat, emptyImportedLibrary(), [{ type: "asset", id: b.id }]);
    const ra = next.find((r) => r.key === a.key)!;
    const rb = next.find((r) => r.key === b.key)!;
    expect([ra.state, ra.version]).toEqual(["online", 3]);
    expect([rb.state, rb.queued]).toEqual(["hidden", true]);
  });

  it("an item listed online but with no stored file counts as not online, so it can be published again", () => {
    const a = rows.find((r) => r.type === "asset")!;
    const cat: CloudCatalog = { ...emptyCatalog(), items: [{ type: "asset", id: a.id, kind: a.kind, version: 2, status: "live", storage: "none" } as never] };
    expect(publishRows(cat, emptyImportedLibrary(), []).find((r) => r.key === a.key)!.state).toBe("new");
  });

  it("publishes assets before templates and adds the assets a template needs", () => {
    const t = rows.find((r) => r.type === "template" && r.template!.assetIds.length > 0);
    expect(t, "an original that uses uploaded assets").toBeTruthy();
    const plan = publishPlan(rows, new Set([t!.key]));
    expect(plan.missing).toEqual([]);
    expect(plan.added.sort()).toEqual([...new Set(onlineRefs(t!.template!.body))].sort());
    expect(plan.order.at(-1)!.key).toBe(t!.key);
    expect(plan.order.slice(0, -1).every((r) => r.type === "asset")).toBe(true);
  });
});
