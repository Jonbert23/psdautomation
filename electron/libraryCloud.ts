import fs from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  assetColors,
  assetMeta,
  emptyCatalog,
  isCloudItem,
  isPayload,
  itemKey,
  mergeCatalog,
  type CloudAsset,
  type CloudAssetKind,
  type CloudCatalog,
  type CloudItem,
  type CloudItemType,
  type PublishAssetInput,
  type PublishTemplateInput,
} from "../shared/libraryCloud";
import type { BackgroundDef, PatternDef, ShapeDef } from "../shared/elements";

/**
 * The online library on this computer (see shared/libraryCloud.ts): the synced catalogue, a cache of downloaded
 * artwork and template bodies, publishing for the template admin, and the outbox the terminal queues items into.
 *
 *   <userData>/library/catalog.json        catalogue as last synced
 *   <userData>/library/files/<type>/<id>@<version>.json   downloaded artwork / template bodies
 *   <userData>/library/thumbs/<id>@<version>.img          preview images seen so far (offline browsing)
 *   <userData>/library/outbox/*.json        "publish these" lists written by scripts/library/publish.py
 */

export interface CloudDeps {
  /** A Base44 function call as the signed-in user. */
  call(name: string, data: Record<string, unknown>, timeoutMs?: number): Promise<Record<string, unknown>>;
  /** Not used any more: artwork and previews are stored in the library's own records (uploads cost integration credits). */
  upload?(access: "public" | "private", name: string, bytes: Uint8Array, contentType: string): Promise<string>;
  fetch: (url: string) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;
}

export interface OutboxEntry {
  type: CloudItemType;
  id: string;
  kind?: CloudAssetKind;
  /** Which outbox file it came from. */
  file: string;
}

const BATCH = 50;
const SAFE_ID = /^[a-z0-9][a-z0-9_.-]{1,159}$/i;

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeAtomic(file: string, data: string | Uint8Array): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function messageOf(data: Record<string, unknown>, fallback: string): string {
  return typeof data.message === "string" && data.message ? data.message : fallback;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Base44 answers "Rate limit exceeded" when calls come too fast: wait and try again (about 30 s in all). */
export async function withRetry<T>(run: () => Promise<T>, waits: readonly number[] = [1500, 3000, 6000, 12000]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (e) {
      const busy = /rate limit|too many requests|\b429\b/i.test(String((e as Error)?.message ?? e));
      if (!busy || attempt >= waits.length) throw e;
      await sleep(waits[attempt]);
    }
  }
}

/** A message the user can act on, for the plan's monthly limits. */
function planMessage(e: unknown): Error {
  const m = String((e as Error)?.message ?? e);
  if (/limit of integrations|upgrade your plan/i.test(m)) return new Error("Base44's monthly limit for this plan is used up. It resets next month, or upgrade the plan in the Base44 dashboard.");
  if (/rate limit/i.test(m)) return new Error("Base44 is busy (too many requests). Wait a minute and publish the rest again.");
  return e instanceof Error ? e : new Error(m);
}

function dataUrlBytes(url: string): { bytes: Uint8Array; type: string; ext: string } {
  const m = /^data:(image\/(png|webp|jpeg));base64,(.+)$/.exec(url || "");
  if (!m) throw new Error("The preview image is missing. Try publishing again.");
  return { bytes: Buffer.from(m[3], "base64"), type: m[1], ext: m[2] === "jpeg" ? "jpg" : m[2] };
}

export class LibraryCloud {
  readonly dir: string;
  private catalogFile: string;
  private cat: CloudCatalog;
  private syncing: Promise<CloudCatalog> | null = null;

  constructor(
    userDataDir: string,
    private readonly deps: CloudDeps,
  ) {
    this.dir = path.join(userDataDir, "library");
    this.catalogFile = path.join(this.dir, "catalog.json");
    const saved = readJson<CloudCatalog>(this.catalogFile, emptyCatalog());
    this.cat = { ...emptyCatalog(), ...saved, items: Array.isArray(saved.items) ? saved.items.filter(isCloudItem) : [] };
  }

