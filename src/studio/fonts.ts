/** Fonts bundled with the app, so every PC renders text the same way (no system font fallbacks). */
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "@fontsource/oswald/400.css";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/600.css";
import "@fontsource/oswald/700.css";
import "@fontsource/anton/400.css";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/montserrat/900.css";
import "@fontsource/russo-one/400.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/audiowide/400.css";
import "@fontsource/black-ops-one/400.css";
import "@fontsource/teko/500.css";
import "@fontsource/teko/600.css";
import "@fontsource/teko/700.css";
import "@fontsource/saira-stencil-one/400.css";
import "@fontsource/graduate/400.css";
import "@fontsource/pirata-one/400.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import type { Design } from "@shared/design";
import { fontFamily, fontWeight } from "@shared/design";
import { FONT_CATALOG, catalogFontPath } from "@shared/fontCatalog";

/**
 * The 400+ catalogue fonts ship as files in public/fonts (dist/fonts when built). Each weight is registered
 * as a FontFace up front, but a FontFace only downloads once text asks for it (the editor, a thumbnail or
 * ensureDesignFonts), so registering all of them costs nothing until a font is actually used.
 */
// Kept on the global object so a second copy of this module (hot reload in dev) reuses the faces instead of adding duplicates.
const globalFaces = globalThis as unknown as { __shuzeeCatalogFaces?: Map<string, FontFace> };
const catalogFaces = (globalFaces.__shuzeeCatalogFaces ??= new Map<string, FontFace>());
const faceKey = (family: string, weight: number) => `${family}|${weight}`;

function registerCatalogFonts(): void {
  if (typeof document === "undefined" || typeof FontFace === "undefined" || catalogFaces.size) return;
  for (const font of FONT_CATALOG) {
    for (const weight of font.weights) {
      // Relative to the page: http://localhost:5173/fonts/... in dev, file:///.../dist/fonts/... when built.
      const href = new URL(catalogFontPath(font.id, weight), document.baseURI).href;
      const face = new FontFace(font.family, `url("${href}") format("woff2")`, { weight: String(weight), style: "normal", display: "swap" });
      document.fonts.add(face);
      catalogFaces.set(faceKey(font.family, weight), face);
    }
  }
}
registerCatalogFonts();

/** Loads every font a design uses. Throws when one can't load, so a run never swaps fonts silently. */
export async function ensureDesignFonts(design: Design): Promise<void> {
  const wanted = new Map<string, { family: string; weight: number }>();
  for (const part of Object.values(design.parts)) {
    for (const layer of part.layers) {
      if (layer.kind !== "text") continue;
      const family = fontFamily(layer.font);
      const weight = fontWeight(layer.font, layer.weight);
      wanted.set(`${weight} 64px "${family}"`, { family, weight });
    }
  }
  for (const [spec, { family, weight }] of wanted) {
    const face = catalogFaces.get(faceKey(family, weight));
    if (face) {
      // A catalogue font: load its own file, so a missing or broken file fails loudly instead of falling back.
      try {
        await face.load();
      } catch {
        throw new Error(`The font "${family}" could not be loaded.`);
      }
      if (face.status !== "loaded") throw new Error(`The font "${family}" could not be loaded.`);
      continue;
    }
    await document.fonts.load(spec, "AZaz09");
    if (!document.fonts.check(spec, "AZaz09")) throw new Error(`The font "${family}" could not be loaded.`);
  }
}

/** Starts loading one font weight (used by the font picker to preview a row); resolves when it has loaded or failed. */
export function loadFontPreview(family: string, weight: number): Promise<void> {
  const face = catalogFaces.get(faceKey(family, weight));
  if (!face) return Promise.resolve();
  return face.load().then(
    () => undefined,
    () => undefined,
  );
}
