/**
 * DEV ONLY. A fake desktop bridge so the renderer can be opened in a normal browser
 * (http://localhost:5173) for UI review. Loaded by main.tsx only when import.meta.env.DEV
 * is true AND window.api is missing, so it never runs inside Electron or in a build.
 * URL switches: ?auth=login | ?auth=blocked | ?auth=paused | ?auth=checking, ?empty=1 (no data), ?admin=0 (can't manage templates),
 * ?gen=nocredits|limit|disabled|error|ratelimit|signedout|slow (design generator, see mockGenerator.ts).
 */
import type { DesktopApi } from "../vite-env";
import type { AppSettings, AutomationJob, Category, GarmentProfile, ProductionOrder } from "@shared/types";
import { emptyProfile } from "@shared/defaults";
import { PLANS } from "@shared/plans";
import { emptyDesign, type Design } from "@shared/design";
import { emptyTemplateEdits, type TemplateEdits } from "@shared/templateAdmin";
import { applyImported, checkAdditions, emptyImportedLibrary, normalizeImported, type ImportedLibrary } from "@shared/importedLibrary";
import { mockOutputs, mockPanels, mockRunDesign } from "./mockStudio";
import { mockGenerator } from "./mockGenerator";
import { mockReels } from "./mockReels";
import reviewSample from "./reviewSample.json";
import { checkBatch, cleanDecisions, lightItem, sortBatches, type ReviewBatch, type ReviewBatchState, type ReviewDecisions } from "@shared/review";
import { assetColors, assetMeta, emptyCatalog, itemKey, mergeCatalog, type CloudAsset, type CloudCatalog, type CloudItem, type CloudItemType, type LibrarySnapshot } from "@shared/libraryCloud";

const params = new URLSearchParams(window.location.search);
const empty = params.has("empty");
const authMode = params.get("auth");
/** `?admin=0` shows the Studio as an account that can't manage templates. */
const templateAdmin = params.get("admin") !== "0";
const EDITS_KEY = "shuzee-mock-template-edits";
const IMPORTS_KEY = "shuzee-mock-imported-library";
const REVIEW_KEY = "shuzee-mock-review";
const DELETED_KEY = "shuzee-mock-deleted-assets";
const readDeleted = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
/** The sample batch (from the Magnific trial; ?review=none hides it), plus batches made by batch imports. */
const reviewBatch = checkBatch(reviewSample);
const BATCHES_KEY = "shuzee-mock-review-batches";
/** Card previews made by the Review page (kept for this session). */
const mockPreviews = new Map<string, string>();
const madeBatches: ReviewBatch[] = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(BATCHES_KEY) ?? "[]");
    return Array.isArray(v) ? v.map(checkBatch) : [];
  } catch {
    return [];
  }
})();
const keepMade = () => {
  try {
    localStorage.setItem(BATCHES_KEY, JSON.stringify(madeBatches));
  } catch {
    /* too big for localStorage: kept in memory for this session */
  }
};
function allDecisions(): Record<string, ReviewDecisions> {
  try {
    const v = JSON.parse(localStorage.getItem(REVIEW_KEY) ?? "{}");
    // Older mock data held the sample batch's decisions directly.
    return v && typeof v === "object" && !Object.values(v).some((d) => d && typeof d === "object" && "status" in (d as object)) ? v : { [reviewBatch.id]: v };
  } catch {
    return {};
  }
}
function findBatch(id: string): ReviewBatch {
  const b = id === reviewBatch.id ? reviewBatch : madeBatches.find((x) => x.id === id);
  if (!b) throw new Error("Unknown batch.");
  return b;
}
function reviewState(id: string): ReviewBatchState {
  const batch = findBatch(id);
  return { batch, decisions: cleanDecisions(batch, allDecisions()[id]) };
}
function keepReview(id: string, d: ReviewDecisions): ReviewBatchState {
  localStorage.setItem(REVIEW_KEY, JSON.stringify({ ...allDecisions(), [id]: d }));
  return reviewState(id);
}
/** Imported artwork can be megabytes, more than localStorage holds: kept in memory, saved when it fits. */
let importedLib: ImportedLibrary = (() => {
  try {
    return normalizeImported(JSON.parse(localStorage.getItem(IMPORTS_KEY) || "null"));
  } catch {
    return emptyImportedLibrary();
  }
})();
const keepImported = (lib: ImportedLibrary) => {
  importedLib = lib;
  try {
    localStorage.setItem(IMPORTS_KEY, JSON.stringify(lib));
  } catch {
    localStorage.removeItem(IMPORTS_KEY);
  }
  return wait(lib, 60);
};
const readEdits = (): TemplateEdits => {
  try {
    return { ...emptyTemplateEdits(), ...(JSON.parse(localStorage.getItem(EDITS_KEY) || "null") ?? {}) };
  } catch {
    return emptyTemplateEdits();
  }
};
const writeEdits = (e: TemplateEdits) => {
  localStorage.setItem(EDITS_KEY, JSON.stringify(e));
  return wait(e, 60);
};
const needAdmin = () => {
  if (!templateAdmin) throw new Error("Only the template admin account can change design templates.");
};
const now = Date.now();
const ago = (min: number) => new Date(now - min * 60000).toISOString();
const wait = <T,>(v: T, ms = 120) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), ms));

