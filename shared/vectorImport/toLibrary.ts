import { type DesignLayer, type PartDesign, type VectorGroup, vectorLayer } from "../design";
import { type DesignTemplate, templatePart } from "../designTemplates";
import type { BackgroundDef, PatternDef, ShapeDef } from "../elements";
import { FIELD_NAME, FIELD_NUMBER } from "../templateAdmin";
import type { Art, ArtGroup, DesignPart, ElementCandidate, Extraction, FracBox, PatternCandidate } from "./extract";
import { mapD } from "./geom";

/** Extraction results as library entries and templates, the way the admin named and grouped them. */

const groupsOf = (art: Art): VectorGroup[] => art.groups.map((g) => ({ ...g, original: g.color, share: 0 }));

export function elementToShape(el: ElementCandidate, meta: { id: string; label: string; group: string }): ShapeDef {
  const box = { x: el.box.x, y: el.box.y, w: el.box.w, h: el.box.h };
  if (el.path) return { id: meta.id, label: meta.label, group: meta.group, path: el.path, square: true, box, color: el.colors[0] };
  // Several colours: kept as artwork, added to a design as a vector layer.
  return { id: meta.id, label: meta.label, group: meta.group, path: "", square: true, box, art: { vw: el.art.vw, vh: el.art.vh, groups: groupsOf(el.art) } };
}

/**
 * An element as a background: its artwork placed in the design's whole artboard, so it lands where it sat in the
 * design when it is spread over a part.
 */
export function elementToBackground(el: ElementCandidate, meta: { id: string; label: string; group: string }, design: { width: number; height: number }): BackgroundDef {
  const W = design.width;
  const H = design.height;
  const ox = el.box.x * W;
  const oy = el.box.y * H;
  let groups: VectorGroup[];
  if (el.path) {
    const bw = el.box.w * W;
    const bh = el.box.h * H;
    const d = mapD(el.path, (x, y) => [ox + (x / 100) * bw, oy + (y / 100) * bh]);
    groups = [{ color: el.colors[0], d, original: el.colors[0], share: 0 }];
  } else {
    // The element's art is in its own box, at its size: only a move is needed.
    const move = (d: string) => mapD(d, (x, y) => [x + ox, y + oy]);
    groups = el.art.groups.map((g) => ({ ...g, d: move(g.d), ...(g.clips ? { clips: g.clips.map(move) } : {}), original: g.color, share: 0 }));
  }
  return { id: meta.id, label: meta.label, group: meta.group, art: { vw: W, vh: H, groups } };
}

/** The repeat at the density it had in the design: a cell's width as a share of the design's shorter side. */
export function patternToDef(p: PatternCandidate, meta: { id: string; label: string; category: string }, design: { width: number; height: number }): PatternDef {
  const scale = Math.min(1, Math.max(0.01, p.tile.w / Math.min(design.width, design.height)));
  return {
    id: meta.id,
    label: meta.label,
    category: meta.category,
    tags: `imported ${p.source}`,
    kind: "tile",
    tile: p.tile,
    scale: Math.round(scale * 1000) / 1000,
    angle: p.angle,
  };
}

/** Placeholder field keys, swapped for the garment's own name and number fields when the template is used. */
const FIELDS = { name: { key: FIELD_NAME.slice(1, -1), label: "Name" }, number: { key: FIELD_NUMBER.slice(1, -1), label: "Number" } };

/** One layer of an imported template: a name and the design's artwork that goes in it, bottom to top. */
export interface TemplateLayerPlan {
  name: string;
  groups: ArtGroup[];
}

const overlaps = (a: FracBox, b: FracBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * The design's runs of paths as template layers, one per card (`cardOf` gives a run's card: a key and a name). A
 * run joins the card's earlier layer when nothing drawn between them overlaps it, so the stacking is exactly the
 * file's; otherwise it starts another layer of that card ("Name (2)").
 */
export function planTemplateLayers(parts: DesignPart[], cardOf: (owner: string | null) => { key: string; name: string }): TemplateLayerPlan[] {
  const layers: { key: string; name: string; groups: ArtGroup[]; boxes: FracBox[] }[] = [];
  for (const part of parts) {
    const card = cardOf(part.owner);
    let at = -1;
    for (let i = layers.length - 1; i >= 0; i--) {
      if (layers[i].key === card.key) {
        at = i;
        break;
      }
    }
    const blocked = at >= 0 && layers.slice(at + 1).some((l) => l.boxes.some((b) => overlaps(b, part.box)));
    if (at >= 0 && !blocked) {
      layers[at].groups.push(...part.groups);
      layers[at].boxes.push(part.box);
    } else layers.push({ key: card.key, name: card.name, groups: [...part.groups], boxes: [part.box] });
  }
  // A card split over several layers: number them so each can be told apart.
  const seen = new Map<string, number>();
  return layers.map((l) => {
    const n = (seen.get(l.key) ?? 0) + 1;
    seen.set(l.key, n);
    return { name: n > 1 ? `${l.name} (${n})` : l.name, groups: l.groups };
  });
}

/**
 * The whole design as a template: the artwork over each panel (mirrored on the back, as the design is one flat
 * panel), with the usual team name and number on top so it works like every other template. With `layers`, the
 * artwork is split into those layers (each still across the whole panel, so they line up); otherwise it is one.
 */
export function designToTemplate(
  ex: Extraction,
  meta: { id: string; name: string; group: string; lettering: boolean; layers?: TemplateLayerPlan[] },
): DesignTemplate {
  const base: DesignTemplate = { id: meta.id, name: meta.name, group: meta.group, colors: ex.colors, layers: [] };
  const plan: TemplateLayerPlan[] = meta.layers?.length ? meta.layers : [{ name: meta.name, groups: ex.design.groups }];
  const part = (role: "front" | "back" | "other"): PartDesign => {
    const lettering = meta.lettering ? templatePart(base, role, FIELDS).layers.filter((l) => l.kind === "text") : [];
    const art: DesignLayer[] = plan.map((l) =>
      vectorLayer(
        { vw: ex.design.vw, vh: ex.design.vh, groups: groupsOf({ vw: ex.design.vw, vh: ex.design.vh, groups: l.groups }) },
        // Body panels take the design as drawn; sleeves are another shape, so they are covered without squashing.
        { name: l.name, x: 0, y: 0, w: 1, h: 1, sizing: "stretch", fit: role === "other" ? "cover" : "stretch", ...(role === "back" ? { flipX: true } : {}) },
      ),
    );
    return { background: ex.colors[0], layers: [...art, ...lettering] };
  };
  return { ...base, snapshot: { front: part("front"), back: part("back"), other: part("other") } };
}
