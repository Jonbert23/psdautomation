import type { Design } from "@shared/design";
import type { GarmentProfile, ProductionOrder } from "@shared/types";
import type { ValidationIssue } from "@shared/types";
import { profileReadyForAutomation, validateOrder } from "@shared/validation";
import { fileName, plural } from "../../lib/format";

/**
 * Pure rules behind the order form and the 3-step order dialog (Project → Players → Output).
 * Kept free of React so they can be tested on their own.
 */

export type OrderStep = 1 | 2 | 3;

export const STEP_LABELS: Record<OrderStep, string> = { 1: "Project", 2: "Players", 3: "Output" };

export interface CheckItem {
  ok: boolean;
  text: string;
  /** The step that fixes it. */
  step: OrderStep;
}

const isRowIssue = (i: ValidationIssue) => i.path === "items" || i.path.startsWith("items.");

/** The "Before you run" list, in the order the form asks for things. */
export function buildChecklist(order: ProductionOrder, profile: GarmentProfile | null, designs: Design[]): CheckItem[] {
  const layoutCheck = profile ? profileReadyForAutomation(profile) : null;
  const issues = profile ? validateOrder(order, profile).issues : [];
  const issueAt = (path: string) => issues.find((i) => i.path === path);
  const orderDesign = order.designId ? designs.find((d) => d.id === order.designId) : undefined;
  const rowIssues = issues.filter(isRowIssue);
  return [
    { step: 1, ok: Boolean(layoutCheck?.ok), text: layoutCheck?.ok ? "Layout is complete" : layoutCheck?.issues[0]?.message ?? "Pick a layout" },
    {
      step: 1,
      ok: !issueAt("designTemplatePath") && (!order.designId || Boolean(orderDesign)),
      text: order.designId
        ? orderDesign
          ? `Project: ${orderDesign.name}`
          : "The chosen project was deleted"
        : issueAt("designTemplatePath")
          ? "Pick a project or a Photoshop file"
          : `Photoshop file: ${fileName(order.designTemplatePath)}`,
    },
    {
      step: 2,
      ok: rowIssues.length === 0,
      text: issueAt("items") ? "Add at least one row" : rowIssues.length ? `${plural(rowIssues.length, "problem")} in the rows` : `${plural(order.items.length, "row")} filled in`,
    },
    { step: 3, ok: !issueAt("name"), text: issueAt("name") ? "Give the order a name" : "Order has a name" },
    { step: 3, ok: !issueAt("outputFolder"), text: issueAt("outputFolder") ? "Pick an output folder" : "Output folder chosen" },
    { step: 3, ok: !issueAt("exportFormats"), text: issueAt("exportFormats") ? "Tick at least one file type" : "File type chosen" },
    { step: 3, ok: !issueAt("namingTemplate"), text: issueAt("namingTemplate")?.message ?? "File name pattern is valid" },
  ];
}

/**
 * Why a step can't be left yet ("" when it can). Steps 1 and 2 gate Next; step 3 gates Run.
 * A step only reports its own problems, so an empty name never blocks choosing the players.
 */
export function stepBlocker(step: OrderStep, order: ProductionOrder, profile: GarmentProfile | null, designs: Design[]): string {
  if (!profile) return "Pick a layout first.";
  if (step === 1) {
    const ready = profileReadyForAutomation(profile);
    if (!ready.ok) return "This layout isn't finished. Finish it in Layouts first.";
    if (order.designId) return designs.some((d) => d.id === order.designId) ? "" : "The chosen project was deleted. Pick another.";
    return order.designTemplatePath.trim() ? "" : "Choose a project or a Photoshop file.";
  }
  const issues = validateOrder(order, profile).issues;
  if (step === 2) {
    if (order.items.length === 0) return "Add at least one player.";
    const rows = issues.filter(isRowIssue);
    if (!rows.length) return "";
    return rows.length === 1 ? rows[0].message : `Fix ${plural(rows.length, "problem")} in the rows (first: ${rows[0].message})`;
  }
  const rest = issues.filter((i) => !isRowIssue(i) && i.path !== "designTemplatePath" && i.path !== "profileId");
  if (!rest.length) return "";
  const first = rest[0];
  if (first.path === "name") return "Give the order a name.";
  if (first.path === "outputFolder") return "Pick the folder for the finished files.";
  if (first.path === "exportFormats") return "Tick at least one file type.";
  return first.message;
}

/** The first step that still has a problem, or null when the order can run. */
export function firstBlockedStep(order: ProductionOrder, profile: GarmentProfile | null, designs: Design[]): OrderStep | null {
  for (const s of [1, 2, 3] as OrderStep[]) if (stepBlocker(s, order, profile, designs)) return s;
  return null;
}

/** Where the dialog opens: an existing order shows its summary step, a project from Studio skips to the players. */
export function initialStep(opts: { existing: boolean; designGiven: boolean }): OrderStep {
  if (opts.existing) return 3;
  return opts.designGiven ? 2 : 1;
}

/** Moving between steps. Forward only when the current step is clear; back is always allowed. */
export function moveStep(step: OrderStep, dir: "next" | "back", blocker: string): OrderStep {
  if (dir === "back") return Math.max(1, step - 1) as OrderStep;
  if (blocker) return step;
  return Math.min(3, step + 1) as OrderStep;
}

/** Jumping from the step bar: back always, forward only past steps that are clear. */
export function canJump(from: OrderStep, to: OrderStep, blockers: Record<OrderStep, string>): boolean {
  if (to <= from) return true;
  for (let s = from; s < to; s++) if (blockers[s as OrderStep]) return false;
  return true;
}

/** "18 jerseys · S 4 · M 9 · L 5": how many garments of each size, in the layout's size order. */
export function sizeTotals(order: ProductionOrder, profile: GarmentProfile | null): { total: number; bySize: { id: string; label: string; count: number }[]; text: string } {
  const count = new Map<string, number>();
  let total = 0;
  for (const row of order.items) {
    const q = Math.max(1, row.quantity || 1);
    total += q;
    count.set(row.sizeId, (count.get(row.sizeId) ?? 0) + q);
  }
  const sizes = [...(profile?.sizes ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const bySize = sizes.filter((s) => count.get(s.id)).map((s) => ({ id: s.id, label: s.label, count: count.get(s.id)! }));
  const noun = total === 1 ? "garment" : "garments";
  const text = [`${total} ${noun}`, ...bySize.map((s) => `${s.label} ${s.count}`)].join(" · ");
  return { total, bySize, text };
}
