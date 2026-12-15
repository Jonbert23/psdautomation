import fs from "node:fs";
import path from "node:path";
import { nativeImage } from "electron";
import type { GarmentProfile } from "../shared/types";
import type { StudioPanel } from "../shared/studio";
import { alphaBounds, pngDpi, type Rect } from "../shared/imageMeta";
import { enabledPartsSorted } from "../shared/layout";
import { isPngPresetPath } from "../shared/presets";

function presetPath(profile: GarmentProfile, sizeId: string, partId: string): string {
  return profile.presetAssignments.find((a) => a.sizeId === sizeId && a.partId === partId && a.filePath.trim())?.filePath.trim() ?? "";
}

interface Measured {
  key: string;
  width: number;
  height: number;
  bounds: Rect;
  dpi: number;
}

const cache = new Map<string, Measured>();

/** Size, visible bounds and DPI of a PNG preset, cached by path and modification time. */
export function measurePreset(filePath: string): Measured {
  const stat = fs.statSync(filePath);
  const key = `${filePath}|${stat.mtimeMs}|${stat.size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const image = nativeImage.createFromPath(filePath);
  const { width, height } = image.getSize();
  if (!width || !height) throw new Error(`Could not read the PNG preset ${path.basename(filePath)}.`);
  const bounds = alphaBounds(image.toBitmap(), width, height) ?? { x: 0, y: 0, w: width, h: height };
  // Photoshop treats a PNG without resolution as 72 DPI.
  const dpi = pngDpi(new Uint8Array(fs.readFileSync(filePath))) ?? 72;
  const measured = { key, width, height, bounds, dpi };
  cache.set(key, measured);
  return measured;
}

/**
 * The panels one size of a layout renders with. Optional parts without a preset are skipped,
 * as the Photoshop engine skips them; a required part without one is an error.
 */
export function studioPanels(profile: GarmentProfile, sizeId: string, referenceSizeId: string, withData: boolean): StudioPanel[] {
  const size = profile.sizes.find((s) => s.id === sizeId);
  if (!size) throw new Error("That size is not on this layout.");
  const panels: StudioPanel[] = [];
  for (const part of enabledPartsSorted(profile.parts)) {
    const filePath = presetPath(profile, sizeId, part.id);
    if (!isPngPresetPath(filePath) || !fs.existsSync(filePath)) {
      if (part.required) throw new Error(`PNG preset missing for ${size.label} / ${part.name}.`);
      continue;
    }
    const m = measurePreset(filePath);
    let refBounds = m.bounds;
    const refPath = presetPath(profile, referenceSizeId, part.id);
    if (refPath && isPngPresetPath(refPath) && fs.existsSync(refPath)) refBounds = measurePreset(refPath).bounds;
    panels.push({
      partId: part.id,
      name: part.name,
      filePath,
      imageKey: m.key,
      dataUrl: withData ? nativeImage.createFromPath(filePath).toDataURL() : undefined,
      width: m.width,
      height: m.height,
      bounds: m.bounds,
      refBounds,
      dpi: m.dpi,
    });
  }
  return panels;
}

const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/** A design image as a data URL, for the editor and the render window. */
export function readImageAsDataUrl(filePath: string): string {
  if (filePath.startsWith("data:")) return filePath;
  const type = IMAGE_TYPES[path.extname(filePath).toLowerCase()];
  if (!type) throw new Error(`Use a PNG, JPG or WebP image (${path.basename(filePath)}).`);
  if (!fs.existsSync(filePath)) throw new Error(`Image not found: ${filePath}`);
  return `data:${type};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

export function imageKey(filePath: string): string {
  if (filePath.startsWith("data:")) return `data:${filePath.length}:${filePath.slice(-32)}`;
  const stat = fs.statSync(filePath);
  return `${filePath}|${stat.mtimeMs}|${stat.size}`;
}
