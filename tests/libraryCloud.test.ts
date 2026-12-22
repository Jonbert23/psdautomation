// The desktop side of the online library (electron/libraryCloud.ts) against the real server handlers
// (web/base44/shared/library.ts) with an in-memory Base44: publish, sync, download once, licences, outbox.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LibraryCloud, withRetry, type CloudDeps } from "../electron/libraryCloud";
import { elementPayload, backgroundPayload, patternPayload, promotedId, templateRefs } from "../shared/libraryCloud";
import { installCloud, SHAPES, BACKGROUNDS, fillCloud, installImported, isDeletedAsset, listed } from "../shared/elements";
import type { CloudAsset } from "../shared/libraryCloud";

type Handlers = typeof import("../../web/base44/shared/library");
const SERVER = path.resolve(__dirname, "../../web/base44/shared/library.ts");
let server: Handlers;

let clock = Date.parse("2026-12-15T10:00:00.000Z");
const tick = () => new Date((clock += 1000)).toISOString();

function table() {
  const rows: Record<string, unknown>[] = [];
  let n = 0;
  const match = (r: Record<string, unknown>, q: Record<string, unknown>) =>
    Object.entries(q).every(([k, v]) => {
      if (v && typeof v === "object" && "$in" in (v as object)) return ((v as { $in: unknown[] }).$in).includes(r[k]);
      if (v && typeof v === "object" && "$gt" in (v as object)) return String(r[k]) > String((v as { $gt: unknown }).$gt);
      return r[k] === v;
    });
  return {
    rows,
    filter: async (q: Record<string, unknown>, o: { sort?: string; limit?: number } = {}) =>
      rows.filter((r) => match(r, q)).sort((a, b) => (o.sort ? String(a[o.sort.replace("-", "")]).localeCompare(String(b[o.sort.replace("-", "")])) : 0)).slice(0, o.limit ?? 50).map((r) => ({ ...r })),
    create: async (d: Record<string, unknown>) => {
      const now = tick();
      const r = { id: `r${++n}`, created_date: now, updated_date: now, ...d };
      rows.push(r);
      return { ...r };
    },
    delete: async (id: string) => {
      const i = rows.findIndex((x) => x.id === id);
      if (i >= 0) rows.splice(i, 1);
    },
    update: async (id: string, p: Record<string, unknown>) => {
      const r = rows.find((x) => x.id === id)!;
      Object.assign(r, p, { updated_date: tick() });
      return { ...r };
    },
  };
}

/** One shared fake Base44 and file store; each "computer" calls it as its own user. */
function world() {
  const entities = { LibraryAsset: table(), LibraryTemplate: table(), LibraryFile: table(), DriveSettings: table(), License: table() };
  const files = new Map<string, Uint8Array>();
  let fetches = 0;
  // Integrations cost the plan's monthly credits: the library must never use them.
  let integrations = 0;
  const base44 = {
    asServiceRole: { entities, integrations: { Core: { CreateFileSignedUrl: async ({ file_uri }: { file_uri: string }) => (integrations++, { signed_url: `https://signed/${file_uri}` }) } } },
  };
  const deps = (user: Record<string, unknown>, online = () => true): CloudDeps => ({
    call: async (name, data) => {
      if (!online()) throw new Error("offline");
      if (name === "getLibraryFiles") fetches++;
      const h = {
        listLibrary: server.listLibrary,
        getLibraryFiles: server.getLibraryFiles,
        publishLibraryAsset: server.publishAsset,
        publishLibraryTemplate: server.publishTemplate,
        hideLibraryItem: server.hideLibraryItem,
      }[name]!;
      return (await h(base44, user, data)).body;
    },
    upload: async (access, name, bytes) => {
      integrations++;
      const key = `${access}/${name}`;
      files.set(key, bytes);
      return access === "public" ? `https://public/${key}` : key;
    },
    fetch: async (url) => {
      if (!online()) throw new Error("offline");
      fetches++;
      const key = url.replace(/^https:\/\/(signed|public)\//, "");
      const b = files.get(key);
      return { ok: !!b, status: b ? 200 : 404, arrayBuffer: async () => (b ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : new ArrayBuffer(0)) as ArrayBuffer };
    },
  });
  return { entities, files, deps, fetches: () => fetches, integrations: () => integrations };
}

const ADMIN = { id: "a", email: "jonbertandam@gmail.com", role: "user" };
const MEMBER = { id: "m", email: "member@example.com", role: "user" };
const PNG = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString("base64");

const art = (color: string) => ({ vw: 100, vh: 50, groups: [{ d: "M0 0L100 0L100 50Z", color, original: color, share: 1 }] });
const shape = { id: "es-up-e-test-1", label: "Gold blades", group: "Blades & claws", path: "", square: false, box: { x: 0.1, y: 0.2, w: 0.5, h: 0.3 }, art: art("#ffd60a") };
const bg = { id: "es-up-b-test-2", label: "Grunge field", group: "Brush & grunge", art: art("#222222") };
const pat = { id: "es-up-p-test-3", label: "Dots", category: "Halftone & dots", tags: "dots", kind: "halftone" as const, scale: 0.05, angle: 45 };

let tmp: string[] = [];
const dir = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "libcloud-"));
  tmp.push(d);
  return d;
};

