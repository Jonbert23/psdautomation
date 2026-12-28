/// <reference types="vite/client" />

import type { AppUpdateStatus } from "@shared/appVersion";
import type { DashboardStats, ActivityEvent, Category, GarmentProfile, ProductionOrder, AutomationJob, AppSettings, PublicCatalogProfile } from "@shared/types";
import type { TemplateSkip } from "@shared/templateSpec";
import type { AuthStatus, UserProfile } from "@shared/licenseGrant";
import type { BillingSnapshot, Plan } from "@shared/plans";
import type { Design } from "@shared/design";
import type { DesignTemplate } from "@shared/designTemplates";
import type { TemplateEdits } from "@shared/templateAdmin";
import type { ImportedAdditions, ImportedLibrary, ImportedRemovals } from "@shared/importedLibrary";
import type { StudioPanel } from "@shared/studio";
import type { GeneratedQueued, ReviewBatch, ReviewBatchState, ReviewStatus } from "@shared/review";
import type { GenAccountResponse, GenBuyResponse, GenRequest, GenResponse, GenStyleResponse, GenHistoryEntry } from "@shared/generator";
import type { CloudAsset, CloudAssetKind, CloudItem, CloudItemType, LibrarySnapshot, PublishAssetInput, PublishTemplateInput } from "@shared/libraryCloud";

export interface DashboardPayload extends DashboardStats {
  activity: ActivityEvent[];
}

