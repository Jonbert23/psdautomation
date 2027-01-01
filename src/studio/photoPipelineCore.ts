import { snapColours } from "@shared/photoSnap";
import { fitLabels, fitToSvg } from "@shared/penFit";

/**
 * "From a photo" after the server sends the redraw back: the redraw snapped to the photo's flat print colours
 * (shared/photoSnap), then each colour fitted as clean Pen outlines (shared/penFit) into one SVG. Pixels in, SVG out:
 * runs in a worker (photoPipeline.worker.ts), or here when no worker can start.
 */

export interface PipelineJob {
  w: number;
  h: number;
  /** The photo with its text and logos erased (RGBA w × h): the source of the print colours. */
  photo: ArrayBuffer;
  /** The AI redraw (RGBA w × h): the source of the shapes. */
  shapes: ArrayBuffer;
  /** Where text and logos were erased (w × h, non-zero = erased). */
  mask: ArrayBuffer;
  /** Sol's colour families for this photo (#rrggbb), when the server studied it. */
  palette?: string[];
  /** Sol's style: geometric artwork is fitted with straight lines and sharp corners. */
  style?: "geometric" | "organic" | "mixed";
  /** The redraw is already flat artwork with no photo behind it (OpenAI's redraw): see SnapInput.flat. */
  flat?: boolean;
}

export interface PipelineOut {
  svg: string;
  palette: string[];
  shapes: number;
  points: number;
  ms: number;
}

/** The fit settings the lab used (--median 3 --tol 1.5 --turn 30 --min-area 120, on the 2× snapped picture). */
export const FIT = { median: 3, tol: 1.5, turn: 30, minArea: 120 };

export type PipelineStep = "colours" | "shapes";

export function runPhotoPipeline(job: PipelineJob, step?: (s: PipelineStep) => void): PipelineOut {
  const t = Date.now();
  step?.("colours");
  const snap = snapColours({ w: job.w, h: job.h, photo: new Uint8ClampedArray(job.photo), shapes: new Uint8ClampedArray(job.shapes), mask: new Uint8Array(job.mask), palette: job.palette, flat: job.flat });
  step?.("shapes");
  // Flat artwork was already cleaned of specks, so what's left is real: a thin "I" in small lettering stays.
  const fit = fitLabels(snap.labels, snap.w, snap.h, snap.rgb, { ...FIT, ...(job.flat ? { minArea: 40 } : {}), straight: job.style === "geometric" });
  const out = fitToSvg(fit, snap.palette);
  return { svg: out.svg, palette: snap.palette, shapes: out.shapes, points: out.points, ms: Date.now() - t };
}