const categories: Category[] = [
  { id: "tshirt", name: "T-shirt", createdAt: ago(9000) },
  { id: "jersey", name: "Basketball jersey", createdAt: ago(8000) },
  { id: "polo", name: "Polo", createdAt: ago(7000) },
];

function readyProfile(): GarmentProfile {
  const base = emptyProfile({ categoryId: "jersey" });
  const parts = [
    ["front", "Front"],
    ["back", "Back"],
    ["sleeve_l", "Left sleeve"],
    ["sleeve_r", "Right sleeve"],
  ].map(([layer, name], i) => ({
    id: `p${i}`,
    name,
    enabled: true,
    required: i < 2,
    sortOrder: i,
    photoshopLayer: layer,
    layerKind: "group" as const,
    offsetX: 0,
    offsetY: 0,
    scaleMode: "stretch" as const,
    clippingMask: true,
    visibleInOutput: true,
  }));
  const sizes = ["S", "M", "L", "XL"].map((label, i) => ({ id: `s${i}`, label, description: "", enabled: true, sortOrder: i, partDimensions: {} }));
  const presetAssignments = sizes.flatMap((s) =>
    parts.map((p) => ({ sizeId: s.id, partId: p.id, filePath: `C:\\Presets\\Jersey\\${p.photoshopLayer}_${s.label}.png` })),
  );
  return {
    ...base,
    id: "lay_ready",
    name: "Round-neck basketball jersey",
    categoryId: "jersey",
    categoryIds: ["jersey"],
    parts,
    sizes,
    presetAssignments,
    attributes: [
      { id: "a1", key: "name", displayName: "Player name", type: "text", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 0, options: [], mapping: { layerName: "surname", layerKind: "text", partId: "p1" } },
      { id: "a2", key: "number", displayName: "Number", type: "number", description: "", required: true, defaultValue: "", placeholder: "", group: "", sortOrder: 1, options: [], mapping: { layerName: "number", layerKind: "text", partId: "p1" } },
      { id: "a3", key: "kit", displayName: "Kit", type: "select", description: "", required: false, defaultValue: "", placeholder: "", group: "", sortOrder: 2, options: [{ value: "home", label: "Home" }, { value: "away", label: "Away" }] },
    ],
    createdAt: ago(5000),
    updatedAt: ago(90),
  } as GarmentProfile;
}

const profiles: GarmentProfile[] = empty
  ? []
  : [
      readyProfile(),
      { ...readyProfile(), id: "lay_ready_2", name: "Sleeveless volleyball jersey", createdAt: ago(4000), updatedAt: ago(1500) } as GarmentProfile,
      { ...emptyProfile({ categoryId: "tshirt" }), id: "lay_draft", name: "Oversized tee", parts: readyProfile().parts.slice(0, 2), createdAt: ago(3000), updatedAt: ago(2000) } as GarmentProfile,
    ];

