/**
 * Browser side of the built-in renderer: decodes images, draws a garment with shared/render.ts and
 * encodes the files. Runs in the hidden render window (and in the dev browser preview).
 */
import { writePsdUint8Array, type Layer, type Psd } from "ag-psd";
import { renderGarment, type PanelAsset } from "@shared/render";
import type { GarmentResult, RenderTask } from "@shared/studio";
import { ensureDesignFonts } from "./fonts";
import { loadImage } from "./images";

const images = new Map<string, HTMLImageElement>();


export async function cacheImages(sources: Record<string, string>): Promise<void> {
  await Promise.all(
    Object.entries(sources).map(async ([key, src]) => {
      if (!images.has(key)) images.set(key, await loadImage(src));
    }),
  );
}

export function clearImages() {
  images.clear();
}

const createCanvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

function toBytes(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("The image could not be encoded. The garment may be too large."));
        blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
      },
      type,
      quality,
    );
  });
}

export async function renderGarmentFiles(task: Extract<RenderTask, { kind: "garment" }>): Promise<GarmentResult> {
  await ensureDesignFonts(task.design);
  const assets: PanelAsset[] = task.panels.map((p) => {
    const image = images.get(p.imageKey);
    if (!image) throw new Error(`The preset for ${p.name} was not loaded.`);
    return { partId: p.partId, width: p.width, height: p.height, bounds: p.bounds, refBounds: p.refBounds, dpi: p.dpi, image };
  });
  const lookup = (src: string) => {
    const key = task.imageKeys[src];
    return key ? images.get(key) : undefined;
  };
  const out = renderGarment(createCanvas, task.profile, task.design, assets, task.values, lookup);
  const canvas = out.canvas as HTMLCanvasElement;
  const result: GarmentResult = { width: out.width, height: out.height, dpi: out.dpi };

  if (task.formats.png) result.png = await toBytes(canvas, "image/png");
  if (task.formats.jpg) {
    // JPG has no transparency; Photoshop flattens onto white.
    const flat = createCanvas(out.width, out.height);
    const ctx = flat.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
    result.jpg = await toBytes(flat, "image/jpeg", Math.max(0, Math.min(12, task.formats.jpgQuality)) / 12);
  }
  if (task.formats.psd) {
    // Same layer structure the Photoshop engine leaves: "<layer>_ref" with "<layer>_customized" clipped above it.
    const children: Layer[] = [];
    for (const l of out.layers) {
      children.push({ name: `${l.name}_ref`, left: l.x, top: l.y, canvas: l.preset as HTMLCanvasElement });
      children.push({ name: `${l.name}_customized`, left: l.x, top: l.y, canvas: l.artwork as HTMLCanvasElement, clipping: l.clipped });
    }
    const psd: Psd = {
      width: out.width,
      height: out.height,
      canvas,
      children,
      imageResources: {
        resolutionInfo: {
          horizontalResolution: out.dpi,
          horizontalResolutionUnit: "PPI",
          widthUnit: "Inches",
          verticalResolution: out.dpi,
          verticalResolutionUnit: "PPI",
          heightUnit: "Inches",
        },
      },
    };
    result.psd = writePsdUint8Array(psd, { generateThumbnail: false });
  }
  return result;
}

export async function runRenderTask(task: RenderTask): Promise<GarmentResult | null> {
  if (task.kind === "reset") {
    clearImages();
    return null;
  }
  if (task.kind === "load") {
    await cacheImages(task.images);
    return null;
  }
  return renderGarmentFiles(task);
}
