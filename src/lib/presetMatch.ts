import type { GarmentPart, PresetAssignment, SizeDefinition } from "@shared/types";

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\.png$/i, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function baseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath;
}

/**
 * Pairs PNG files with empty size × part cells by file name.
 * A file matches when its name contains the size label as a whole word AND either the
 * part's Photoshop layer name or every word of the part name (e.g. "front_XL.png", "XL-left sleeve.png").
 * Cells that already have a preset are never changed, and a file is used at most once per part.
 */
export function matchPresets(
  files: string[],
  sizes: SizeDefinition[],
  parts: GarmentPart[],
  existing: PresetAssignment[],
): { added: PresetAssignment[]; empty: number } {
  const added: PresetAssignment[] = [];
  let empty = 0;
  const indexed = files.map((path) => ({ path, words: tokens(baseName(path)) }));

  for (const size of sizes) {
    const sizeWord = size.label.trim().toLowerCase();
    if (!sizeWord) continue;
    for (const part of parts) {
      const taken = existing.some((a) => a.sizeId === size.id && a.partId === part.id && a.filePath.trim());
      if (taken) continue;
      const layerWords = tokens(part.photoshopLayer);
      const nameWords = tokens(part.name);
      const candidates = indexed.filter(({ words }) => {
        if (!words.includes(sizeWord)) return false;
        const byLayer = layerWords.length > 0 && layerWords.every((w) => words.includes(w));
        const byName = nameWords.length > 0 && nameWords.every((w) => words.includes(w));
        return byLayer || byName;
      });
      // Prefer the shortest name: "front_xl.png" over "front_xl_old.png".
      candidates.sort((a, b) => a.words.length - b.words.length);
      const pick = candidates[0];
      if (pick) added.push({ sizeId: size.id, partId: part.id, filePath: pick.path });
      else empty += 1;
    }
  }
  return { added, empty };
}
