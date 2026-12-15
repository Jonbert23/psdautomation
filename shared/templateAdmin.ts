import type { Design, DesignLayer, PartDesign } from "./design";
import type { DesignTemplate } from "./designTemplates";
import type { GarmentProfile } from "./types";

/**
 * Template management. Only the listed accounts may edit, delete or restore design templates; everyone else just
 * uses them. The check runs in the main process on every change (the renderer only hides the controls).
 */
export const TEMPLATE_ADMIN_EMAILS: readonly string[] = ["jonbertandam@gmail.com"];

export function canManageTemplates(account: { email?: string | null } | null | undefined): boolean {
  const email = (account?.email ?? "").trim().toLowerCase();
  return !!email && TEMPLATE_ADMIN_EMAILS.includes(email);
}

/** What an admin changed on this computer: whole edited templates (by id) and the ids of deleted ones. */
export interface TemplateEdits {
  saved: Record<string, DesignTemplate>;
  deleted: string[];
}

export const emptyTemplateEdits = (): TemplateEdits => ({ saved: {}, deleted: [] });

/**
 * The built-in list with this computer's edits on top: edited templates replace theirs in place, deleted ones go.
 * An edit of a template that is no longer in the library is ignored, so removed templates can't come back.
 */
export function mergeTemplates(builtIn: readonly DesignTemplate[], edits: TemplateEdits | null | undefined): DesignTemplate[] {
  if (!edits) return [...builtIn];
  const gone = new Set(edits.deleted);
  return builtIn.filter((t) => !gone.has(t.id)).map((t) => edits.saved[t.id] ?? t);
}

/* ---------- a template opened in the Studio editor ---------- */

/** Stand-ins for the garment's own name and number fields, so a saved template works on any layout. */
export const FIELD_NAME = "{@name}";
export const FIELD_NUMBER = "{@number}";

/** A part's design with the layout's own field keys swapped for the stand-ins (or back again). */
function swapFields(part: PartDesign, from: Record<string, string>): PartDesign {
  const layers: DesignLayer[] = part.layers.map((l) => {
    if (l.kind !== "text") return structuredClone(l);
    let text = l.text;
    for (const [a, b] of Object.entries(from)) text = text.split(a).join(b);
    return { ...structuredClone(l), text };
  });
  return { ...structuredClone(part), layers };
}

export function fieldTokens(profile: GarmentProfile): { name: string | null; number: string | null } {
  const attrs = [...profile.attributes].sort((a, b) => a.sortOrder - b.sortOrder);
  const name = attrs.find((a) => a.type === "text")?.key ?? null;
  const number = attrs.find((a) => a.type === "number")?.key ?? null;
  return { name, number };
}

/** Which of the layout's parts are the front, back and a sleeve. */
export type PartRoles = { front?: string; back?: string; others: string[] };

/**
 * The template as it now looks in the editor: each role keeps the exact layers on its part. Colours, fonts, crest
 * and sponsor stay on the template so the panel's colour chips and search still work.
 */
export function templateFromDraft(base: DesignTemplate, draft: Design, profile: GarmentProfile, roles: PartRoles, name: string): DesignTemplate {
  const tokens = fieldTokens(profile);
  const toStandIn: Record<string, string> = {};
  if (tokens.name) toStandIn[`{${tokens.name}}`] = FIELD_NAME;
  if (tokens.number) toStandIn[`{${tokens.number}}`] = FIELD_NUMBER;
  const part = (id?: string) => (id && draft.parts[id] ? swapFields(draft.parts[id], toStandIn) : undefined);
  const front = part(roles.front);
  const back = part(roles.back) ?? front;
  const other = part(roles.others[0]) ?? front;
  if (!front || !back || !other) throw new Error("This template has no front to save. Add a design to the front first.");
  const background = front.background;
  return {
    ...base,
    name: name.trim() || base.name,
    colors: [background && /^#[0-9a-f]{6}$/i.test(background) ? background : base.colors[0], base.colors[1], base.colors[2], base.colors[3]],
    snapshot: { front, back, other },
  };
}

/** A saved part on a layout: the stand-ins become the layout's own fields; text for a field it lacks is dropped. */
export function snapshotPart(part: PartDesign, fields: { name?: { key: string } | null; number?: { key: string } | null }): PartDesign {
  const layers = part.layers.flatMap((l): DesignLayer[] => {
    if (l.kind !== "text") return [structuredClone(l)];
    let text = l.text;
    for (const [token, field] of [[FIELD_NAME, fields.name], [FIELD_NUMBER, fields.number]] as const) {
      if (!text.includes(token)) continue;
      if (!field) return [];
      text = text.split(token).join(`{${field.key}}`);
    }
    return [{ ...structuredClone(l), text }];
  });
  return { ...structuredClone(part), layers };
}
