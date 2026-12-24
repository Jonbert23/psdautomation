import type { CSSProperties } from "react";
import { type Design } from "@shared/design";
import { documentColors } from "@shared/designTemplates";

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * A soft gradient from a kit's colours for the picture tile behind it, as the `--tile-bg` CSS variable.
 * Each colour is blended into the theme's tile colour (`--tile`), so the garment keeps reading in light and dark.
 * Order: second colour (top left), main colour (middle), third colour (bottom right); the main colour is the
 * garment's own base, so it stays the quietest.
 */
export function tileGradient(colors: readonly string[] | undefined): CSSProperties | undefined {
  const list = (colors ?? []).filter((c) => HEX.test(c));
  if (!list.length) return undefined;
  const [main, second = main, third = second] = list;
  const mix = (c: string, share: number) => `color-mix(in oklab, ${c} ${share}%, var(--tile))`;
  return {
    "--tile-bg": `linear-gradient(135deg, ${mix(second, 46)} 0%, ${mix(main, 26)} 52%, ${mix(third, 46)} 100%)`,
  } as CSSProperties;
}

/** The same, from a project's own colours (most used first). */
export function designTileGradient(design: Design): CSSProperties | undefined {
  return tileGradient(documentColors(design).slice(0, 3));
}
