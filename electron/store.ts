import fs from "node:fs";
import { usageStats, type UsageStats } from "../shared/usageStats";
import path from "node:path";
import type { AppDatabase, ActivityEvent, AutomationJob, GarmentProfile, ProductionOrder } from "../shared/types";
import { SCHEMA_VERSION } from "../shared/types";
import { defaultSettings, emptyDatabase, emptyProfile } from "../shared/defaults";
import { normalizeOrder } from "../shared/orders";
import { createId, nowIso } from "../shared/ids";
import { validateProfile, validateSchemaVersion } from "../shared/validation";
import type { Design } from "../shared/design";
import type { DesignTemplate } from "../shared/designTemplates";
import { emptyTemplateEdits, type TemplateEdits } from "../shared/templateAdmin";

const DB_NAME = "workspace.json";
/** How long changes settle before the workspace file is written. */
const PERSIST_DELAY_MS = 400;

export class WorkspaceStore {
  readonly filePath: string;
  private data: AppDatabase;

  constructor(userDataDir: string) {
    if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
    this.filePath = path.join(userDataDir, DB_NAME);
    this.data = this.load();
  }

  private load(): AppDatabase {
    if (!fs.existsSync(this.filePath)) {
      const fresh = emptyDatabase();
      this.write(fresh);
      return fresh;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8")) as AppDatabase;
      return this.migrate(parsed);
    } catch {
      const backup = `${this.filePath}.corrupt-${Date.now()}.bak`;
      fs.copyFileSync(this.filePath, backup);
      const fresh = emptyDatabase();
      this.write(fresh);
      return fresh;
    }
  }

  private migrate(data: AppDatabase): AppDatabase {
    const version = data?.schemaVersion ?? 0;
    if (version === SCHEMA_VERSION) {
      return {
        ...emptyDatabase(),
        ...data,
        schemaVersion: SCHEMA_VERSION,
      };
    }
    if (version > SCHEMA_VERSION) {
      throw new Error(`Workspace was saved with schema ${version}. This app supports ${SCHEMA_VERSION}.`);
    }
    const next: AppDatabase = {
      ...emptyDatabase(),
      ...data,
      schemaVersion: SCHEMA_VERSION,
    };
    this.write(next);
    return next;
  }