const orders: ProductionOrder[] = empty
  ? []
  : [
      {
        id: "ord_1",
        name: "Tigers FC home kit",
        profileId: "lay_ready",
        customerName: "Tigers FC",
        notes: "",
        status: "completed",
        designTemplatePath: "C:\\Designs\\tigers-home.psd",
        outputFolder: "C:\\Production\\Tigers",
        exportFormats: { savePsd: true, savePng: true, saveJpg: false, jpgQuality: 10 },
        namingTemplate: "{order}_{size}",
        items: [
          { id: "r1", sizeId: "s1", quantity: 1, attributeValues: { a1: "CRUZ", a2: 7, a3: "home" } },
          { id: "r2", sizeId: "s2", quantity: 2, attributeValues: { a1: "REYES", a2: 10, a3: "home" } },
          { id: "r3", sizeId: "s3", quantity: 1, attributeValues: { a1: "", a2: 23, a3: "home" } },
        ],
        createdAt: ago(400),
        updatedAt: ago(35),
      },
      {
        id: "ord_2",
        name: "Barangay league 2027",
        profileId: "lay_ready",
        customerName: "",
        notes: "",
        status: "draft",
        designTemplatePath: "",
        outputFolder: "",
        exportFormats: { savePsd: true, savePng: false, saveJpg: false, jpgQuality: 10 },
        namingTemplate: "{order}_{garment}_{size}_{item}",
        items: [{ id: "r9", sizeId: "s0", quantity: 1, attributeValues: { a1: "", a2: "", a3: "" } }],
        createdAt: ago(60),
        updatedAt: ago(12),
      },
    ];

const designs: Design[] = empty
  ? []
  : [
      (() => {
        const d = emptyDesign(readyProfile(), "Tigers home kit");
        d.id = "dsn_tigers";
        d.updatedAt = ago(50);
        d.parts.p0.background = "#1d3a8a";
        d.parts.p1.background = "#1d3a8a";
        for (const layer of d.parts.p1.layers) if (layer.kind === "text") Object.assign(layer, { color: "#ffffff", strokeWidth: 0.04, strokeColor: "#c2410c" });
        return d;
      })(),
    ];
const cancelled = new Set<string>();

const jobs: AutomationJob[] = empty
  ? []
  : [
      {
        id: "job_2",
        orderId: "ord_1",
        profileId: "lay_ready",
        status: "failed",
        progress: 100,
        startedAt: ago(40),
        completedAt: ago(38),
        logPath: "C:\\Jobs\\job_2\\engine.log",
        createdAt: ago(40),
        items: [
          { id: "j1", orderItemId: "r1", status: "completed", progress: 100, outputPaths: ["C:\\Production\\Tigers\\Tigers_FC_home_kit_M.psd"] },
          { id: "j2", orderItemId: "r2", status: "failed", progress: 100, outputPaths: [], error: { code: "engine", message: "Layer 'sleeve_l' not found in the design file." } },
        ],
      },
      {
        id: "job_1",
        orderId: "ord_1",
        profileId: "lay_ready",
        status: "completed",
        progress: 100,
        startedAt: ago(300),
        completedAt: ago(297),
        createdAt: ago(300),
        items: [{ id: "j0", orderItemId: "r1", status: "completed", progress: 100, outputPaths: ["C:\\Production\\Tigers\\Tigers_FC_home_kit_M.psd"] }],
      },
    ];

let settings: AppSettings = {
  photoshopPath: "",
  lastOutputFolder: "C:\\Production",
  notifyOnJobFinished: true,
  notifyOnLicenseExpiry: false,
  licenseExpiryNotifiedFor: null,
};

const status = {
  signedIn: authMode !== "login",
  usable: !authMode,
  email: "operator@example.com",
  planName: "Trial",
  expiresAt: new Date(now + 5 * 86400000).toISOString(),
  message: authMode === "blocked" ? "Your 30-day trial ended on 3 December." : authMode === "paused" ? "This account is paused. Contact SHUZEE support to turn it back on. Reason: Payment under review." : "",
  code: authMode === "paused" ? "suspended" : "",
} as never;

