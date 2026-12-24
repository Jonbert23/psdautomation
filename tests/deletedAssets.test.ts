import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: { getPath: () => os.tmpdir() } }));

import { findPatterns, isDeletedAsset, listed, PATTERNS, SHAPES, setDeletedAssets } from "../shared/elements";
import { DESIGN_TEMPLATES, recipeLayer } from "../shared/designTemplates";
import { templateRefs } from "../shared/libraryCloud";

afterEach(() => setDeletedAssets([]));

describe("deleted library assets", () => {
  it("leave the lists people pick from", () => {
    const shape = SHAPES[0];
    const pattern = PATTERNS.find((p) => p.kind === "tile") ?? PATTERNS[0];
    setDeletedAssets([shape.id, pattern.id]);
    expect(isDeletedAsset(shape.id)).toBe(true);
    expect(listed(SHAPES).some((s) => s.id === shape.id)).toBe(false);
    expect(findPatterns("").some((p) => p.id === pattern.id)).toBe(false);
    setDeletedAssets([]);
    expect(findPatterns("").some((p) => p.id === pattern.id)).toBe(true);
  });

  it("keep every template that uses them working", () => {
    const t = DESIGN_TEMPLATES.find((x) => templateRefs(x).some((id) => SHAPES.some((s) => s.id === id)))!;
    const before = [...t.layers, ...(t.back ?? [])].map((r) => recipeLayer(r, "#c2410c"));
    setDeletedAssets([...SHAPES, ...PATTERNS].map((x) => x.id));
    const after = [...t.layers, ...(t.back ?? [])].map((r) => recipeLayer(r, "#c2410c"));
    // Same artwork, layer for layer (ids are fresh each time, so compare without them).
    const strip = (l: object) => JSON.stringify({ ...l, id: "" });
    expect(after.map(strip)).toEqual(before.map(strip));
    expect(SHAPES.length).toBeGreaterThan(0); // nothing was removed from the library itself
  });
});

describe("WorkspaceStore deleted assets", () => {
  it("stores, restores and refuses bad ids", async () => {
    const { WorkspaceStore } = await import("../electron/store");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-"));
    const store = new WorkspaceStore(dir);
    expect(store.setAssetsDeleted(["es-ref-001", "es-up-e-abc", "../bad id"], true)).toEqual(["es-ref-001", "es-up-e-abc"]);
    store.flush(); // changes are written once they settle; write now before reopening the file
    expect(new WorkspaceStore(dir).getDeletedAssets()).toEqual(["es-ref-001", "es-up-e-abc"]);
    expect(store.setAssetsDeleted(["es-ref-001"], false)).toEqual(["es-up-e-abc"]);
  });
});

describe("WorkspaceStore saving", () => {
  it("writes a burst of changes once they settle, and flush writes at once", async () => {
    const { WorkspaceStore } = await import("../electron/store");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-"));
    const store = new WorkspaceStore(dir);
    store.setAssetsDeleted(["es-ref-001"], true);
    store.setAssetsDeleted(["es-ref-002"], true);
    expect(new WorkspaceStore(dir).getDeletedAssets()).toEqual([]);
    await new Promise((r) => setTimeout(r, 700));
    expect(new WorkspaceStore(dir).getDeletedAssets()).toEqual(["es-ref-001", "es-ref-002"]);
    store.setAssetsDeleted(["es-ref-003"], true);
    store.flush();
    expect(new WorkspaceStore(dir).getDeletedAssets()).toEqual(["es-ref-001", "es-ref-002", "es-ref-003"]);
  });
});