beforeEach(async () => {
  server = (await import(/* @vite-ignore */ SERVER)) as Handlers;
});
afterEach(() => {
  for (const d of tmp) fs.rmSync(d, { recursive: true, force: true });
  tmp = [];
});

async function seeded() {
  const w = world();
  const year = (d: number) => new Date(Date.now() + d * 86400000).toISOString();
  await w.entities.License.create({ user_id: MEMBER.id, planName: "Standard", status: "active", startsAt: year(-1), expiresAt: year(30) });
  const admin = new LibraryCloud(dir(), w.deps(ADMIN));
  await admin.publishAsset({ kind: "element", id: shape.id, label: shape.label, group: shape.group, payload: elementPayload(shape), thumb: PNG });
  await admin.publishAsset({ kind: "background", id: bg.id, label: bg.label, group: bg.group, payload: backgroundPayload(bg), thumb: PNG });
  await admin.publishAsset({ kind: "pattern", id: pat.id, label: pat.label, group: pat.category, tags: pat.tags, payload: patternPayload(pat), thumb: PNG });
  return { w, admin };
}

describe("online library", () => {
  it("publishes an asset: gzipped artwork in the database, preview on the record, no integration credits", async () => {
    const { w, admin } = await seeded();
    expect(w.entities.LibraryAsset.rows.map((r) => r.assetId)).toEqual([shape.id, bg.id, pat.id]);
    const part = w.entities.LibraryFile.rows.find((r) => r.itemId === shape.id)!;
    expect(Buffer.from(String(part.data), "base64")[0]).toBe(0x1f); // gzip
    expect((w.entities.LibraryAsset.rows[0] as Record<string, unknown>).thumbData).toBe(PNG);
    expect(w.integrations()).toBe(0);
    const rec = w.entities.LibraryAsset.rows[0] as Record<string, unknown>;
    expect(rec.colors).toEqual(["#ffd60a"]);
    expect(rec.meta).toMatchObject({ square: false, box: shape.box, aspect: 2 });
    // The admin's own computer has it already: nothing to download.
    expect(admin.cached().length).toBe(3);
  });

  it("a subscriber syncs the catalogue, then downloads only what is used, once", async () => {
    const { w } = await seeded();
    const member = new LibraryCloud(dir(), w.deps(MEMBER));
    const cat = await member.sync();
    expect(cat.items.map((i) => i.id).sort()).toEqual([bg.id, pat.id, shape.id].sort());
    expect(cat.admin).toBe(false);
    expect(member.cached()).toEqual([]);
    const first = await member.ensure([{ type: "asset", id: shape.id }]);
    expect(first.failed).toEqual([]);
    expect(first.payloads[`asset:${shape.id}`]).toMatchObject({ art: shape.art, box: shape.box });
    const fetched = w.fetches();
    await member.ensure([{ type: "asset", id: shape.id }]);
    expect(w.fetches()).toBe(fetched); // second use comes from the cache
    expect(member.cached()).toEqual([{ type: "asset", id: shape.id }]);
  });

  it("keeps working offline with what is downloaded, and says why the rest can't load", async () => {
    const { w } = await seeded();
    let online = true;
    const d = dir();
    const member = new LibraryCloud(d, w.deps(MEMBER, () => online));
    await member.sync();
    await member.ensure([{ type: "asset", id: shape.id }]);
    online = false;
    const again = new LibraryCloud(d, w.deps(MEMBER, () => online)); // app restarted offline
    await expect(again.sync()).rejects.toThrow();
    expect(again.catalog().items.length).toBe(3);
    const r = await again.ensure([{ type: "asset", id: shape.id }, { type: "asset", id: bg.id }]);
    expect(Object.keys(r.payloads)).toEqual([`asset:${shape.id}`]);
    expect(r.failed[0].reason).toMatch(/offline/);
  });

  it("no licence, no new downloads", async () => {
    const { w } = await seeded();
    const stranger = new LibraryCloud(dir(), w.deps({ id: "s", email: "s@example.com", role: "user" }));
    await stranger.sync();
    const r = await stranger.ensure([{ type: "asset", id: bg.id }]);
    expect(r.payloads).toEqual({});
    expect(r.failed[0].reason).toMatch(/subscription/);
  });

  it("a republished asset is downloaded again at its new version", async () => {
    const { w, admin } = await seeded();
    const member = new LibraryCloud(dir(), w.deps(MEMBER));
    await member.sync();
    await member.ensure([{ type: "asset", id: shape.id }]);
    await admin.publishAsset({ kind: "element", id: shape.id, label: "Gold blades v2", group: shape.group, payload: elementPayload({ ...shape, art: art("#ff0000") }), thumb: PNG });
    await member.sync();
    expect(member.catalog().items.find((i) => i.id === shape.id)).toMatchObject({ version: 2, label: "Gold blades v2" });
    const r = await member.ensure([{ type: "asset", id: shape.id }]);
    expect((r.payloads[`asset:${shape.id}`] as { art: { groups: { color: string }[] } }).art.groups[0].color).toBe("#ff0000");
    const files = fs.readdirSync(path.join(member.dir, "files", "asset"));
    expect(files).toEqual([`${shape.id}@2.json`]); // the old version is gone
  });

  it("templates: refused until their assets are online, then downloaded with them", async () => {
    const { w, admin } = await seeded();
    const tpl = { id: "es-gold-test", name: "Gold Test", group: "Blades & claws", colors: ["#111111", "#ffd60a", "#333333", "#ffffff"] as [string, string, string, string], layers: [{ shape: shape.id }, { shape: "es-up-e-missing" }, { pattern: pat.id }] };
    await expect(admin.publishTemplate({ template: tpl, thumb: PNG, assetIds: templateRefs(tpl) })).rejects.toThrow(/es-up-e-missing/);
    const ok = { ...tpl, layers: [{ shape: shape.id }, { shape: bg.id }, { pattern: pat.id }] };
    await admin.publishTemplate({ template: ok, thumb: PNG, assetIds: templateRefs(ok), ref: "O031" });
    const member = new LibraryCloud(dir(), w.deps(MEMBER));
    await member.sync();
    const t = member.catalog().items.find((i) => i.type === "template")!;
    expect(t).toMatchObject({ name: "Gold Test", assetIds: [shape.id, bg.id, pat.id], ref: "O031" });
    const r = await member.ensure([{ type: "template", id: t.id }, ...(t.type === "template" ? t.assetIds.map((id) => ({ type: "asset" as const, id })) : [])]);
    expect(r.failed).toEqual([]);
    expect(Object.keys(r.payloads).length).toBe(4);
  });

  it("reads and clears the outbox the terminal writes", async () => {
    const { w } = await seeded();
    const d = dir();
    const admin = new LibraryCloud(d, w.deps(ADMIN));
    fs.mkdirSync(path.join(admin.dir, "outbox"), { recursive: true });
    fs.writeFileSync(path.join(admin.dir, "outbox", "2026-12-15.json"), JSON.stringify([{ type: "template", id: "es-cobalt" }, { type: "asset", id: "es-up-e-x", kind: "element" }, { type: "asset", id: "../evil" }]));
    expect(admin.outbox().map((e) => e.id)).toEqual(["es-cobalt", "es-up-e-x"]);
    admin.clearOutbox([{ type: "template", id: "es-cobalt" }]);
    expect(admin.outbox().map((e) => e.id)).toEqual(["es-up-e-x"]);
    admin.clearOutbox([{ type: "asset", id: "es-up-e-x" }]);
    expect(fs.existsSync(path.join(admin.dir, "outbox", "2026-12-15.json"))).toBe(false);
  });

  it("refuses a gzip bomb-free bad file and keeps nothing", async () => {
    const { w } = await seeded();
    const part = w.entities.LibraryFile.rows.find((r) => r.itemId === bg.id)!;
    part.data = gzipSync('{"not":"art"}').toString("base64");
    const member = new LibraryCloud(dir(), w.deps(MEMBER));
    await member.sync();
    const r = await member.ensure([{ type: "asset", id: bg.id }]);
    expect(r.payloads).toEqual({});
    expect(member.cached()).toEqual([]);
  });
});

