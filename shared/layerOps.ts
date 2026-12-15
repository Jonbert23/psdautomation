import type { DesignLayer, LayerGroup, PartDesign } from "./design";

/*
 * Layer groups and clipping masks, the way Photoshop and Affinity do them, on the part's flat layer list:
 *
 * - A group is a name (and hidden / locked / collapsed state) in `part.groups`; its layers carry its `groupId` and
 *   always sit next to each other in the stack.
 * - A clipped layer (`clip: true`) only shows inside its base: the nearest layer below it that is not clipped, in
 *   the same group. Several clipped layers can share one base. A clipped layer with no base draws as usual.
 */

/** The groups of a part (none when it has never had one). */
export const groupsOf = (part: PartDesign): LayerGroup[] => part.groups ?? [];

export function groupOf(part: PartDesign, layer: DesignLayer): LayerGroup | undefined {
  return layer.groupId ? groupsOf(part).find((g) => g.id === layer.groupId) : undefined;
}

/** The ids of every layer in a group, bottom first. */
export function groupMembers(part: PartDesign, groupId: string): string[] {
  return part.layers.filter((l) => l.groupId === groupId).map((l) => l.id);
}

/** True when the layer is drawn: it isn't hidden itself and its group isn't hidden. */
export function layerVisibleInGroup(part: PartDesign, layer: DesignLayer): boolean {
  return !layer.hidden && !groupOf(part, layer)?.hidden;
}

/** True when the layer can't be moved or edited: locked itself or in a locked group. */
export function layerLockedInGroup(part: PartDesign, layer: DesignLayer): boolean {
  return !!layer.locked || !!groupOf(part, layer)?.locked;
}

/** For each layer index, the index of the base it is clipped to, or -1 (not clipped, or no base below it). */
export function clipBases(layers: readonly DesignLayer[]): number[] {
  const out: number[] = [];
  let base = -1;
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    if (l.clip && base >= 0 && layers[base].groupId === l.groupId) out.push(base);
    else {
      out.push(-1);
      // A clipped layer that found no base starts a new run, the way Photoshop draws it.
      base = i;
    }
  }
  return out;
}

/** True when the layer is clipped and actually has a base to clip to. */
export function isClipped(layers: readonly DesignLayer[], id: string): boolean {
  const i = layers.findIndex((l) => l.id === id);
  return i >= 0 && clipBases(layers)[i] >= 0;
}

/**
 * Keeps a part tidy after any change: each group's layers sit together (gathered where its topmost layer is),
 * groups with no layers left are dropped, and a layer pointing at a missing group leaves it.
 */
export function normalizeGroups(part: PartDesign): PartDesign {
  const known = new Set(groupsOf(part).map((g) => g.id));
  let layers = part.layers.map((l) => (l.groupId && !known.has(l.groupId) ? stripGroup(l) : l));
  for (const g of groupsOf(part)) {
    const idx = layers.map((l, i) => (l.groupId === g.id ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 2 || idx[idx.length - 1] - idx[0] === idx.length - 1) continue;
    const members = idx.map((i) => layers[i]);
    const top = idx[idx.length - 1];
    const before = layers.slice(0, top + 1).filter((l) => l.groupId !== g.id);
    const after = layers.slice(top + 1);
    layers = [...before, ...members, ...after];
  }
  const used = new Set(layers.map((l) => l.groupId).filter(Boolean));
  const groups = groupsOf(part).filter((g) => used.has(g.id));
  const next: PartDesign = { ...part, layers };
  if (groups.length) next.groups = groups;
  else delete next.groups;
  return next;
}

function stripGroup<T extends DesignLayer>(l: T): T {
  const { groupId: _drop, ...rest } = l;
  void _drop;
  return rest as T;
}

/** A name for a new group that the part doesn't use yet: "Group 1", "Group 2"… */
export function nextGroupName(part: PartDesign): string {
  const taken = new Set(groupsOf(part).map((g) => g.name));
  let n = 1;
  while (taken.has(`Group ${n}`)) n++;
  return `Group ${n}`;
}

/**
 * Puts the layers into a new group, gathered where the topmost of them is, keeping their order. Layers already in
 * other groups leave those groups. Returns the part unchanged when fewer than two layers are given.
 */
export function groupLayers(part: PartDesign, ids: readonly string[], groupId: string, name = nextGroupName(part)): PartDesign {
  const pick = new Set(ids);
  const members = part.layers.filter((l) => pick.has(l.id));
  if (members.length < 2) return part;
  const top = part.layers.reduce((t, l, i) => (pick.has(l.id) ? i : t), -1);
  const before = part.layers.slice(0, top + 1).filter((l) => !pick.has(l.id));
  const after = part.layers.slice(top + 1);
  const grouped = members.map((l) => ({ ...l, groupId }) as DesignLayer);
  return normalizeGroups({ ...part, layers: [...before, ...grouped, ...after], groups: [...groupsOf(part), { id: groupId, name }] });
}

/** Takes the layers of a group out of it and drops the group. Their place in the stack stays the same. */
export function ungroup(part: PartDesign, groupId: string): PartDesign {
  return normalizeGroups({
    ...part,
    layers: part.layers.map((l) => (l.groupId === groupId ? stripGroup(l) : l)),
    groups: groupsOf(part).filter((g) => g.id !== groupId),
  });
}

/** Changes a group's name or its hidden / locked / collapsed state. */
export function patchGroup(part: PartDesign, groupId: string, patch: Partial<Omit<LayerGroup, "id">>): PartDesign {
  return { ...part, groups: groupsOf(part).map((g) => (g.id === groupId ? { ...g, ...patch } : g)) };
}

/**
 * Clips the layers to the layer below them (or releases them). A layer can't be clipped when nothing in its own
 * group sits below it; those are left as they are. Returns the part and how many layers changed.
 */
export function setClip(part: PartDesign, ids: readonly string[], on: boolean): { part: PartDesign; changed: number } {
  const pick = new Set(ids);
  let changed = 0;
  const layers = part.layers.map((l, i) => {
    if (!pick.has(l.id) || !!l.clip === on) return l;
    if (on) {
      // Needs a layer below in the same group that isn't itself being clipped, to act as the base.
      let j = i - 1;
      while (j >= 0 && (pick.has(part.layers[j].id) || part.layers[j].clip) && part.layers[j].groupId === l.groupId) j--;
      if (j < 0 || part.layers[j].groupId !== l.groupId) return l;
    }
    changed++;
    if (on) return { ...l, clip: true } as DesignLayer;
    const { clip: _drop, ...rest } = l;
    void _drop;
    return rest as DesignLayer;
  });
  return { part: { ...part, layers }, changed };
}

/**
 * The selection a click on a layer should make. A grouped layer selects its whole group; once the group (or a
 * layer inside it) is selected, clicks inside it pick single layers (as in Canva and Figma).
 */
export function clickSelection(part: PartDesign, layerId: string, selected: readonly string[]): string[] {
  const layer = part.layers.find((l) => l.id === layerId);
  if (!layer?.groupId) return [layerId];
  const members = groupMembers(part, layer.groupId);
  const inside = selected.length > 0 && selected.every((id) => members.includes(id));
  if (inside) return [layerId];
  // The clicked layer first (it gets the handles), then the rest of the group, top first.
  return [layerId, ...members.filter((id) => id !== layerId).reverse()];
}