  private write(data: AppDatabase): void {
    this.generation++;
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, this.filePath);
  }

  /**
   * Changes are written once they settle: the file is the whole workspace (tens of MB), and turning it into
   * text blocks the app for a moment, so a burst of edits (Studio autosaves every pause) costs one write, not
   * one per change. The write itself does not hold the app up. `flush()` writes now (on quit, before a backup).
   */
  private persist(): void {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.writeSoon();
    }, PERSIST_DELAY_MS);
  }

  private dirty = false;
  /** Bumped by every synchronous write, so a slower background write that started earlier never lands after it. */
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> | null = null;

  private async writeSoon(): Promise<void> {
    if (this.writing) {
      // One write at a time; the latest data goes out right after the current one.
      await this.writing;
      if (!this.dirty) return;
    }
    if (!this.dirty) return;
    this.dirty = false;
    const text = JSON.stringify(this.data, null, 2);
    const tmp = `${this.filePath}.bg.tmp`;
    const started = this.generation;
    this.writing = fs.promises
      .writeFile(tmp, text, "utf8")
      .then(() => (started === this.generation ? fs.promises.rename(tmp, this.filePath) : fs.promises.unlink(tmp)))
      .catch((e) => {
        this.dirty = true;
        console.error("Saving the workspace failed", e);
      })
      .finally(() => {
        this.writing = null;
      });
    await this.writing;
  }

  /** Writes any unsaved changes now, synchronously (app quit, backups). */
  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.dirty && !this.writing) return;
    this.dirty = false;
    this.write(this.data);
  }

  private log(type: string, message: string, entityId?: string): void {
    const event: ActivityEvent = {
      id: createId("act"),
      at: nowIso(),
      type,
      message,
      entityId,
    };
    this.data.activity = [event, ...this.data.activity].slice(0, 200);
  }

  /** Counts for the admin console; read in place (no copy), since it runs every minute. */
  usage(): UsageStats {
    return usageStats(this.data);
  }

  snapshot(): AppDatabase {
    return JSON.parse(JSON.stringify(this.data)) as AppDatabase;
  }

  dashboard() {
    const active = this.data.profiles.filter((p) => p.status === "active");
    return {
      profileCount: active.length,
      sizeCount: active.reduce((n, p) => n + p.sizes.filter((s) => s.enabled).length, 0),
      attributeCount: active.reduce((n, p) => n + p.attributes.length, 0),
      pendingOrders: this.data.orders.filter((o) =>
        ["draft", "validated", "queued", "processing"].includes(o.status),
      ).length,
      completedJobs: this.data.jobs.filter((j) => j.status === "completed").length,
      failedJobs: this.data.jobs.filter((j) => j.status === "failed").length,
    };
  }

  listCategories() {
    return this.data.categories;
  }

  addCategory(name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Category name is required.");
    const exists = this.data.categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) throw new Error("A category with that name already exists.");
    const category = { id: createId("cat"), name: trimmed, createdAt: nowIso() };
    this.data.categories.push(category);
    this.log("category", `Added category "${trimmed}"`, category.id);
    this.persist();
    return category;
  }

  renameCategory(id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Category name is required.");
    const category = this.data.categories.find((c) => c.id === id);
    if (!category) throw new Error("Category not found.");
    const clash = this.data.categories.some((c) => c.id !== id && c.name.toLowerCase() === trimmed.toLowerCase());
    if (clash) throw new Error("A category with that name already exists.");
    category.name = trimmed;
    this.log("category", `Renamed category to "${trimmed}"`, id);
    this.persist();
    return category;
  }

  /** Only categories that no layout uses can be deleted. */
  deleteCategory(id: string) {
    const category = this.data.categories.find((c) => c.id === id);
    if (!category) throw new Error("Category not found.");
    const used = this.data.profiles.some((p) => p.categoryId === id || (p.categoryIds ?? []).includes(id));
    if (used) throw new Error(`"${category.name}" is used by a layout. Move those layouts to another category first.`);
    this.data.categories = this.data.categories.filter((c) => c.id !== id);
    this.log("category", `Deleted category "${category.name}"`, id);
    this.persist();
  }

  listProfiles() {
    return this.data.profiles;
  }

  getProfile(id: string) {
    return this.data.profiles.find((p) => p.id === id) ?? null;
  }

  saveProfile(input: Partial<GarmentProfile> & { id?: string }): GarmentProfile {
    const existing = input.id ? this.getProfile(input.id) : null;
    const profile = existing
      ? { ...existing, ...input, id: existing.id, createdAt: existing.createdAt, updatedAt: nowIso() }
      : emptyProfile({ ...input, updatedAt: nowIso() });

    const v = validateProfile(profile);
    const blocking = v.issues.filter((i) => i.code === "required" && i.path === "categoryId");
    if (blocking.length) throw new Error(blocking[0].message);

    if (existing) {
      this.data.profiles = this.data.profiles.map((p) => (p.id === profile.id ? profile : p));
      this.log("profile", `Updated profile "${profile.name}"`, profile.id);
    } else {
      this.data.profiles.unshift(profile);
      this.log("profile", `Created profile "${profile.name}"`, profile.id);
    }
    this.persist();
    return profile;
  }

  deleteProfile(id: string) {
    const profile = this.getProfile(id);
    if (!profile) throw new Error("Profile not found.");
    this.data.profiles = this.data.profiles.filter((p) => p.id !== id);
    this.log("profile", `Deleted profile "${profile.name}"`, id);
    this.persist();
  }

  ensureCategory(name: string) {
    const trimmed = name.trim() || "Custom garment";
    const found = this.data.categories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (found) return found;
    return this.addCategory(trimmed);
  }

  syncStamp(id: string): string {
    return this.data.profileSync?.[id] || "";
  }

  markProfileSynced(id: string, updatedAt: string) {
    this.data.profileSync = { ...(this.data.profileSync || {}), [id]: updatedAt };
    this.persist();
  }

  pendingDeletes(): string[] {
    return this.data.pendingProfileDeletes || [];
  }

  queueProfileDelete(id: string) {
    const pending = new Set(this.data.pendingProfileDeletes || []);
    pending.add(id);
    const sync = { ...(this.data.profileSync || {}) };
    delete sync[id];
    this.data.pendingProfileDeletes = [...pending];
    this.data.profileSync = sync;
    this.persist();
  }

  completeProfileDelete(id: string) {
    this.data.pendingProfileDeletes = (this.data.pendingProfileDeletes || []).filter((item) => item !== id);
    this.persist();
  }

  listOrders() {
    return this.data.orders.map((o) => normalizeOrder(o));
  }

  getOrder(id: string) {
    const found = this.data.orders.find((o) => o.id === id);
    return found ? normalizeOrder(found) : null;
  }

  saveOrder(input: ProductionOrder): ProductionOrder {
    const existing = this.getOrder(input.id);
    const order: ProductionOrder = normalizeOrder({
      ...input,
      updatedAt: nowIso(),
      createdAt: existing?.createdAt ?? input.createdAt ?? nowIso(),
    });
    if (existing) {
      this.data.orders = this.data.orders.map((o) => (o.id === order.id ? order : o));
      this.log("order", `Updated order "${order.name || order.id}"`, order.id);
    } else {
      this.data.orders.unshift(order);
      this.log("order", `Created order "${order.name || order.id}"`, order.id);
    }
    this.persist();
    return order;
  }

  deleteOrder(id: string) {
    const order = this.getOrder(id);
    if (!order) throw new Error("Order not found.");
    this.data.orders = this.data.orders.filter((o) => o.id !== id);
    this.log("order", `Deleted order "${order.name || id}"`, id);
    this.persist();
  }

  listDesigns(): Design[] {
    return this.data.designs ?? [];
  }

  getDesign(id: string): Design | null {
    return this.listDesigns().find((d) => d.id === id) ?? null;
  }

  saveDesign(input: Design): Design {
    if (!this.getProfile(input.profileId)) throw new Error("This design's layout no longer exists.");
    const existing = this.getDesign(input.id);
    const design: Design = {
      ...input,
      name: input.name.trim() || "Untitled design",
      createdAt: existing?.createdAt ?? input.createdAt ?? nowIso(),
      updatedAt: nowIso(),
    };
    const list = this.listDesigns();
    if (existing) {
      this.data.designs = list.map((d) => (d.id === design.id ? design : d));
    } else {
      this.data.designs = [design, ...list];
      this.log("design", `Created design "${design.name}"`, design.id);
    }
    this.persist();
    return design;
  }

  deleteDesign(id: string) {
    const design = this.getDesign(id);
    if (!design) throw new Error("Design not found.");
    const usedBy = this.data.orders.filter((o) => o.designId === id);
    if (usedBy.length) {
      const names = usedBy.slice(0, 3).map((o) => `"${o.name || "Untitled order"}"`).join(", ");
      throw new Error(`This design is used by ${usedBy.length === 1 ? "the order" : "orders"} ${names}. Pick another design on ${usedBy.length === 1 ? "it" : "them"} first.`);
    }
    this.data.designs = this.listDesigns().filter((d) => d.id !== id);
    this.log("design", `Deleted design "${design.name}"`, id);
    this.persist();
  }

  /* ---------- library assets the admin deleted (left out of the panels; templates still use them) ---------- */

  getDeletedAssets(): string[] {
    return [...(this.data.deletedAssets ?? [])];
  }

  /** Delete (or with deleted false, bring back) assets by id. Returns the full list of deleted ids. */
  setAssetsDeleted(ids: string[], deleted: boolean): string[] {
    const clean = ids.filter((id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}$/.test(id)).slice(0, 5000);
    const set = new Set(this.getDeletedAssets());
    for (const id of clean) {
      if (deleted) set.add(id);
      else set.delete(id);
    }
    this.data.deletedAssets = [...set];
    this.log("design", `${deleted ? "Deleted" : "Restored"} ${clean.length} library asset${clean.length === 1 ? "" : "s"}`);
    this.persist();
    return this.getDeletedAssets();
  }

  /* ---------- admin edits to the design templates ---------- */

  getTemplateEdits(): TemplateEdits {
    const e = this.data.templateEdits ?? emptyTemplateEdits();
    return { saved: { ...e.saved }, deleted: [...e.deleted] };
  }

  saveTemplate(template: DesignTemplate): TemplateEdits {
    if (!template?.id || !template.name?.trim()) throw new Error("A template needs a name.");
    const e = this.getTemplateEdits();
    e.saved[template.id] = { ...template, name: template.name.trim() };
    e.deleted = e.deleted.filter((id) => id !== template.id);
    this.data.templateEdits = e;
    this.log("design", `Saved template "${template.name.trim()}"`, template.id);
    this.persist();
    return this.getTemplateEdits();
  }

  deleteTemplate(id: string, name: string): TemplateEdits {
    const e = this.getTemplateEdits();
    if (!e.deleted.includes(id)) e.deleted.push(id);
    this.data.templateEdits = e;
    this.log("design", `Deleted template "${name || id}"`, id);
    this.persist();
    return this.getTemplateEdits();
  }

  /** Bring deleted templates back (all of them without ids). Their last saved edit, if any, comes back too. */
  restoreTemplates(ids?: string[]): TemplateEdits {
    const e = this.getTemplateEdits();
    e.deleted = ids ? e.deleted.filter((id) => !ids.includes(id)) : [];
    this.data.templateEdits = e;
    this.log("design", ids ? `Restored ${ids.length} template${ids.length === 1 ? "" : "s"}` : "Restored all deleted templates");
    this.persist();
    return this.getTemplateEdits();
  }

  /** Drop the admin's edit of a template, going back to the built-in one. */
  resetTemplate(id: string): TemplateEdits {
    const e = this.getTemplateEdits();
    delete e.saved[id];
    this.data.templateEdits = e;
    this.log("design", "Reset a template to its original", id);
    this.persist();
    return this.getTemplateEdits();
  }

  listJobs() {
    return this.data.jobs;
  }

  getJob(id: string) {
    return this.data.jobs.find((j) => j.id === id) ?? null;
  }

  saveJob(job: AutomationJob): AutomationJob {
    const existing = this.getJob(job.id);
    if (existing) {
      this.data.jobs = this.data.jobs.map((j) => (j.id === job.id ? job : j));
    } else {
      this.data.jobs.unshift(job);
    }
    this.persist();
    return job;
  }

  listActivity() {
    return this.data.activity;
  }

  getSettings() {
    return { ...defaultSettings(), ...this.data.settings };
  }

  updateSettings(patch: Partial<AppDatabase["settings"]>) {
    this.data.settings = { ...defaultSettings(), ...this.data.settings, ...patch };
    this.persist();
    return this.data.settings;
  }

  backupTo(targetPath: string) {
    this.flush();
    fs.copyFileSync(this.filePath, targetPath);
    this.log("system", `Backup written to ${targetPath}`);
    this.persist();
    return targetPath;
  }

  restoreFrom(sourcePath: string) {
    const parsed = JSON.parse(fs.readFileSync(sourcePath, "utf8")) as AppDatabase;
    const check = validateSchemaVersion(parsed.schemaVersion);
    if (!check.ok) throw new Error(check.issues[0]?.message ?? "Invalid backup.");
    this.data = this.migrate(parsed);
    this.log("system", `Workspace restored from ${sourcePath}`);
    this.persist();
    return this.snapshot();
  }
}
