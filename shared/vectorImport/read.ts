import { readIllustratorEps } from "./aiEps";
import { readCorelEps } from "./corelEps";
import { readSvg } from "./svgIn";
import type { VectorDoc } from "./types";

const head = (b: Uint8Array, n = 8192): string => {
  let s = "";
  for (let i = 0; i < Math.min(n, b.length); i++) s += String.fromCharCode(b[i]);
  return s;
};

/** A design file (EPS from Illustrator or CorelDRAW, or SVG) as a vector document. */
export function readDesignFile(name: string, bytes: Uint8Array): VectorDoc {
  const lower = name.toLowerCase();
  if (lower.endsWith(".svg")) return readSvg(new TextDecoder().decode(bytes));
  if (lower.endsWith(".eps") || lower.endsWith(".ai") || lower.endsWith(".ps")) {
    const top = head(bytes, 64 * 1024);
    if (/%%Creator:[^\n]*CorelDRAW/i.test(top)) return readCorelEps(bytes);
    if (/%%Creator:[^\n]*Illustrator/i.test(top) || /%AI\d+_/.test(top)) return readIllustratorEps(bytes);
    // Unknown creator: try Illustrator's private data, then Corel's object blocks.
    try {
      return readIllustratorEps(bytes);
    } catch {
      if (/@rax %Note: Object/.test(head(bytes, bytes.length))) return readCorelEps(bytes);
    }
    throw new Error("This EPS was not made by Illustrator or CorelDRAW, so its layers can't be read. Export it as SVG and upload that.");
  }
  throw new Error("Upload an EPS or SVG file.");
}