describe("busy server", () => {
  it("waits and retries when Base44 says rate limit, but not for other errors", async () => {
    let n = 0;
    const ok = await withRetry(async () => {
      if (++n < 3) throw new Error("Base44Error: Rate limit exceeded");
      return "done";
    }, [1, 1, 1]);
    expect([ok, n]).toEqual(["done", 3]);
    let m = 0;
    await expect(withRetry(async () => (m++, Promise.reject(new Error("You have reached the limit of integrations"))), [1, 1])).rejects.toThrow(/integrations/);
    expect(m).toBe(1);
  });
});

describe("panels", () => {
  const asset = (over: Partial<CloudAsset>): CloudAsset => ({
    type: "asset", id: "es-up-e-cloud-1", kind: "element", label: "Cloud blade", group: "Blades & claws", tags: "", colors: [], meta: { square: false, box: { x: 0, y: 0, w: 1, h: 1 } },
    creature: false, sourceDesign: "", ref: "", version: 1, status: "live", thumbUrl: "app-library://thumb/asset/es-up-e-cloud-1", sizeBytes: 10, planTier: "", updatedAt: "", ...over,
  });

  it("lists online assets with a preview until used, then with their artwork", () => {
    installCloud([asset({}), asset({ id: "es-up-b-cloud-2", kind: "background", label: "Cloud field" })], new Map());
    const el = SHAPES.find((s) => s.id === "es-up-e-cloud-1")!;
    expect(el.cloud).toMatchObject({ ready: false, version: 1 });
    expect(BACKGROUNDS.find((b) => b.id === "es-up-b-cloud-2")!.cloud!.ready).toBe(false);
    fillCloud(asset({}), elementPayload({ ...shape, id: "x" }));
    expect(SHAPES.find((s) => s.id === "es-up-e-cloud-1")).toMatchObject({ art: shape.art, cloud: { ready: true } });
    installCloud([], new Map());
    expect(SHAPES.some((s) => s.cloud)).toBe(false);
  });

  it("an id that is built in keeps the built-in copy; hidden ones stay usable by templates but leave the panels", () => {
    const builtIn = SHAPES.find((s) => !s.cloud && !s.imported)!;
    installCloud([asset({ id: builtIn.id }), asset({ id: "es-up-e-gone", status: "hidden" })], new Map());
    expect(SHAPES.filter((s) => s.id === builtIn.id).length).toBe(1);
    expect(SHAPES.find((s) => s.id === builtIn.id)!.cloud).toBeUndefined();
    // Still listed (a template can download it), but deleted for the panels.
    expect(SHAPES.some((s) => s.id === "es-up-e-gone")).toBe(true);
    expect(isDeletedAsset("es-up-e-gone")).toBe(true);
    expect(listed(SHAPES).some((s) => s.id === "es-up-e-gone")).toBe(false);
    // Hiding a built-in id online deletes it from the panels everywhere too.
    installCloud([asset({ id: builtIn.id, status: "hidden" })], new Map());
    expect(isDeletedAsset(builtIn.id)).toBe(true);
    installCloud([], new Map());
    expect(isDeletedAsset(builtIn.id)).toBe(false);
  });

  it("an imported item that is published online is listed once", () => {
    const imported = { ...shape, id: "shp_abc123_xyz", imported: true };
    const online = asset({ id: promotedId("element", imported.id) });
    expect(online.id).toBe("es-up-e-abc123-xyz");
    installImported([imported], []);
    expect(SHAPES.some((s) => s.id === imported.id)).toBe(true);
    installCloud([online], new Map());
    expect(SHAPES.some((s) => s.id === imported.id)).toBe(false);
    expect(SHAPES.some((s) => s.id === online.id)).toBe(true);
    installCloud([], new Map());
    installImported([], []);
  });
});