function partSvg(label: string, w: number, h: number) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><path d='M${w * 0.2} 0 L${w * 0.8} 0 L${w} ${h * 0.25} L${w * 0.85} ${h * 0.35} L${w * 0.85} ${h} L${w * 0.15} ${h} L${w * 0.15} ${h * 0.35} L0 ${h * 0.25} Z' fill='%23e9e4dc' stroke='%23a29b95' stroke-width='4'/><text x='50%' y='60%' font-size='${h / 8}' text-anchor='middle' fill='%236b645f' font-family='sans-serif'>${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${svg}`;
}

/**
 * A pretend online library, in memory: what the admin publishes here is "online" for this tab. `?cloud=offline`
 * makes sync and downloads fail as if there were no connection.
 */
const cloudOffline = params.get("cloud") === "offline";
let cloudCat: CloudCatalog = { ...emptyCatalog(), admin: templateAdmin };
const cloudFiles = new Map<string, unknown>();
const cloudCached = new Set<string>();
let cloudClock = Date.now();
const cloudSnapshot = (): LibrarySnapshot => ({
  catalog: cloudCat,
  cached: cloudCat.items.filter((i) => cloudCached.has(itemKey(i))).map((i) => ({ type: i.type, id: i.id })),
  payloads: Object.fromEntries([...cloudCached].filter((k) => cloudCat.items.some((i) => itemKey(i) === k && i.type === "asset" && i.kind !== "background")).map((k) => [k, cloudFiles.get(k)])),
});
const cloudPut = (item: CloudItem, payload: unknown) => {
  const prev = cloudCat.items.find((i) => itemKey(i) === itemKey(item));
  const next = { ...item, version: (prev?.version ?? 0) + 1, updatedAt: new Date((cloudClock += 1000)).toISOString() } as CloudItem;
  cloudCat = mergeCatalog(cloudCat, [next], next.updatedAt, templateAdmin);
  cloudFiles.set(itemKey(next), payload);
  cloudCached.add(itemKey(next));
  return next;
};
const offlineError = () => new Error("You're offline. Showing the library as last synced.");

/**
 * Dev only: put copies of a few built-in items "online" under new ids, not downloaded yet, so the download-on-first-use
 * path can be tried in the browser (`await __mockCloud.seed()` in the console, then reopen a panel).
 */
(window as unknown as { __mockCloud?: unknown }).__mockCloud = {
  async seed() {
    const { SHAPES, PATTERNS, BACKGROUNDS } = await import("@shared/elements");
    const { elementPayload, patternPayload, backgroundPayload } = await import("@shared/libraryCloud");
    const { assetThumb } = await import("../studio/publishThumbs");
    const pick = [
      ["element", SHAPES.find((d) => d.id.startsWith("es-up-e-")) ?? SHAPES[0]],
      ["pattern", PATTERNS.find((d) => d.id.startsWith("es-up-p-")) ?? PATTERNS[0]],
      ["background", BACKGROUNDS.find((d) => d.id.startsWith("es-up-b-")) ?? BACKGROUNDS[0]],
    ] as const;
    for (const [kind, def] of pick) {
      const id = `es-up-${kind[0]}-cloudtest-${kind}`;
      const payload = kind === "element" ? elementPayload(def as never) : kind === "pattern" ? patternPayload(def as never) : backgroundPayload(def as never);
      const meta = { ...(payload as object), id, label: `Online ${def.label}`, group: "Online test", category: "Online test", tags: "" } as never;
      const item = cloudPut({ type: "asset", id, kind, label: `Online ${def.label}`, group: "Online test", tags: "", colors: assetColors(meta), meta: assetMeta(kind, meta), creature: false, sourceDesign: "", ref: "", version: 0, status: "live", thumbUrl: assetThumb(kind, def), sizeBytes: 1, planTier: "", updatedAt: "" } as CloudAsset, payload);
      cloudCached.delete(itemKey(item));
    }
    // And a template, as subscribers get it: a preview image until it is opened.
    const { ESPORTS_TEMPLATES } = await import("@shared/esportsTemplates");
    const { templateThumb } = await import("../studio/publishThumbs");
    const src = ESPORTS_TEMPLATES[ESPORTS_TEMPLATES.length - 1];
    const body = { ...src, id: "cloudtest-template", name: `Online ${src.name}`, group: "Online test" };
    const t = cloudPut({ type: "template", id: body.id, name: body.name, group: body.group, colors: body.colors, assetIds: [], ref: "", version: 0, status: "live", thumbUrl: await templateThumb(body), sizeBytes: 1, planTier: "", updatedAt: "" } as CloudItem, body);
    cloudCached.delete(itemKey(t));
    return cloudCat.items.length;
  },
};

export const mockApi: DesktopApi = {
  library: {
    catalog: () => wait(cloudSnapshot(), 40),
    sync: async () => {
      if (cloudOffline) throw offlineError();
      return wait(cloudSnapshot(), 200);
    },
    ensure: async (refs) => {
      const payloads: Record<string, unknown> = {};
      const failed: { key: string; reason: string }[] = [];
      for (const r of refs) {
        const key = itemKey(r);
        if (cloudCached.has(key)) payloads[key] = cloudFiles.get(key);
        else if (cloudOffline) failed.push({ key, reason: "You're offline, and this item isn't downloaded yet." });
        else if (cloudFiles.has(key)) {
          cloudCached.add(key);
          payloads[key] = cloudFiles.get(key);
        } else failed.push({ key, reason: "This item isn't in the online library." });
      }
      return wait({ payloads, failed }, cloudOffline ? 40 : 350);
    },
    publishAsset: async (input) => {
      needAdmin();
      const def = { ...(input.payload as object), id: input.id, label: input.label, group: input.group, category: input.group, tags: input.tags ?? "" } as never;
      const item: CloudAsset = {
        type: "asset", id: input.id, kind: input.kind, label: input.label, group: input.group, tags: input.tags ?? "", colors: assetColors(def), meta: assetMeta(input.kind, def),
        creature: !!input.creature, sourceDesign: input.sourceDesign ?? "", ref: input.ref ?? "", version: 0, status: "live", thumbUrl: input.thumb, sizeBytes: JSON.stringify(input.payload).length, planTier: "", updatedAt: "",
      };
      return wait(cloudPut(item, input.payload) as CloudAsset, 250);
    },
    publishTemplate: async (input) => {
      needAdmin();
      const t = input.template;
      const missing = input.assetIds.filter((id) => !cloudCat.items.some((i) => i.type === "asset" && i.id === id));
      if (missing.length) throw new Error(`Publish these assets first: ${missing.slice(0, 10).join(", ")}.`);
      const item: CloudItem = { type: "template", id: t.id, name: t.name, group: t.group, colors: t.colors, assetIds: input.assetIds, ref: input.ref ?? "", version: 0, status: "live", thumbUrl: input.thumb, sizeBytes: JSON.stringify(t).length, planTier: "", updatedAt: "" };
      return wait(cloudPut(item, t), 250);
    },
    hide: async (type: CloudItemType, id, hidden) => {
      needAdmin();
      const prev = cloudCat.items.find((i) => i.type === type && i.id === id);
      if (!prev) throw new Error("That library item doesn't exist.");
      const next = { ...prev, status: hidden ? "hidden" : "live", updatedAt: new Date((cloudClock += 1000)).toISOString() } as CloudItem;
      cloudCat = mergeCatalog(cloudCat, [next], next.updatedAt, templateAdmin);
      return wait(next, 120);
    },
    outbox: () => wait([], 40),
    clearOutbox: async () => undefined,
  },
  dashboard: () =>
    wait({
      profileCount: profiles.length,
      sizeCount: 4,
      attributeCount: 3,
      pendingOrders: orders.filter((o) => o.status === "draft").length,
      completedJobs: jobs.filter((j) => j.status === "completed").length,
      failedJobs: jobs.filter((j) => j.status === "failed").length,
      photoshopReady: false,
      photoshopPath: "",
      activity: [],
    }),
  categories: {
    list: () => wait(categories),
    create: async (name) => {
      const c = { id: `cat_${Date.now()}`, name, createdAt: new Date().toISOString() };
      categories.push(c);
      return c;
    },
    rename: async (id, name) => {
      const c = categories.find((x) => x.id === id)!;
      c.name = name;
      return c;
    },
    delete: async (id) => {
      categories.splice(categories.findIndex((c) => c.id === id), 1);
    },
  },
  profiles: {
    list: () => wait(profiles),
    get: (id) => wait(profiles.find((p) => p.id === id) ?? null),
    save: async (p) => {
      const full = { ...emptyProfile({ categoryId: "tshirt" }), ...p, updatedAt: new Date().toISOString() } as GarmentProfile;
      const i = profiles.findIndex((x) => x.id === full.id);
      if (i >= 0) profiles[i] = full;
      else profiles.unshift(full);
      return wait(full);
    },
    delete: async (id) => {
      profiles.splice(profiles.findIndex((p) => p.id === id), 1);
    },
  },
  catalog: {
    list: () =>
      wait(
        [
          { id: "c1", name: "V-neck volleyball jersey", description: "", categoryName: "Volleyball", categoryNames: ["Volleyball"], ownerEmail: "", updatedAt: ago(100), parts: [1, 2, 3], sizes: [1, 2, 3, 4, 5], attributes: [1, 2] },
          { id: "c2", name: "Classic polo", description: "", categoryName: "Polo", categoryNames: ["Polo"], ownerEmail: "", updatedAt: ago(100), parts: [1, 2, 3, 4], sizes: [1, 2, 3], attributes: [] },
        ] as never,
        600,
      ),
    download: async (p) => {
      const saved = { ...emptyProfile({ categoryId: "polo" }), id: `lay_${Date.now()}`, name: p.name, catalogImport: true } as GarmentProfile;
      profiles.unshift(saved);
      return wait(saved, 700);
    },
  },
  support: {
    list: () =>
      wait({
        offline: false,
        tutorials: [
          { id: "t1", title: "Your first layout", description: "Parts, sizes and presets in five minutes.", fileName: "", videoUrl: "", downloaded: false, sortOrder: 1 },
          { id: "t2", title: "Running an order", description: "From a spreadsheet of names to finished PSDs.", fileName: "", videoUrl: "https://example.com/v.mp4", downloaded: true, sortOrder: 2 },
        ],
      }),
    download: async (t) => ({ ...t, downloaded: true }),
  },
  designs: {
    list: () => wait(designs),
    get: (id) => wait(designs.find((d) => d.id === id) ?? null),
    save: async (d) => {
      const full = { ...d, updatedAt: new Date().toISOString() };
      const i = designs.findIndex((x) => x.id === d.id);
      if (i >= 0) designs[i] = full;
      else designs.unshift(full);
      return wait(full, 60);
    },
    delete: async (id) => {
      const used = orders.find((o) => o.designId === id);
      if (used) throw new Error(`This design is used by the order "${used.name}". Pick another design on it first.`);
      designs.splice(designs.findIndex((d) => d.id === id), 1);
    },
  },
  assets: {
    deleted: () => wait(readDeleted(), 30),
    setDeleted: async (ids, deleted) => {
      needAdmin();
      const set = new Set(readDeleted());
      for (const id of ids) {
        if (deleted) set.add(id);
        else set.delete(id);
      }
      localStorage.setItem(DELETED_KEY, JSON.stringify([...set]));
      return wait([...set], 40);
    },
  },
  reels: mockReels(needAdmin, empty),
  review: {
    list: () => {
      const ids = [...(new URLSearchParams(location.search).get("review") === "none" ? [] : [reviewBatch.id]), ...madeBatches.map((b) => b.id)];
      // As the app does: no artwork in lists, previews for the first three items.
      const light = (s: ReviewBatchState): ReviewBatchState => ({ ...s, batch: { ...s.batch, items: s.batch.items.map((it, i) => lightItem(it, i < 3 ? mockPreviews.get(`${s.batch.id}/${it.id}`) : undefined)) } });
      return wait({ batches: sortBatches(ids.map(reviewState).map(light)), skipped: [] }, 60);
    },
    listFull: () => wait([...(new URLSearchParams(location.search).get("review") === "none" ? [] : [reviewBatch.id]), ...madeBatches.map((b) => b.id)].map(reviewState), 60),
    batch: (batchId) => {
      const s = reviewState(batchId);
      return wait({ ...s, batch: { ...s.batch, items: s.batch.items.map((it) => ({ ...it, ...(mockPreviews.has(`${batchId}/${it.id}`) ? { preview: mockPreviews.get(`${batchId}/${it.id}`) } : {}) })) } }, 80);
    },
    previews: (batchId) => wait(Object.fromEntries([...mockPreviews].filter(([k]) => k.startsWith(`${batchId}/`)).map(([k, v]) => [k.slice(batchId.length + 1), v])), 20),
    setPreview: (batchId, itemId, dataUrl) => {
      mockPreviews.set(`${batchId}/${itemId}`, dataUrl);
      return wait(true, 10);
    },
    takeGenerated: () => wait([], 20),
    pullShared: () => wait(0, 20),
    clearGenerated: () => wait(undefined, 10),
    decide: async (batchId, changes) => {
      needAdmin();
      const d = { ...reviewState(batchId).decisions };
      for (const c of changes) {
        if (c.status === null) {
          delete d[c.itemId];
          continue;
        }
        const next = { ...d[c.itemId], status: c.status, at: new Date().toISOString() };
        for (const k of ["note", "label", "group"] as const) {
          const v = c[k];
          if (v === undefined) continue;
          if (v.trim()) next[k] = v.trim();
          else delete next[k];
        }
        d[c.itemId] = next;
      }
      return wait(keepReview(batchId, d), 30);
    },
    markAdded: async (batchId, ids) => {
      needAdmin();
      const d = { ...reviewState(batchId).decisions };
      for (const [k, v] of Object.entries(ids)) if (d[k]) d[k] = { ...d[k], added: v };
      return wait(keepReview(batchId, d), 30);
    },
    create: async (raw) => {
      needAdmin();
      const batch = checkBatch(raw);
      if (batch.id === reviewBatch.id || madeBatches.some((b) => b.id === batch.id)) throw new Error(`There is already a batch ${batch.id}.`);
      madeBatches.push(batch);
      keepMade();
      return wait({ batch, decisions: {} }, 40);
    },
  },
  imports: {
    library: () => wait(importedLib, 40),
    add: async (additions) => {
      needAdmin();
      checkAdditions(additions);
      return keepImported(applyImported(importedLib, additions));
    },
    remove: async (removals) => {
      needAdmin();
      return keepImported(applyImported(importedLib, {}, removals));
    },
  },
  templates: {
    edits: () => wait(readEdits(), 40),
    canManage: () => wait(templateAdmin, 40),
    save: async (t) => {
      needAdmin();
      const e = readEdits();
      e.saved[t.id] = t;
      e.deleted = e.deleted.filter((id) => id !== t.id);
      return writeEdits(e);
    },
    delete: async (id) => {
      needAdmin();
      const e = readEdits();
      if (!e.deleted.includes(id)) e.deleted.push(id);
      return writeEdits(e);
    },
    restore: async (ids) => {
      needAdmin();
      const e = readEdits();
      e.deleted = ids ? e.deleted.filter((id) => !ids.includes(id)) : [];
      return writeEdits(e);
    },
    reset: async (id) => {
      needAdmin();
      const e = readEdits();
      delete e.saved[id];
      return writeEdits(e);
    },
  },
  studio: {
    panels: (profile, sizeId, referenceSizeId) => mockPanels(profile, sizeId, referenceSizeId),
    image: async (filePath) => filePath,
  },
  orders: {
    list: () => wait(orders),
    get: (id) => wait(orders.find((o) => o.id === id) ?? null),
    save: async (o) => {
      const full = { ...o, updatedAt: new Date().toISOString() };
      const i = orders.findIndex((x) => x.id === o.id);
      if (i >= 0) orders[i] = full;
      else orders.unshift(full);
      return wait(full);
    },
    delete: async (id) => {
      orders.splice(orders.findIndex((o) => o.id === id), 1);
    },
  },
  jobs: {
    list: () => wait(jobs),
    get: (id) => wait(jobs.find((j) => j.id === id) ?? null),
    cancel: async (jobId) => {
      cancelled.add(jobId);
    },
    runOrder: async (orderId) => {
      const order = orders.find((o) => o.id === orderId)!;
      if (order.designId) {
        const design = designs.find((d) => d.id === order.designId);
        if (!design) throw new Error("This order's Studio design was deleted. Pick another design on the order.");
        return mockRunDesign(order, design, profiles.find((p) => p.id === order.profileId)!, jobs, cancelled);
      }
      const job: AutomationJob = {
        id: `job_${Date.now()}`,
        orderId,
        profileId: order.profileId,
        status: "completed",
        progress: 100,
        startedAt: new Date().toISOString(),
        completedAt: new Date(Date.now() + 4000).toISOString(),
        createdAt: new Date().toISOString(),
        items: order.items.map((r, i) => ({ id: `ji${i}`, orderItemId: r.id, status: "completed", progress: 100, outputPaths: [`${order.outputFolder}\\file_${i}.psd`] })),
      };
      jobs.unshift(job);
      order.status = "completed";
      return wait(job, 4000);
    },
  },
  auth: {
    status: () => wait(status),
    login: () => wait(status),
    startWebLogin: () => wait(status, 1500),
    logout: () => wait(status),
    refresh: () => wait(status),
    profile: () => wait({ displayName: "Rolly Operator", email: "operator@example.com", role: "admin", planName: "Trial", expiresAt: new Date(now + 5 * 86400000).toISOString() } as never),
    updateProfile: async (p) => ({ displayName: p.displayName, email: "operator@example.com", role: "admin", planName: "Trial", expiresAt: null }) as never,
    onChanged: () => () => undefined,
  },
  billing: {
    plans: () => wait(PLANS),
    status: () => wait({ subscription: null } as never),
    subscribe: () => wait(status, 800),
    changePlan: () => wait({ subscription: null } as never),
    cancel: () => wait({ subscription: null } as never),
  },
  generator: mockGenerator,
  activity: { list: () => wait([]) },
  settings: {
    get: () => wait(settings),
    update: async (patch) => {
      settings = { ...settings, ...patch };
      return wait(settings);
    },
  },
  dialogs: {
    openFile: async (opts?: { filters?: { extensions: string[] }[] }) =>
      opts?.filters?.some((f) => f.extensions.includes("png")) ? mockLogoJpeg() : "C:\\Designs\\picked-file.psd",
    openFolder: async () => "C:\\Production\\Picked",
  },
  workspace: { backup: async () => "C:\\Backups\\garment-workspace.json", restore: async () => null },
  photoshop: { detect: () => wait({ found: Boolean(settings.photoshopPath), path: settings.photoshopPath }) },
  system: {
    openPath: async (target) => {
      const url = mockOutputs.get(target);
      if (url) window.open(url, "_blank");
      return "";
    },
    showItem: async () => undefined,
    listPngs: async () => ["C:\\P\\front_S.png", "C:\\P\\back_S.png"],
  },
  layout: {
    preview: (profile, sizeId) =>
      wait(
        profile.parts
          .filter((p) => p.enabled)
          .map((p, i) => ({
            partId: p.id,
            name: p.name,
            filePath: "",
            dataUrl: partSvg(p.name, i < 2 ? 400 : 220, i < 2 ? 520 : 260),
            width: i < 2 ? 400 : 220,
            height: i < 2 ? 520 : 260,
            offsetX: p.offsetX,
            offsetY: p.offsetY,
          })),
        sizeId ? 200 : 0,
      ),
    open: async () => ({ ok: true, documentName: "x" }),
    capture: async (p) => p,
  },
  template: { generate: async () => ({ outputPath: "C:\\Templates\\jersey-template-guide.psd", skipped: [] }) },
  updates: { onStatus: () => () => undefined, restart: async () => undefined },
};

/**
 * A team logo on white, for trying uploads and "Convert to vector" in the browser preview.
 * Sharp 2400 px PNG by default; set localStorage "shuzee.mock.logo" to "low" for a small, blurry JPG.
 */
function mockLogoJpeg(): string {
  const low = localStorage.getItem("shuzee.mock.logo") === "low";
  const c = document.createElement("canvas");
  c.width = low ? 900 : 2400;
  c.height = c.width;
  const x = c.getContext("2d")!;
  x.scale(c.width / 900, c.width / 900);
  x.fillStyle = "#ffffff";
  x.fillRect(0, 0, 900, 900);
  const shield = new Path2D("M450 60 L790 170 L790 430 C790 640 640 780 450 850 C260 780 110 640 110 430 L110 170 Z");
  x.fillStyle = "#1d3a8a";
  x.fill(shield);
  x.lineWidth = 34;
  x.strokeStyle = "#c2410c";
  x.stroke(shield);
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 70 : 165;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    x.lineTo(450 + r * Math.cos(a), 330 + r * Math.sin(a));
  }
  x.closePath();
  x.fillStyle = "#facc15";
  x.fill();
  x.font = "900 150px Anton, Impact, sans-serif";
  x.textAlign = "center";
  x.fillStyle = "#ffffff";
  x.fillText("TIGERS", 450, 650);
  // A ring around the badge traps white inside it (like the inside of an "O").
  x.beginPath();
  x.arc(450, 455, 425, 0, Math.PI * 2);
  x.lineWidth = 22;
  x.strokeStyle = "#c2410c";
  x.stroke();
  if (!low) return c.toDataURL("image/png");
  // Low quality on purpose, like a logo saved from a chat app: small and heavily compressed.
  const small = document.createElement("canvas");
  small.width = 300;
  small.height = 300;
  small.getContext("2d")!.drawImage(c, 0, 0, 300, 300);
  return small.toDataURL("image/jpeg", 0.3);
}
