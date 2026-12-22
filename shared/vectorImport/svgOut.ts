import { hex, type VectorDoc, type VNode } from "./types";

/** An SVG of a document or of some of its nodes, for previews (clipping included). */
export function nodesToSvg(nodes: VNode[], width: number, height: number, viewBox?: [number, number, number, number]): string {
  let clipId = 0;
  const defs: string[] = [];
  const draw = (n: VNode): string => {
    if (n.hidden) return "";
    if (n.kind === "path") {
      const fill = n.fill ? hex(n.fill) : "none";
      const stroke = n.stroke ? ` stroke="${hex(n.stroke.color)}" stroke-width="${n.stroke.width}"` : "";
      const op = n.opacity < 1 ? ` opacity="${n.opacity}"` : "";
      const rule = n.evenOdd ? ` fill-rule="evenodd"` : "";
      return `<path d="${n.d}" fill="${fill}"${stroke}${op}${rule}/>`;
    }
    const inner = n.children.map(draw).join("");
    const op = n.opacity !== undefined && n.opacity < 1 ? ` opacity="${n.opacity}"` : "";
    if (!n.clip) return `<g${op}>${inner}</g>`;
    const id = `c${clipId++}`;
    defs.push(`<clipPath id="${id}"><path d="${n.clip}"/></clipPath>`);
    return `<g clip-path="url(#${id})"${op}>${inner}</g>`;
  };
  const body = nodes.map(draw).join("");
  const vb = viewBox ?? [0, 0, width, height];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(" ")}" width="${width}" height="${height}"><defs>${defs.join("")}</defs>${body}</svg>`;
}

export const toSvg = (doc: VectorDoc): string => nodesToSvg(doc.layers, doc.width, doc.height);

/** Art (a vector layer's groups) as an SVG, fitted into `size` when given (else at its own size). */
export function artToSvg(art: { vw: number; vh: number; groups: { color: string; d: string; opacity?: number; evenOdd?: boolean; stroke?: number; clips?: string[]; at?: [number, number][] }[] }, background?: string): string {
  const defs: string[] = [];
  const clipIds = new Map<string, string>();
  const clipId = (d: string) => {
    let id = clipIds.get(d);
    if (!id) {
      id = `k${clipIds.size}`;
      clipIds.set(d, id);
      defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    }
    return id;
  };
  const body = art.groups
    .map((g) => {
      const op = g.opacity !== undefined && g.opacity < 1 ? ` opacity="${g.opacity}"` : "";
      const paint = g.stroke ? `fill="none" stroke="${g.color}" stroke-width="${g.stroke}"` : `fill="${g.color}"${g.evenOdd ? ` fill-rule="evenodd"` : ""}`;
      let el: string;
      if (g.at?.length) {
        // A repeated motif: defined once, placed at each offset.
        const id = `m${defs.length}`;
        defs.push(`<path id="${id}" d="${g.d}"/>`);
        el = `<g ${paint}${op}>${g.at.map(([x, y]) => `<use href="#${id}" x="${x}" y="${y}"/>`).join("")}</g>`;
      } else el = `<path d="${g.d}" ${paint}${op}/>`;
      for (const c of [...(g.clips ?? [])].reverse()) el = `<g clip-path="url(#${clipId(c)})">${el}</g>`;
      return el;
    })
    .join("");
  const bg = background ? `<rect width="${art.vw}" height="${art.vh}" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${art.vw} ${art.vh}"><defs>${defs.join("")}</defs>${bg}${body}</svg>`;
}

/** A pattern tile repeated over a w × h area, for previews. */
export function tileToSvg(tile: { d: string; w: number; h: number; shift?: number }, color: string, w: number, h: number, background = "#1c1917", angle = 0): string {
  const cells = Math.max(3, Math.round(w / tile.w));
  const scale = w / (cells * tile.w);
  // Cover the whole square even when the rows are turned.
  const reach = Math.hypot(w, h) / scale;
  const cols = Math.ceil(reach / tile.w) + 1;
  const rows = Math.ceil(reach / tile.h) + 1;
  const uses: string[] = [];
  for (let j = -rows; j <= rows; j++) {
    const off = ((((j * (tile.shift ?? 0)) % 1) + 1) % 1) * tile.w;
    for (let i = -cols; i <= cols; i++) uses.push(`<use href="#m" x="${i * tile.w + off}" y="${j * tile.h}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${background}"/><defs><path id="m" d="${tile.d}" fill="${color}"/></defs><g transform="translate(${w / 2} ${h / 2}) rotate(${angle}) scale(${scale})">${uses.join("")}</g></svg>`;
}

/**
 * A template's front as one SVG: every vector layer that covers the whole panel (as imported templates' layers do),
 * stacked bottom first, on its background colour. Layers drawn at another size are left out; `fallback` fills an
 * empty front.
 */
export function templateFrontSvg(front: { background: string | null; layers: readonly { kind: string }[] } | undefined, fallback: string): string {
  type Vec = { kind: "vector"; vw: number; vh: number; groups: Parameters<typeof artToSvg>[0]["groups"]; x?: number; y?: number; w?: number; h?: number; visible?: boolean };
  const vectors = (front?.layers ?? []).filter((l): l is Vec => l.kind === "vector" && (l as Vec).visible !== false);
  const base = vectors[0];
  if (!base) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 10"><rect width="8" height="10" fill="${front?.background ?? fallback}"/></svg>`;
  const whole = (l: Vec) => l.vw === base.vw && l.vh === base.vh && (l.x ?? 0) === 0 && (l.y ?? 0) === 0 && (l.w ?? 1) === 1 && (l.h ?? 1) === 1;
  const groups = vectors.filter(whole).flatMap((l) => l.groups);
  return artToSvg({ vw: base.vw, vh: base.vh, groups }, front?.background ?? undefined);
}
