import { emptyDesign, type Design } from "@shared/design";
import { applyTemplate, type DesignTemplate } from "@shared/designTemplates";
import type { GarmentProfile } from "@shared/types";
import { prepareTemplate } from "../studio/cloudLibrary";
import { designBlocker } from "../studio/startDesign";
import { api } from "./api";
import { panelAspects } from "./garmentThumb";

/**
 * Starting a project from a template, outside Studio: the template is applied to a fresh design on the layout,
 * the same way Studio's Templates panel applies it, and saved. Studio then opens it.
 */

/** A preview design: the template on the layout, never saved. Its id changes with the template's version. */
export function templatePreview(profile: GarmentProfile, t: DesignTemplate, aspects?: Record<string, number>): Design {
  const base = emptyDesign(profile, t.name);
  const design = applyTemplate(base, profile, t, undefined, aspects);
  const stamp = `${t.cloud?.version ?? 0}`;
  return { ...design, id: `tpl:${t.id}:${stamp}`, updatedAt: stamp };
}

/** A unique project name from the template's name. */
export function projectNameFor(t: DesignTemplate, existing: readonly Design[]): string {
  const taken = new Set(existing.map((d) => d.name));
  let name = t.name;
  for (let n = 2; taken.has(name); n++) name = `${t.name} ${n}`;
  return name;
}

/** Creates and saves a project with the template applied. Throws with a plain reason when it can't. */
export async function startFromTemplate(profile: GarmentProfile, t: DesignTemplate, existing: readonly Design[]): Promise<Design> {
  const blocker = designBlocker(profile);
  if (blocker) throw new Error(blocker);
  const { template, problem } = await prepareTemplate(t);
  if (!template) throw new Error(problem ?? "This template isn't ready to use.");
  const aspects = await panelAspects(profile).catch(() => undefined);
  const design = applyTemplate(emptyDesign(profile, projectNameFor(template, existing)), profile, template, undefined, aspects);
  return api().designs.save(design);
}
