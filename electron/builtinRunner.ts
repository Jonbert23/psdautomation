import fs from "node:fs";
import path from "node:path";
import { app, Notification } from "electron";
import type { AutomationJob, JobItem, ProductionOrder } from "../shared/types";
import type { Design } from "../shared/design";
import { fieldValuesForRow, validateDesign } from "../shared/design";
import { expandOrderItems } from "../shared/orders";
import { profileReadyForAutomation, validateOrder } from "../shared/validation";
import { createId, nowIso } from "../shared/ids";
import { garmentCanvasSize, garmentDpi, imageSource } from "../shared/render";
import { readImageInfo, sizeMismatch, withJpegDpi, withPngDpi } from "../shared/imageMeta";
import type { StudioPanel } from "../shared/studio";
import { imageKey, readImageAsDataUrl, studioPanels } from "./designAssets";
import { renderTask } from "./renderWorker";
import type { WorkspaceStore } from "./store";

/**
 * Runs an order that uses a Studio design, without Photoshop. Orders with a PSD design keep
 * going through electron/runner.ts unchanged.
 */
const cancelRequests = new Set<string>();

export function requestCancel(jobId: string) {
  cancelRequests.add(jobId);
}

function jobsRoot(): string {
  return path.join(app.getPath("userData"), "jobs");
}

