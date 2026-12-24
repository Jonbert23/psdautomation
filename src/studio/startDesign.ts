import { emptyDesign, type Design } from "@shared/design";
import type { GarmentProfile } from "@shared/types";
import { profileReadyForAutomation } from "@shared/validation";
import { api } from "../lib/api";

/** "" when the garment can be designed on, else what to finish first. */
export function designBlocker(profile: GarmentProfile): string {
  const ready = profileReadyForAutomation(profile);
  if (ready.ok) return "";
  return "Finish this layout first: it needs parts, sizes and a PNG preset for every part and size.";
}

/** Creates a design for a garment and returns it, ready to open in Studio. */
export async function startDesign(profile: GarmentProfile, existing: Design[]): Promise<Design> {
  const blocker = designBlocker(profile);
  if (blocker) throw new Error(blocker);
  const base = `${profile.name || "Garment"} project`;
  const taken = new Set(existing.map((d) => d.name));
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
  return api().designs.save(emptyDesign(profile, name));
}
