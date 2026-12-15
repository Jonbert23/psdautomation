import type { VectorGroup } from "./design";

/**
 * Recolouring vector art from one colour pick.
 *
 * - The swatches show each colour once: pieces that share a colour (a combined fade is often dozens of pieces in one
 *   colour) are one swatch, and changing it changes all of them.
 * - "All colours" turns the whole art to one hue but keeps each piece's lightness relative to the rest, so a fade from
 *   light to dark stays a fade, only in the new colour.
 */

/** The art's colours, once each, in order of first use, with the pieces that use each. */
export function colourSwatches(groups: Pick<VectorGroup, "color" | "share">[]): { color: string; indices: number[]; share: number }[] {
  const by = new Map<string, { color: string; indices: number[]; share: number }>();
  groups.forEach((g, i) => {
    const key = g.color.slice(0, 7).toLowerCase();
    const s = by.get(key) ?? { color: g.color.slice(0, 7), indices: [], share: 0 };
    s.indices.push(i);
    s.share += g.share;
    by.set(key, s);
  });
  return [...by.values()];
}

/** Every piece in the same colour as piece `i` takes `color`. */
export function recolourLike<G extends Pick<VectorGroup, "color">>(groups: G[], i: number, color: string): G[] {
  const key = groups[i]?.color.slice(0, 7).toLowerCase();
  if (!key) return groups;
  return groups.map((g) => (g.color.slice(0, 7).toLowerCase() === key ? { ...g, color: color.slice(0, 7) } : g));
}

/**
 * The whole art in the hue and saturation of `color`, each piece keeping its lightness step from the original colours
 * (so repeated picks never drift), centred on the picked colour's lightness.
 */
export function tintAll<G extends Pick<VectorGroup, "color" | "original" | "share">>(groups: G[], color: string): G[] {
  const target = hexToHsl(color);
  const ls = groups.map((g) => hexToHsl(g.original || g.color)[2]);
  const weight = groups.reduce((a, g) => a + (g.share || 0), 0);
  const mean = weight > 0 ? groups.reduce((a, g, i) => a + ls[i] * (g.share || 0), 0) / weight : ls.reduce((a, b) => a + b, 0) / (ls.length || 1);
  return groups.map((g, i) => ({ ...g, color: hslToHex(target[0], target[1], Math.min(0.97, Math.max(0.03, ls[i] - mean + target[2]))) }));
}

/** [hue 0-360, saturation 0-1, lightness 0-1]. */
export function hexToHsl(hex: string): [number, number, number] {
  const n = hex.replace("#", "").slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(n.slice(k, k + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Relative luminance (0 dark – 1 light) of a #rrggbb colour. */
export function luminance(hex: string): number {
  const n = hex.replace("#", "").slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((k) => {
    const c = parseInt(n.slice(k, k + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours (1–21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/**
 * A first colour for a new pattern that shows on what it covers: the part's own colour when it stands out (navy
 * lines in white letters on a navy kit), otherwise black on light and white on dark.
 */
export function patternColourFor(fill: string | null, partColour: string | null): string {
  const base = fill && /^#[0-9a-f]{6}/i.test(fill) && !/^#[0-9a-f]{6}00$/i.test(fill) ? fill.slice(0, 7) : partColour;
  if (!base || !/^#[0-9a-f]{6}/i.test(base)) return "#ffffff";
  if (partColour && /^#[0-9a-f]{6}/i.test(partColour) && contrast(base, partColour.slice(0, 7)) >= 2.5) return partColour.slice(0, 7);
  return luminance(base) > 0.4 ? "#000000" : "#ffffff";
}