export async function runDesignOrder(store: WorkspaceStore, order: ProductionOrder, design: Design): Promise<AutomationJob> {
  const profile = store.getProfile(order.profileId);
  if (!profile) throw new Error("Garment layout not found. Select the layout on the order.");
  if (design.profileId !== profile.id) throw new Error("This order's design was made for a different layout. Pick a design for this layout.");

  const ready = profileReadyForAutomation(profile);
  if (!ready.ok) throw new Error(ready.issues.map((i) => i.message).join(" "));
  const orderCheck = validateOrder(order, profile);
  if (!orderCheck.ok) throw new Error(orderCheck.issues.map((i) => i.message).join(" "));
  const designIssues = validateDesign(design, profile);
  if (designIssues.length) throw new Error(designIssues.map((i) => i.message).join(" "));
  if (!fs.existsSync(order.outputFolder)) throw new Error(`Output folder not found: ${order.outputFolder}`);

  const expanded = expandOrderItems(order, profile);

  // Measure every size up front so a missing preset fails before anything is written.
  const panelsBySize = new Map<string, StudioPanel[]>();
  for (const sizeId of new Set(expanded.map((e) => e.sizeId))) {
    panelsBySize.set(sizeId, studioPanels(profile, sizeId, design.referenceSizeId, false));
  }

  const jobId = createId("job");
  const jobDir = path.join(jobsRoot(), jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const logPath = path.join(jobDir, "engine.log");
  const log = (line: string) => fs.appendFileSync(logPath, `[${nowIso()}] ${line}\n`, "utf8");
  log(`Built-in run of "${order.name}" with design "${design.name}" (${expanded.length} garments).`);

  let job: AutomationJob = {
    id: jobId,
    orderId: order.id,
    profileId: profile.id,
    status: "running",
    engine: "builtin",
    progress: 0,
    startedAt: nowIso(),
    logPath,
    items: expanded.map<JobItem>((e) => ({ id: e.id, orderItemId: e.orderItemId, status: "queued", progress: 0, outputPaths: [] })),
    createdAt: nowIso(),
  };
  store.saveJob(job);
  store.saveOrder({ ...order, status: "processing" });

  const setItem = (id: string, patch: Partial<JobItem>) => {
    job = { ...job, items: job.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) };
  };
  const formats = order.exportFormats;
  let cancelled = false;

  try {
    await renderTask({ kind: "reset" });
    const loaded = new Set<string>();
    const load = async (entries: Record<string, () => string>) => {
      const images: Record<string, string> = {};
      for (const [key, read] of Object.entries(entries)) if (!loaded.has(key)) images[key] = read();
      if (Object.keys(images).length) {
        await renderTask({ kind: "load", images });
        Object.keys(images).forEach((k) => loaded.add(k));
      }
    };

    for (let index = 0; index < expanded.length; index++) {
      const entry = expanded[index];
      if (cancelRequests.has(jobId)) {
        cancelled = true;
        break;
      }
      job = { ...job, currentItemId: entry.id };
      setItem(entry.id, { status: "running", progress: 10 });
      store.saveJob(job);
      try {
        const panels = panelsBySize.get(entry.sizeId)!;
        const values = fieldValuesForRow(profile, { sizeId: entry.sizeId, attributeValues: entry.attributeValues });

        const sources: Record<string, () => string> = {};
        for (const p of panels) sources[p.imageKey] = () => readImageAsDataUrl(p.filePath);
        const imageKeys: Record<string, string> = {};
        for (const part of Object.values(design.parts)) {
          for (const layer of part.layers) {
            if (layer.kind !== "image") continue;
            const src = imageSource(layer, values);
            if (!src) continue;
            if (!src.startsWith("data:") && !fs.existsSync(src)) throw new Error(`Image not found: ${src}`);
            const key = imageKey(src);
            imageKeys[src] = key;
            sources[key] = () => readImageAsDataUrl(src);
          }
        }
        await load(sources);

        const result = await renderTask({
          kind: "garment",
          profile,
          design,
          panels,
          values,
          imageKeys,
          formats: { png: formats.savePng, jpg: formats.saveJpg, jpgQuality: formats.jpgQuality, psd: formats.savePsd },
        });

        // The expected size comes from the presets alone, not from the renderer's answer.
        const expected = { ...garmentCanvasSize(profile, panels), dpi: garmentDpi(panels) };
        const outputs: string[] = [];
        const write = (ext: string, bytes: Uint8Array) => {
          const target = path.join(order.outputFolder, `${entry.fileName}.${ext}`);
          fs.writeFileSync(target, bytes);
          const problem = sizeMismatch(readImageInfo(new Uint8Array(fs.readFileSync(target))), expected);
          if (problem) throw new Error(`${path.basename(target)}: ${problem}`);
          outputs.push(target);
        };
        if (result.psd) write("psd", result.psd);
        if (result.png) write("png", withPngDpi(result.png, expected.dpi));
        if (result.jpg) write("jpg", withJpegDpi(result.jpg, expected.dpi));

        setItem(entry.id, { status: "completed", progress: 100, outputPaths: outputs });
        log(`OK ${entry.fileName}: ${expected.width} × ${expected.height} px at ${expected.dpi} DPI → ${outputs.map((o) => path.basename(o)).join(", ")}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setItem(entry.id, { status: "failed", progress: 100, error: { code: "render", message } });
        log(`FAILED ${entry.fileName}: ${message}`);
      }
      job = { ...job, progress: Math.round(((index + 1) / expanded.length) * 100) };
      store.saveJob(job);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`Run stopped: ${message}`);
    job = {
      ...job,
      items: job.items.map((it) => (it.status === "queued" || it.status === "running" ? { ...it, status: "failed", error: { code: "render", message } } : it)),
    };
  } finally {
    cancelRequests.delete(jobId);
  }

  if (cancelled) {
    job = { ...job, items: job.items.map((it) => (it.status === "queued" ? { ...it, status: "cancelled" } : it)) };
    log("Cancelled by the operator.");
  }
  const failed = job.items.some((it) => it.status === "failed");
  job = {
    ...job,
    status: cancelled ? "cancelled" : failed ? "failed" : "completed",
    currentItemId: undefined,
    completedAt: nowIso(),
  };
  store.saveJob(job);
  store.saveOrder({ ...order, status: job.status === "completed" ? "completed" : job.status === "cancelled" ? "draft" : "failed" });

  if (store.getSettings().notifyOnJobFinished && Notification.isSupported()) {
    const done = job.items.filter((it) => it.status === "completed").length;
    new Notification({
      title: job.status === "completed" ? "Order produced" : job.status === "cancelled" ? "Run cancelled" : "Run finished with problems",
      body: `${done} of ${job.items.length} garments saved for "${order.name}".`,
    }).show();
  }
  return job;
}
