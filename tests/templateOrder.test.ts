import { describe, expect, it } from "vitest";
import { DESIGN_TEMPLATES, type DesignTemplate } from "../shared/designTemplates";
import { TEMPLATE_ADDED } from "../shared/templateDates";
import { newestFirst } from "../src/lib/templateOrder";

describe("templates newest first", () => {
  it("every built-in template has a date", () => {
    for (const t of DESIGN_TEMPLATES) expect(TEMPLATE_ADDED[t.id], t.id).toBeDefined();
  });

  it("orders by date, online ones by publish time, undated first, ties kept", () => {
    const t = (id: string, updatedAt?: string): DesignTemplate => ({ ...DESIGN_TEMPLATES[0], id, cloud: updatedAt ? { version: 1, thumbUrl: "", ready: false, updatedAt } : undefined });
    const list = [t("old-cloud", "2026-01-01T00:00:00Z"), t(DESIGN_TEMPLATES[0].id), t("new-cloud", "2026-12-24T00:00:00Z"), t("undated-a"), t("undated-b")];
    expect(newestFirst(list).map((x) => x.id)).toEqual(["undated-a", "undated-b", "new-cloud", DESIGN_TEMPLATES[0].id, "old-cloud"]);
  });
});
