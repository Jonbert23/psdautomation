import { renderNamingTemplate } from "@shared/naming";
import { createId } from "@shared/ids";
import { emptyOrderItem } from "@shared/orders";
import type { AttributeDefinition, GarmentProfile, OrderItem, ProductionOrder } from "@shared/types";

/**
 * The file names a run will write, built the same way electron/runner.ts builds them
 * (one file per copy). Used for the preview and to warn about names that collide,
 * because Photoshop overwrites a file that already has the same name.
 */
export function previewFileNames(order: ProductionOrder, profile: GarmentProfile, today = new Date()): string[] {
  const names: string[] = [];
  const date = today.toISOString().slice(0, 10);
  for (const row of order.items) {
    const size = profile.sizes.find((s) => s.id === row.sizeId);
    if (!size) continue;
    const copies = Math.max(1, row.quantity || 1);
    const attrByKey: Record<string, string | number | boolean | null> = {};
    for (const attr of profile.attributes) attrByKey[attr.key] = row.attributeValues[attr.id] ?? null;
    const itemLabel = String(attrByKey.name ?? attrByKey.jersey_name ?? row.id);
    for (let n = 1; n <= copies; n++) {
      const { fileName } = renderNamingTemplate(
        order.namingTemplate || profile.exportSettings.namingTemplate,
        {
          order: order.name,
          garment: profile.name,
          size: size.label,
          item: copies > 1 ? `${itemLabel}_${n}` : itemLabel,
          quantity: row.quantity,
          customer: order.customerName,
          date,
          ...attrByKey,
        },
        profile.attributes.map((a) => a.key),
      );
      names.push(fileName);
    }
  }
  return names;
}

export function duplicateNames(names: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const n of names) {
    if (seen.has(n)) dupes.add(n);
    seen.add(n);
  }
  return [...dupes];
}

/** Column order used by "Paste rows": every field (in field order), then Size, then Qty. */
export function pasteColumns(profile: GarmentProfile): string[] {
  const attrs = [...profile.attributes].sort((a, b) => a.sortOrder - b.sortOrder);
  return [...attrs.map((a) => a.displayName || a.key), "Size", "Qty"];
}

function cellValue(attr: AttributeDefinition, raw: string): string | number | boolean | null {
  const text = raw.trim();
  if (attr.type === "checkbox") return /^(1|y|yes|true|x|✓)$/i.test(text);
  if (attr.type === "number") return text === "" ? null : Number.isNaN(Number(text)) ? text : Number(text);
  if (attr.type === "select") {
    const hit = attr.options.find((o) => o.label.toLowerCase() === text.toLowerCase() || o.value === text);
    return hit ? hit.value : text;
  }
  return text;
}

/**
 * Turns text copied from a spreadsheet (tab separated) or typed as CSV into order rows.
 * Unknown sizes are reported, not guessed. A header row whose first cell matches the first column name is skipped.
 */
export function parsePastedRows(
  text: string,
  profile: GarmentProfile,
): { rows: OrderItem[]; problems: string[] } {
  const attrs = [...profile.attributes].sort((a, b) => a.sortOrder - b.sortOrder);
  const sizes = profile.sizes.filter((s) => s.enabled);
  const columns = pasteColumns(profile);
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const rows: OrderItem[] = [];
  const problems: string[] = [];

  lines.forEach((line, index) => {
    const cells = line.includes("\t") ? line.split("\t") : line.split(",");
    if (index === 0 && cells[0]?.trim().toLowerCase() === columns[0].toLowerCase()) return;
    const base = emptyOrderItem(profile);
    const values = { ...base.attributeValues };
    attrs.forEach((attr, i) => {
      if (cells[i] !== undefined) values[attr.id] = cellValue(attr, cells[i]);
    });
    const sizeText = (cells[attrs.length] ?? "").trim();
    const qtyText = (cells[attrs.length + 1] ?? "").trim();
    let sizeId = base.sizeId;
    if (sizeText) {
      const size = sizes.find((s) => s.label.trim().toLowerCase() === sizeText.toLowerCase());
      if (size) sizeId = size.id;
      else problems.push(`Line ${index + 1}: size "${sizeText}" is not in this layout.`);
    }
    const qty = qtyText ? Number.parseInt(qtyText, 10) : 1;
    if (qtyText && (!Number.isFinite(qty) || qty < 1)) problems.push(`Line ${index + 1}: quantity "${qtyText}" is not a whole number.`);
    rows.push({ id: createId("row"), sizeId, quantity: Number.isFinite(qty) && qty > 0 ? qty : 1, attributeValues: values });
  });
  return { rows, problems };
}

/** True when a row still holds only default values (safe to drop without asking). */
export function rowIsBlank(row: OrderItem, profile: GarmentProfile): boolean {
  return profile.attributes.every((attr) => {
    const v = row.attributeValues[attr.id];
    return v === attr.defaultValue || v === "" || v === null || v === undefined || v === false;
  });
}
