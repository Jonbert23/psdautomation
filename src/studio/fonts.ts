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

/** Loads every font a design uses. Throws when one can't load, so a run never swaps fonts silently. */
export async function ensureDesignFonts(design: Design): Promise<void> {
  const wanted = new Map<string, string>();
  for (const part of Object.values(design.parts)) {
    for (const layer of part.layers) {
      if (layer.kind !== "text") continue;
      const spec = `${fontWeight(layer.font, layer.weight)} 64px "${fontFamily(layer.font)}"`;
      wanted.set(spec, fontFamily(layer.font));
    }
  }
  for (const [spec, family] of wanted) {
    await document.fonts.load(spec, "AZaz09");
    if (!document.fonts.check(spec, "AZaz09")) throw new Error(`The font "${family}" could not be loaded.`);
  }
}