export interface LayoutPreviewPart {
  partId: string;
  name: string;
  filePath: string;
  dataUrl: string;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

export interface DesktopApi {
  dashboard: () => Promise<DashboardPayload>;
  categories: {
    list: () => Promise<Category[]>;
    create: (name: string) => Promise<Category>;
    rename: (id: string, name: string) => Promise<Category>;
    delete: (id: string) => Promise<void>;
  };
  profiles: {
    list: () => Promise<GarmentProfile[]>;
    get: (id: string) => Promise<GarmentProfile | null>;
    save: (profile: Partial<GarmentProfile>) => Promise<GarmentProfile>;
    delete: (id: string) => Promise<void>;
  };
  catalog: {
    list: () => Promise<PublicCatalogProfile[]>;
    download: (profile: PublicCatalogProfile) => Promise<GarmentProfile>;
  };
  support: {
    list: () => Promise<{
      tutorials: { id: string; title: string; description: string; fileName: string; videoUrl: string; downloaded: boolean; sortOrder: number | null }[];
      offline: boolean;
    }>;
    download: (tutorial: { id: string; title: string; description: string; fileName: string; videoUrl: string }) => Promise<{
      id: string;
      title: string;
      description: string;
      fileName: string;
      videoUrl: string;
      downloaded: boolean;
    }>;
  };
  designs: {
    list: () => Promise<Design[]>;
    get: (id: string) => Promise<Design | null>;
    save: (design: Design) => Promise<Design>;
    delete: (id: string) => Promise<void>;
  };
  /** Design templates: this computer's admin edits (read by everyone; changed only by the template admin). */
  templates: {
    edits: () => Promise<TemplateEdits>;
    canManage: () => Promise<boolean>;
    save: (template: DesignTemplate) => Promise<TemplateEdits>;
    delete: (id: string, name: string) => Promise<TemplateEdits>;
    restore: (ids?: string[]) => Promise<TemplateEdits>;
    reset: (id: string) => Promise<TemplateEdits>;
  };
  /** Elements, patterns and templates the template admin imported from EPS/SVG files on this computer. */
  imports: {
    library: () => Promise<ImportedLibrary>;
    add: (additions: ImportedAdditions) => Promise<ImportedLibrary>;
    remove: (removals: ImportedRemovals) => Promise<ImportedLibrary>;
  };
  /** Library assets the template admin deleted on this computer (still used by templates, left out of the panels). */
  assets: {
    deleted: () => Promise<string[]>;
    /** Delete (true) or bring back (false); returns every deleted id. Template admin only. */
    setDeleted: (ids: string[], deleted: boolean) => Promise<string[]>;
  };
  /** Asset review batches from scripts/library/review.py (template admin only). */
  review: {
    /** Every batch without its artwork (items carry colours and, for the first three, a preview). */
    list: () => Promise<{ batches: ReviewBatchState[]; skipped: { folder: string; reason: string }[] }>;
    /** Every batch in full, artwork included (slow; batch imports use it to skip known assets). */
    listFull: () => Promise<ReviewBatchState[]>;
    /** One batch in full, with its previews. */
    batch: (batchId: string) => Promise<ReviewBatchState>;
    /** One batch's saved previews, by item. */
    previews: (batchId: string) => Promise<Record<string, string>>;
    /** Keep a card's small picture (a WebP/PNG data URL). */
    setPreview: (batchId: string, itemId: string, dataUrl: string) => Promise<boolean>;
    /** Vector designs the generator kept, waiting to become a review batch (with their SVG). */
    takeGenerated: () => Promise<(GeneratedQueued & { svg: string })[]>;
    /** Designs other accounts generated, from the website into the review queue; how many arrived. */
    pullShared: () => Promise<number>;
    clearGenerated: (ids: string[]) => Promise<void>;
    /** Set the verdict on items (status null clears it). */
    decide: (batchId: string, changes: { itemId: string; status: ReviewStatus | null; note?: string; label?: string; group?: string }[]) => Promise<ReviewBatchState>;
    markAdded: (batchId: string, ids: Record<string, string>) => Promise<ReviewBatchState>;
    /** Add a new batch (from a batch import); its id must be new. */
    create: (batch: ReviewBatch) => Promise<ReviewBatchState>;
  };
  library: {
    /** The catalogue as last synced, what is downloaded, and the artwork of downloaded elements and patterns. */
    catalog: () => Promise<LibrarySnapshot>;
    /** Catch up with the online library (throws when offline). */
    sync: () => Promise<LibrarySnapshot>;
    /** Artwork / template bodies, downloading what is not on this computer yet. */
    ensure: (refs: { type: CloudItemType; id: string }[]) => Promise<{ payloads: Record<string, unknown>; failed: { key: string; reason: string }[] }>;
    publishAsset: (input: PublishAssetInput) => Promise<CloudAsset>;
    publishTemplate: (input: PublishTemplateInput) => Promise<CloudItem>;
    hide: (type: CloudItemType, id: string, hidden: boolean) => Promise<CloudItem>;
    /** Items the terminal queued for publishing (scripts/library/publish.py). */
    outbox: () => Promise<{ type: CloudItemType; id: string; kind?: CloudAssetKind; file: string }[]>;
    clearOutbox: (done: { type: CloudItemType; id: string }[]) => Promise<void>;
  };
  studio: {
    /** The layout's presets at one size, measured (pixel size, visible area, DPI) with image data. */
    panels: (profile: GarmentProfile, sizeId: string, referenceSizeId: string) => Promise<StudioPanel[]>;
    /** A design image as a data URL. */
    image: (filePath: string) => Promise<string>;
  };
  orders: {
    list: () => Promise<ProductionOrder[]>;
    get: (id: string) => Promise<ProductionOrder | null>;
    save: (order: ProductionOrder) => Promise<ProductionOrder>;
    delete: (id: string) => Promise<void>;
  };
  jobs: {
    list: () => Promise<AutomationJob[]>;
    get: (id: string) => Promise<AutomationJob | null>;
    runOrder: (orderId: string) => Promise<AutomationJob>;
    /** Built-in runs stop after the current garment. */
    cancel: (jobId: string) => Promise<void>;
  };
  auth: {
    status: () => Promise<AuthStatus>;
    login: (email: string, password: string) => Promise<AuthStatus>;
    startWebLogin: () => Promise<AuthStatus>;
    logout: () => Promise<AuthStatus>;
    refresh: () => Promise<AuthStatus>;
    profile: () => Promise<UserProfile>;
    updateProfile: (patch: { displayName?: string }) => Promise<UserProfile>;
    onChanged: (callback: (status: AuthStatus) => void) => () => void;
  };
  billing: {
    plans: () => Promise<Plan[]>;
    status: () => Promise<BillingSnapshot>;
    subscribe: (planId: string) => Promise<AuthStatus>;
    changePlan: (planId: string) => Promise<BillingSnapshot>;
    cancel: () => Promise<BillingSnapshot>;
  };
  /** The design generator (OpenAI through the website; credits are bought with PayMongo). */
  generator: {
    /** Credits, today's use and limit, costs per mode and the packs on sale. */
    account: () => Promise<GenAccountResponse>;
    /** Makes designs, downloads them to this computer and returns them (SVG text or a picture data URL). */
    generate: (req: GenRequest) => Promise<GenResponse>;
    /** Opens the PayMongo payment page for a credit pack in the browser. */
    buy: (req: { packId: string }) => Promise<GenBuyResponse>;
    /** Learns a shop style from up to 10 template previews (PNG data URLs). */
    style: (req: { images: string[]; name: string }) => Promise<GenStyleResponse>;
    /** Every generation kept with a design, newest first, with its SVG or picture. */
    history: (designId: string) => Promise<GenHistoryEntry[]>;
    /** Keeps new generations with a design (a traced design's SVG is saved here); returns what was kept. */
    remember: (designId: string, entries: GenHistoryEntry[]) => Promise<GenHistoryEntry[]>;
    /** Takes one off a design's list (the file stays on the computer). */
    forget: (designId: string, id: string) => Promise<boolean>;
  };
  activity: { list: () => Promise<ActivityEvent[]> };
  settings: {
    get: () => Promise<AppSettings>;
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  };
  dialogs: {
    openFile: (options?: { title?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<string | null>;
    openFolder: (title?: string) => Promise<string | null>;
  };
  workspace: {
    backup: () => Promise<string | null>;
    restore: () => Promise<unknown>;
  };
  photoshop: {
    detect: () => Promise<{ found: boolean; path: string }>;
  };
  system: {
    /** Opens a file or folder with the OS default app. Resolves to "" on success, else an error message. */
    openPath: (target: string) => Promise<string>;
    showItem: (target: string) => Promise<void>;
    /** Absolute paths of the .png files directly inside a folder (not recursive). */
    listPngs: (folder: string) => Promise<string[]>;
  };
  layout: {
    preview: (profile: GarmentProfile, sizeId: string) => Promise<LayoutPreviewPart[]>;
    open: (profile: GarmentProfile, sizeId: string) => Promise<{ ok: true; documentName: string }>;
    capture: (profile: GarmentProfile) => Promise<GarmentProfile>;
  };
  template: {
    generate: (profile: GarmentProfile) => Promise<{ outputPath: string; skipped: TemplateSkip[] } | null>;
  };
  updates: {
    onStatus: (callback: (status: AppUpdateStatus) => void) => () => void;
    restart: () => Promise<void>;
  };
}

declare global {
  interface Window {
    api: DesktopApi;
  }
}

export {};
