/**
 * DEV ONLY. Studio support for the browser mock: draws real garment-shaped PNG presets per size and
 * runs the real renderer in the page, so the editor and built-in runs can be checked without Electron.
 */
import type { AutomationJob, GarmentProfile, ProductionOrder } from "@shared/types";
import type { Design } from "@shared/design";
import { fieldValuesForRow } from "@shared/design";
import { expandOrderItems } from "@shared/orders";
import { alphaBounds, readImageInfo, sizeMismatch, withJpegDpi, withPngDpi } from "@shared/imageMeta";
import { garmentCanvasSize, garmentDpi, imageSource } from "@shared/render";
import type { StudioPanel } from "@shared/studio";
import { cacheImages, renderGarmentFiles } from "../studio/renderFiles";

const presetCache = new Map<string, { dataUrl: string; width: number; height: number; bounds: { x: number; y: number; w: number; h: number } }>();

function shapePath(ctx: CanvasRenderingContext2D, kind: "body" | "sleeve", w: number, h: number) {
  ctx.beginPath();
  if (kind === "sleeve") {
    ctx.moveTo(w * 0.12, 0);
    ctx.quadraticCurveTo(w * 0.5, h * 0.18, w * 0.88, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
  } else {
    ctx.moveTo(w * 0.3, 0);
    ctx.quadraticCurveTo(w * 0.5, h * 0.1, w * 0.7, 0);
    ctx.lineTo(w, h * 0.04);
    ctx.lineTo(w * 0.86, h * 0.3);
    ctx.lineTo(w * 0.86, h);
    ctx.lineTo(w * 0.14, h);
    ctx.lineTo(w * 0.14, h * 0.3);
    ctx.lineTo(0, h * 0.04);
  }
  ctx.closePath();
}

function preset(kind: "body" | "sleeve", w: number, h: number) {
  const key = `${kind}-${w}-${h}`;
  const hit = presetCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  shapePath(ctx, kind, w, h);
  ctx.fillStyle = "#e9e4dc";
  ctx.fill();
  const data = ctx.getImageData(0, 0, w, h).data;
  const made = { dataUrl: c.toDataURL("image/png"), width: w, height: h, bounds: alphaBounds(data, w, h) ?? { x: 0, y: 0, w, h } };
  presetCache.set(key, made);
  return made;
}

function partPreset(profile: GarmentProfile, partId: string, sizeId: string) {
  const sizeIndex = Math.max(0, profile.sizes.findIndex((s) => s.id === sizeId));
  const partIndex = profile.parts.findIndex((p) => p.id === partId);
  const sleeve = partIndex >= 2;
  // Real-world pixel sizes at 150 DPI, growing about 1 inch per size.
  return sleeve ? preset("sleeve", 1100 + sizeIndex * 75, 900 + sizeIndex * 45) : preset("body", 2400 + sizeIndex * 150, 3150 + sizeIndex * 150);
}

export async function mockPanels(profile: GarmentProfile, sizeId: string, referenceSizeId: string): Promise<StudioPanel[]> {
  return profile.parts
    .filter((p) => p.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((part) => {
      const p = partPreset(profile, part.id, sizeId);
      const ref = partPreset(profile, part.id, referenceSizeId);
      return {
        partId: part.id,
        name: part.name,
        filePath: `C:\\Presets\\${part.photoshopLayer}_${sizeId}.png`,
        imageKey: `${part.id}-${p.width}x${p.height}`,
        dataUrl: p.dataUrl,
        width: p.width,
        height: p.height,
        bounds: p.bounds,
        refBounds: ref.bounds,
        dpi: 150,
      };
    });
}

/** Files produced by mock runs, by fake path, so they can be opened from the Runs page in dev. */
export const mockOutputs = new Map<string, string>();
const mockBytes = new Map<string, Uint8Array>();
(window as unknown as { __mockOutputs: Map<string, string>; __mockBytes: Map<string, Uint8Array> }).__mockOutputs = mockOutputs;
(window as unknown as { __mockBytes: Map<string, Uint8Array> }).__mockBytes = mockBytes;

export async function mockRunDesign(
  order: ProductionOrder,
  design: Design,
  profile: GarmentProfile,
  jobs: AutomationJob[],
  cancelled: Set<string>,
): Promise<AutomationJob> {
  const expanded = expandOrderItems(order, profile);
  const job: AutomationJob = {
    id: `job_${Date.now()}`,
    orderId: order.id,
    profileId: profile.id,
    status: "running",
    engine: "builtin",
    progress: 0,
    startedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    items: expanded.map((e) => ({ id: e.id, orderItemId: e.orderItemId, status: "queued", progress: 0, outputPaths: [] })),
  };
  jobs.unshift(job);
  order.status = "processing";
  const folder = order.outputFolder || "C:\\Production";
  for (let i = 0; i < expanded.length; i++) {
    if (cancelled.has(job.id)) break;
    const e = expanded[i];
    const item = job.items[i];
    item.status = "running";
    job.currentItemId = item.id;
    try {
      const panels = await mockPanels(profile, e.sizeId, design.referenceSizeId);
      await cacheImages(Object.fromEntries(panels.map((p) => [p.imageKey, p.dataUrl!])));
      const values = fieldValuesForRow(profile, { sizeId: e.sizeId, attributeValues: e.attributeValues });
      const imageKeys: Record<string, string> = {};
      const sources: Record<string, string> = {};
      for (const part of Object.values(design.parts))
        for (const layer of part.layers)
          if (layer.kind === "image") {
            const src = imageSource(layer, values);
            if (src) {
              imageKeys[src] = src.slice(-40);
              sources[src.slice(-40)] = src;
            }
          }
      await cacheImages(sources);
      const f = order.exportFormats;
      const result = await renderGarmentFiles({ kind: "garment", profile, design, panels, values, imageKeys, formats: { png: f.savePng, jpg: f.saveJpg, jpgQuality: f.jpgQuality, psd: f.savePsd } });
      const expected = { ...garmentCanvasSize(profile, panels), dpi: garmentDpi(panels) };
      const files: [string, Uint8Array | undefined, string][] = [
        ["psd", result.psd, "image/vnd.adobe.photoshop"],
        ["png", result.png && withPngDpi(result.png, expected.dpi), "image/png"],
        ["jpg", result.jpg && withJpegDpi(result.jpg, expected.dpi), "image/jpeg"],
      ];
      for (const [ext, bytes, type] of files) {
        if (!bytes) continue;
        const problem = sizeMismatch(readImageInfo(bytes), expected);
        if (problem) throw new Error(problem);
        const target = `${folder}\\${e.fileName}.${ext}`;
        mockBytes.set(target, bytes);
        mockOutputs.set(target, URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type })));
        item.outputPaths.push(target);
      }
      item.status = "completed";
    } catch (error) {
      item.status = "failed";
      item.error = { code: "render", message: error instanceof Error ? error.message : String(error) };
    }
    item.progress = 100;
    job.progress = Math.round(((i + 1) / expanded.length) * 100);
  }
  const wasCancelled = cancelled.has(job.id);
  for (const it of job.items) if (it.status === "queued") it.status = "cancelled";
  job.status = wasCancelled ? "cancelled" : job.items.some((it) => it.status === "failed") ? "failed" : "completed";
  job.currentItemId = undefined;
  job.completedAt = new Date().toISOString();
  order.status = job.status === "completed" ? "completed" : job.status === "cancelled" ? "draft" : "failed";
  return structuredClone(job);
}
