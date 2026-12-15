import type { GarmentProfile, OrderExportFormats, OrderItem, ProductionOrder } from "./types";
import { createId, nowIso } from "./ids";
import { DEFAULT_NAMING_TEMPLATE, renderNamingTemplate } from "./naming";

export function defaultOrderExportFormats(): OrderExportFormats {
  return {
    savePsd: true,
    savePng: false,
    saveJpg: false,
    jpgQuality: 10,
  };
}

export function normalizeOrder(order: ProductionOrder): ProductionOrder {
  const formats = order.exportFormats ?? defaultOrderExportFormats();
  const naming = (order.namingTemplate ?? "").trim() || DEFAULT_NAMING_TEMPLATE;
  return {
    ...order,
    exportFormats: {
      savePsd: Boolean(formats.savePsd),
      savePng: Boolean(formats.savePng),
      saveJpg: Boolean(formats.saveJpg),
      jpgQuality: typeof formats.jpgQuality === "number" ? formats.jpgQuality : 10,
    },
    namingTemplate: naming,
  };
}

export function emptyOrderItem(profile: GarmentProfile): OrderItem {
  const size = profile.sizes.find((s) => s.enabled) ?? profile.sizes[0];
  const attributeValues: OrderItem["attributeValues"] = {};
  for (const attr of profile.attributes) {
    attributeValues[attr.id] = attr.defaultValue;
  }
  return {
    id: createId("row"),
    sizeId: size?.id ?? "",
    quantity: 1,
    attributeValues,
  };
}

export function emptyOrder(profile: GarmentProfile): ProductionOrder {
  const stamp = nowIso();
  return {
    id: createId("ord"),
    name: "",
    profileId: profile.id,
    customerName: "",
    notes: "",
    status: "draft",
    designTemplatePath: "",
    outputFolder: "",
    exportFormats: defaultOrderExportFormats(),
    namingTemplate: profile.exportSettings?.namingTemplate?.trim() || DEFAULT_NAMING_TEMPLATE,
    items: [emptyOrderItem(profile)],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export interface ExpandedOrderItem {
  id: string;
  orderItemId: string;
  sizeId: string;
  sizeLabel: string;
  attributeValues: OrderItem["attributeValues"];
  fileName: string;
}

/**
 * One entry per garment to produce (a row with quantity 3 gives 3), named the same way the
 * Photoshop runner (electron/runner.ts) names them. Used by the built-in renderer.
 */
export function expandOrderItems(order: ProductionOrder, profile: GarmentProfile, today = nowIso().slice(0, 10)): ExpandedOrderItem[] {
  const out: ExpandedOrderItem[] = [];
  for (const row of order.items) {
    const size = profile.sizes.find((s) => s.id === row.sizeId);
    if (!size) throw new Error("A row has a size that is not on this layout.");
    const copies = Math.max(1, row.quantity);
    const attrByKey: Record<string, string | number | boolean | null> = {};
    for (const attr of profile.attributes) attrByKey[attr.key] = row.attributeValues[attr.id];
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
          date: today,
          ...attrByKey,
        },
        profile.attributes.map((a) => a.key),
      );
      out.push({ id: createId("jit"), orderItemId: row.id, sizeId: size.id, sizeLabel: size.label, attributeValues: row.attributeValues, fileName });
    }
  }
  return out;
}