  catalog(): CloudCatalog {
    return this.cat;
  }

  private save(): void {
    writeAtomic(this.catalogFile, JSON.stringify(this.cat));
  }

  private find(type: CloudItemType, id: string): CloudItem | undefined {
    return this.cat.items.find((i) => i.type === type && i.id === id);
  }

  /** Catch up with every change since the last sync. Offline, the last catalogue stays as it is. */
  sync(): Promise<CloudCatalog> {
    if (this.syncing) return this.syncing;
    this.syncing = (async () => {
      let since = this.cat.since;
      for (let page = 0; page < 200; page++) {
        const data = await withRetry(() => this.deps.call("listLibrary", { since, limit: 100 }, 30000));
        if (data.ok === false) throw new Error(messageOf(data, "Couldn't load the online library."));
        const items = (Array.isArray(data.items) ? data.items : []).filter(isCloudItem);
        const next = typeof data.next === "string" ? data.next : since;
        this.cat = mergeCatalog(this.cat, items, next, data.admin === true);
        if (!data.more || next === since) break;
        since = next;
      }
      this.save();
      return this.cat;
    })().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  /* ---------- the download cache ---------- */

  private fileFor(type: CloudItemType, id: string, version: number): string {
    if (!SAFE_ID.test(id)) throw new Error("Unexpected library id.");
    return path.join(this.dir, "files", type, `${id}@${version}.json`);
  }

  private readCached(item: CloudItem): unknown | null {
    const kind = item.type === "asset" ? item.kind : "template";
    const p = readJson<unknown>(this.fileFor(item.type, item.id, item.version), null);
    return p !== null && isPayload(kind, p) ? p : null;
  }

  private keep(item: CloudItem, payload: unknown): void {
    const file = this.fileFor(item.type, item.id, item.version);
    writeAtomic(file, JSON.stringify(payload));
    // Older versions of the same item go.
    const dir = path.dirname(file);
    for (const f of fs.readdirSync(dir)) if (f.startsWith(`${item.id}@`) && f !== path.basename(file)) fs.rmSync(path.join(dir, f), { force: true });
  }

  /** Which items are on this computer, at the version the catalogue lists. */
  cached(): { type: CloudItemType; id: string }[] {
    return this.cat.items.filter((i) => fs.existsSync(this.fileFor(i.type, i.id, i.version))).map((i) => ({ type: i.type, id: i.id }));
  }

  /**
   * The artwork / template body of each item, downloading what is not on this computer yet (50 per request). Items
   * that can't be had (offline, no licence, unknown) are listed in `failed` with the reason.
   */
  async ensure(refs: readonly { type: CloudItemType; id: string }[]): Promise<{ payloads: Record<string, unknown>; failed: { key: string; reason: string }[] }> {
    const payloads: Record<string, unknown> = {};
    const failed: { key: string; reason: string }[] = [];
    const need: CloudItem[] = [];
    for (const r of refs) {
      const item = this.find(r.type, r.id);
      if (!item) {
        failed.push({ key: itemKey(r), reason: "This item isn't in the online library." });
        continue;
      }
      const have = this.readCached(item);
      if (have) payloads[itemKey(item)] = have;
      else if (!need.includes(item)) need.push(item);
    }
    // Ask in batches; the server sends as much artwork as fits in one answer and lists the rest in `later`.
    const queue = [...need];
    while (queue.length) {
      const batch = queue.splice(0, BATCH);
      let data: Record<string, unknown>;
      try {
        data = await withRetry(() => this.deps.call("getLibraryFiles", { items: batch.map((b) => ({ type: b.type, id: b.id })) }, 60000));
      } catch {
        for (const b of batch) failed.push({ key: itemKey(b), reason: "You're offline, and this item isn't downloaded yet." });
        continue;
      }
      if (data.ok === false) {
        for (const b of batch) failed.push({ key: itemKey(b), reason: messageOf(data, "Couldn't download it.") });
        continue;
      }
      const files = Array.isArray(data.files) ? (data.files as { type: CloudItemType; id: string; url?: string; data?: string }[]) : [];
      const denied = new Set(Array.isArray(data.denied) ? (data.denied as string[]) : []);
      const later = new Set(Array.isArray(data.later) && files.length ? (data.later as string[]) : []);
      await Promise.all(
        batch.map(async (item) => {
          const key = itemKey(item);
          if (later.has(item.id)) {
            queue.push(item);
            return;
          }
          const f = files.find((x) => x.type === item.type && x.id === item.id);
          if (!f?.data && !f?.url) {
            failed.push({ key, reason: denied.has(item.id) ? "Your plan doesn't include this item." : "This item's file is missing online." });
            return;
          }
          try {
            let raw: Buffer;
            if (f.data) raw = Buffer.from(f.data, "base64");
            else {
              const res = await this.deps.fetch(f.url!);
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              raw = Buffer.from(await res.arrayBuffer());
            }
            const text = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString("utf8");
            const payload = JSON.parse(text);
            if (!isPayload(item.type === "asset" ? item.kind : "template", payload)) throw new Error("bad file");
            this.keep(item, payload);
            payloads[key] = payload;
          } catch {
            failed.push({ key, reason: "The download didn't finish. Check your connection and try again." });
          }
        }),
      );
    }
    return { payloads, failed };
  }

  /** Every asset already on this computer, with its artwork (to fill the panels at start, offline too). */
  cachedPayloads(kinds: readonly CloudAssetKind[] = ["element", "pattern"]): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const i of this.cat.items) {
      if (i.type !== "asset" || !kinds.includes(i.kind)) continue;
      const p = this.readCached(i);
      if (p) out[itemKey(i)] = p;
    }
    return out;
  }

  /* ---------- preview images ---------- */

  /** A preview image, from this computer or downloaded once and kept (served to the app as app-library://thumb/<id>). */
  async thumb(type: CloudItemType, id: string): Promise<{ bytes: Uint8Array; type: string } | null> {
    const item = this.find(type, id);
    if (!item?.thumbUrl || !SAFE_ID.test(id)) return null;
    const file = path.join(this.dir, "thumbs", `${type}-${id}@${item.version}.img`);
    const sniff = (b: Uint8Array) => (b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : "image/webp");
    if (fs.existsSync(file)) {
      const b = fs.readFileSync(file);
      return { bytes: b, type: sniff(b) };
    }
    if (item.thumbUrl.startsWith("data:")) {
      try {
        const { bytes } = dataUrlBytes(item.thumbUrl);
        writeAtomic(file, bytes);
        return { bytes, type: sniff(bytes) };
      } catch {
        return null;
      }
    }
    try {
      const res = await this.deps.fetch(item.thumbUrl);
      if (!res.ok) return null;
      const b = new Uint8Array(await res.arrayBuffer());
      writeAtomic(file, b);
      return { bytes: b, type: sniff(b) };
    } catch {
      return null;
    }
  }

  /* ---------- publishing (template admin) ---------- */

  /** A publishing call: retried when Base44 is busy; plan limits come back as a plain message. */
  private async publishCall(name: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    try {
      return await withRetry(() => this.deps.call(name, data, 90000));
    } catch (e) {
      throw planMessage(e);
    }
  }

  async publishAsset(input: PublishAssetInput): Promise<CloudAsset> {
    if (!SAFE_ID.test(input.id)) throw new Error("This item's id can't be published.");
    if (!isPayload(input.kind, input.payload)) throw new Error("This item has no artwork to publish.");
    dataUrlBytes(input.thumb); // a real preview image
    const file = gzipSync(JSON.stringify(input.payload)).toString("base64");
    const def = { ...(input.payload as object), id: input.id, label: input.label, group: input.group, category: input.group, tags: input.tags ?? "" } as unknown as ShapeDef & BackgroundDef & PatternDef;
    const data = await this.publishCall(
      "publishLibraryAsset",
      {
        assetId: input.id,
        kind: input.kind,
        label: input.label,
        group: input.group,
        tags: input.tags ?? "",
        colors: assetColors(def),
        meta: assetMeta(input.kind, def),
        creature: !!input.creature,
        sourceDesign: input.sourceDesign ?? "",
        ref: input.ref ?? "",
        planTier: input.planTier ?? "",
        file,
        thumbData: input.thumb,
        sizeBytes: JSON.stringify(input.payload).length,
      },
    );
    if (data.ok === false || !isCloudItem(data.item)) throw new Error(messageOf(data, "Couldn't publish it."));
    const item = data.item as CloudAsset;
    this.cat = mergeCatalog(this.cat, [item], this.cat.since, true);
    this.keep(item, input.payload);
    this.save();
    return item;
  }

  async publishTemplate(input: PublishTemplateInput): Promise<CloudItem> {
    const t = input.template;
    if (!SAFE_ID.test(t.id)) throw new Error("This template's id can't be published.");
    if (!isPayload("template", t)) throw new Error("This template is incomplete.");
    dataUrlBytes(input.thumb);
    const file = gzipSync(JSON.stringify(t)).toString("base64");
    const data = await this.publishCall(
      "publishLibraryTemplate",
      {
        templateId: t.id,
        name: t.name,
        group: t.group,
        colors: t.colors,
        assetIds: input.assetIds,
        ref: input.ref ?? "",
        planTier: input.planTier ?? "",
        file,
        thumbData: input.thumb,
        sizeBytes: JSON.stringify(t).length,
      },
    );
    if (data.ok === false || !isCloudItem(data.item)) throw new Error(messageOf(data, "Couldn't publish the template."));
    const item = data.item as CloudItem;
    this.cat = mergeCatalog(this.cat, [item], this.cat.since, true);
    this.keep(item, t);
    this.save();
    return item;
  }

  async setHidden(type: CloudItemType, id: string, hidden: boolean): Promise<CloudItem> {
    const data = await this.deps.call("hideLibraryItem", { type, id, hidden });
    if (data.ok === false || !isCloudItem(data.item)) throw new Error(messageOf(data, "Couldn't change it."));
    this.cat = mergeCatalog(this.cat, [data.item as CloudItem], this.cat.since, true);
    this.save();
    return data.item as CloudItem;
  }

  /* ---------- the outbox (items queued from the terminal) ---------- */

  outbox(): OutboxEntry[] {
    const dir = path.join(this.dir, "outbox");
    if (!fs.existsSync(dir)) return [];
    const out: OutboxEntry[] = [];
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const rows = readJson<unknown>(path.join(dir, file), []);
      for (const r of Array.isArray(rows) ? rows : []) {
        const e = r as Partial<OutboxEntry>;
        if ((e.type === "asset" || e.type === "template") && typeof e.id === "string" && SAFE_ID.test(e.id)) {
          out.push({ type: e.type, id: e.id, ...(e.kind ? { kind: e.kind } : {}), file });
        }
      }
    }
    return out;
  }

  /** Drop published entries from the outbox; a file goes when nothing is left in it. */
  clearOutbox(done: readonly { type: CloudItemType; id: string }[]): void {
    const dir = path.join(this.dir, "outbox");
    if (!fs.existsSync(dir)) return;
    const gone = new Set(done.map(itemKey));
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const rows = readJson<unknown[]>(path.join(dir, file), []);
      // Entries that could never be published (bad ids) go too, or the file would stay forever.
      const left = (Array.isArray(rows) ? rows : []).filter((r) => {
        const e = r as Partial<OutboxEntry>;
        return (e.type === "asset" || e.type === "template") && typeof e.id === "string" && SAFE_ID.test(e.id) && !gone.has(itemKey(e as OutboxEntry));
      });
      if (!left.length) fs.rmSync(path.join(dir, file), { force: true });
      else writeAtomic(path.join(dir, file), JSON.stringify(left, null, 1));
    }
  }
}
