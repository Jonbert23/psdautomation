import { type ArtGroup, commonTrail, type ElementCandidate, looksLikeBackground } from "./extract";
import { mapD, windClockwise } from "./geom";

/**
 * Combining the elements of one colour into one, as the admin decides in the review: which pieces go together,
 * and which are taken out. Pieces keep their places in the design.
 */

/** Elements with this in common may be combined: exactly the same colours, and both hidden or both visible. */
export const colourKey = (e: ElementCandidate): string => `${[...e.colors].sort().join(",")}|${e.hidden ? "hidden" : ""}`;

/** One card in the review: a single element, or several of one colour combined. */
export interface ElementCard {
  /** The element's id, or "mix:" and the colour key for a combination. */
  id: string;
  key: string;
  members: ElementCandidate[];
}

/**
 * The cards to show. With `combine` on, the elements of each colour key become one card, except those taken out
 * (`apart`), which stay on their own. Biggest first, by the area of what they cover.
 */
export function elementCards(elements: ElementCandidate[], combine: boolean, apart: ReadonlySet<string>): ElementCard[] {
  const cards: ElementCard[] = [];
  const byKey = new Map<string, ElementCard>();
  for (const e of elements) {
    const key = colourKey(e);
    if (!combine || apart.has(e.id)) {
      cards.push({ id: e.id, key, members: [e] });
      continue;
    }
    const card = byKey.get(key);
    if (card) card.members.push(e);
    else {
      const next = { id: `mix:${key}`, key, members: [e] };
      byKey.set(key, next);
      cards.push(next);
    }
  }
  // A colour with one piece left is just that piece.
  return cards.map((c) => (c.members.length === 1 ? { ...c, id: c.members[0].id } : c));
}

/** A piece's artwork in the design's coordinates (points of the artboard). */
export function placed(e: ElementCandidate, W: number, H: number): ArtGroup[] {
  const ox = e.box.x * W;
  const oy = e.box.y * H;
  if (e.path) {
    const bw = e.box.w * W;
    const bh = e.box.h * H;
    return [{ color: e.colors[0], d: mapD(e.path, (x, y) => [ox + (x / 100) * bw, oy + (y / 100) * bh]) }];
  }
  const move = (d: string) => mapD(d, (x, y) => [x + ox, y + oy]);
  return e.art.groups.map((g) => ({ ...g, d: move(g.d), ...(g.clips ? { clips: g.clips.map(move) } : {}) }));
}

const plain = (g: ArtGroup) => g.opacity === undefined && !g.evenOdd && g.stroke === undefined && !g.clips?.length && !g.at;

/** The members as one element, each where it sits in the design. `design` is the artboard size. */
export function combineElements(members: ElementCandidate[], design: { width: number; height: number }, id: string, name: string): ElementCandidate {
  if (members.length === 1) return members[0];
  const W = design.width;
  const H = design.height;
  const x0 = Math.min(...members.map((m) => m.box.x));
  const y0 = Math.min(...members.map((m) => m.box.y));
  const x1 = Math.max(...members.map((m) => m.box.x + m.box.w));
  const y1 = Math.max(...members.map((m) => m.box.y + m.box.h));
  const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const vw = box.w * W;
  const vh = box.h * H;
  const ox = x0 * W;
  const oy = y0 * H;
  const local = (d: string) => mapD(d, (x, y) => [x - ox, y - oy]);

  // Plain fills of one colour join into one outline (turned the same way, so overlaps stay filled); the rest stay
  // as they are, in order.
  const groups: ArtGroup[] = [];
  const joined = new Map<string, ArtGroup>();
  for (const m of members) {
    for (const g of placed(m, W, H)) {
      const at = { ...g, d: local(g.d), ...(g.clips ? { clips: g.clips.map(local) } : {}) };
      if (!plain(at)) {
        groups.push(at);
        continue;
      }
      const d = windClockwise(at.d);
      const into = joined.get(at.color);
      if (into) into.d += d;
      else {
        const next = { color: at.color, d };
        joined.set(at.color, next);
        groups.push(next);
      }
    }
  }

  const colors = [...new Set(members.flatMap((m) => m.colors))];
  const el: ElementCandidate = {
    id,
    name,
    source: members.map((m) => m.source).reduce((a, b) => (a === b ? a : commonTrail(a, b))),
    art: { vw, vh, groups },
    box,
    paths: members.reduce((n, m) => n + m.paths, 0),
    colors,
    copies: 1,
    members: members.map((m) => m.id),
  };
  if (members.some((m) => m.hidden)) el.hidden = true;
  if (looksLikeBackground(colors, box, groups.map((g) => g.d))) el.suggest = "background";
  // All flat pieces: still one recolourable outline, kept in a 0–100 square like other flat elements.
  if (members.every((m) => m.path) && groups.length === 1 && vw > 0 && vh > 0) {
    el.path = mapD(groups[0].d, (x, y) => [(x / vw) * 100, (y / vh) * 100]);
    el.art = { vw, vh, groups: [] };
  }
  return el;
}
