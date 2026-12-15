import { describe, expect, it } from "vitest";
import { type DesignLayer, type PartDesign, shapeLayer } from "../shared/design";
import { clickSelection, clipBases, groupLayers, groupMembers, isClipped, layerLockedInGroup, layerVisibleInGroup, nextGroupName, normalizeGroups, patchGroup, setClip, ungroup } from "../shared/layerOps";

const L = (id: string, extra: Partial<DesignLayer> = {}): DesignLayer => ({ ...shapeLayer({ name: id, x: 0, y: 0, w: 1, h: 1, fill: "#000000" }), id, ...extra }) as DesignLayer;
const part = (...layers: DesignLayer[]): PartDesign => ({ background: null, layers });
const order = (p: PartDesign) => p.layers.map((l) => l.id).join(" ");

describe("layer groups", () => {
  it("groups layers where the topmost one is, keeping their order, and names groups in turn", () => {
    const p = part(L("a"), L("b"), L("c"), L("d"));
    const g = groupLayers(p, ["a", "c"], "g1");
    expect(order(g)).toBe("b a c d");
    expect(groupMembers(g, "g1")).toEqual(["a", "c"]);
    expect(g.groups).toEqual([{ id: "g1", name: "Group 1" }]);
    expect(nextGroupName(g)).toBe("Group 2");
  });

  it("needs two layers to make a group", () => {
    const p = part(L("a"), L("b"));
    expect(groupLayers(p, ["a"], "g1")).toBe(p);
  });

  it("ungrouping keeps the stack and drops the group", () => {
    const g = groupLayers(part(L("a"), L("b"), L("c")), ["a", "b"], "g1");
    const u = ungroup(g, "g1");
    expect(order(u)).toBe("a b c");
    expect(u.layers.every((l) => !l.groupId)).toBe(true);
    expect(u.groups).toBeUndefined();
  });

  it("keeps a group together, drops empty groups and orphaned ids", () => {
    // a and c are in g1 but something got between them (e.g. after a move)
    const p: PartDesign = { background: null, layers: [L("a", { groupId: "g1" }), L("b"), L("c", { groupId: "g1" }), L("x", { groupId: "gone" })], groups: [{ id: "g1", name: "Group 1" }, { id: "g2", name: "Empty" }] };
    const n = normalizeGroups(p);
    expect(order(n)).toBe("b a c x");
    expect(n.groups).toEqual([{ id: "g1", name: "Group 1" }]);
    expect(n.layers.find((l) => l.id === "x")!.groupId).toBeUndefined();
  });

  it("a hidden or locked group hides or locks its layers", () => {
    const g = patchGroup(groupLayers(part(L("a"), L("b"), L("c")), ["a", "b"], "g1"), "g1", { hidden: true, locked: true });
    expect(layerVisibleInGroup(g, g.layers[0])).toBe(false);
    expect(layerLockedInGroup(g, g.layers[1])).toBe(true);
    expect(layerVisibleInGroup(g, g.layers[2])).toBe(true);
  });

  it("a click selects the whole group; clicks inside a selected group pick single layers", () => {
    const g = groupLayers(part(L("a"), L("b"), L("c")), ["a", "b"], "g1");
    expect(clickSelection(g, "a", [])).toEqual(["a", "b"]);
    expect(clickSelection(g, "a", ["a", "b"])).toEqual(["a"]);
    expect(clickSelection(g, "b", ["a"])).toEqual(["b"]);
    expect(clickSelection(g, "a", ["c"])).toEqual(["a", "b"]);
    expect(clickSelection(g, "c", ["a", "b"])).toEqual(["c"]);
  });
});

describe("clipping masks", () => {
  it("a clipped layer clips to the nearest unclipped layer below; several can share one base", () => {
    const layers = [L("base"), L("c1", { clip: true }), L("c2", { clip: true }), L("free"), L("c3", { clip: true })];
    expect(clipBases(layers)).toEqual([-1, 0, 0, -1, 3]);
  });

  it("a clipped layer with nothing below draws normally, and clipping stops at a group's edge", () => {
    expect(clipBases([L("c", { clip: true }), L("d", { clip: true })])).toEqual([-1, 0]);
    expect(clipBases([L("base"), L("g", { clip: true, groupId: "g1" })])).toEqual([-1, -1]);
    expect(isClipped([L("base"), L("c", { clip: true })], "c")).toBe(true);
  });

  it("clips layers to the one below and releases them", () => {
    const p = part(L("base"), L("art"), L("more"));
    const on = setClip(p, ["art", "more"], true);
    expect(on.changed).toBe(2);
    expect(clipBases(on.part.layers)).toEqual([-1, 0, 0]);
    const off = setClip(on.part, ["more"], false);
    expect(off.part.layers.map((l) => !!l.clip)).toEqual([false, true, false]);
  });

  it("won't clip a layer that has no base below it in its own group", () => {
    expect(setClip(part(L("bottom"), L("x")), ["bottom"], true).changed).toBe(0);
    const g = groupLayers(part(L("outside"), L("a"), L("b")), ["a", "b"], "g1");
    // a is the bottom of its group: the layer below it is outside the group
    expect(setClip(g, ["a"], true).changed).toBe(0);
    expect(setClip(g, ["b"], true).changed).toBe(1);
  });
});
