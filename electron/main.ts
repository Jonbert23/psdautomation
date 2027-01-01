import { app, BrowserWindow, dialog, ipcMain, net, Notification, protocol, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { runImageLab } from "./imageLab";
import { pathToFileURL } from "node:url";
import { WorkspaceStore } from "./store";
import { detectPhotoshop } from "./photoshop";
import { runOrder } from "./runner";
import { requestCancel, runDesignOrder } from "./builtinRunner";
import { readImageAsDataUrl, studioPanels } from "./designAssets";
import { stopRenderWorker } from "./renderWorker";
import type { Design } from "../shared/design";
import type { DesignTemplate } from "../shared/designTemplates";
import { canManageTemplates } from "../shared/templateAdmin";
import type { ImportedAdditions, ImportedRemovals } from "../shared/importedLibrary";
import { ImportedLibraryStore } from "./importedLibrary";
import { captureLayoutDocument, openLayoutDocument, previewLayoutSize } from "./layout";
import { generateDesignTemplate } from "./template";
import { LicenseStore } from "./licenseStore";
import { LicenseService } from "./license";
import { initBase44Config } from "./base44";
import { startWebLoginWindow } from "./webLogin";
import { startBillingWindow } from "./billing";
import { PLANS } from "../shared/plans";
import type { GarmentProfile, ProductionOrder, PublicCatalogProfile } from "../shared/types";
import { ProfileSync } from "./profileSync";
import { SupportVideos } from "./supportVideos";
import { LibraryCloud } from "./libraryCloud";
import { GeneratedShare } from "./generatedShare";
import { ReviewStore } from "./review";
import type { CloudCatalog, CloudItemType, PublishAssetInput, PublishTemplateInput } from "../shared/libraryCloud";
import { installUpdate, startAutoUpdate } from "./updates";
import type { AuthStatus } from "../shared/licenseGrant";
import { Generator } from "./generator";
import { ReelsService } from "./reels/service";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app-video",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
  },
  {
    scheme: "app-library",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
  {
    scheme: "app-reel",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

// Development runs only: lets the developer tools attach to the window (localhost only).
if (process.env.VITE_DEV_SERVER_URL) app.commandLine.appendSwitch("remote-debugging-port", "9333");

let store: WorkspaceStore;
let imported: ImportedLibraryStore;
let library: LibraryCloud;
let review: ReviewStore;
let shared: GeneratedShare;
let license: LicenseService;
let profileSync: ProfileSync;
let supportVideos: SupportVideos;
let generator: Generator;
let reels: ReelsService;
let mainWindow: BrowserWindow | null = null;

function notifyAuthChanged(status: AuthStatus) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("auth:changed", status);
  }
}

function notifyLicenseExpiry(status: AuthStatus) {
  const settings = store.getSettings();
  if (!settings.notifyOnLicenseExpiry || !status.expiresAt || !Notification.isSupported()) return;
  const expires = new Date(status.expiresAt).getTime();
  if (!Number.isFinite(expires)) return;
  const days = (expires - Date.now()) / 86_400_000;
  if (days < 0 || days > 7 || settings.licenseExpiryNotifiedFor === status.expiresAt) return;
  new Notification({
    title: "License expiring",
    body: `${status.planName || "Your license"} expires on ${new Date(status.expiresAt).toLocaleDateString()}.`,
  }).show();
  store.updateSettings({ licenseExpiryNotifiedFor: status.expiresAt });
}

function lockPageZoom(win: BrowserWindow) {
  const reset = () => {
    if (!win.isDestroyed() && win.webContents.getZoomLevel() !== 0) win.webContents.setZoomLevel(0);
  };
  win.webContents.on("did-finish-load", () => {
    reset();
    void win.webContents.setVisualZoomLevelLimits(1, 1);
  });
  win.webContents.on("zoom-changed", reset);
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || !input.control || input.alt || input.meta) return;
    const zoomKey =
      input.key === "=" ||
      input.key === "+" ||
      input.key === "-" ||
      input.key === "_" ||
      input.code === "NumpadAdd" ||
      input.code === "NumpadSubtract" ||
      (input.key === "0" && !input.shift);
    if (zoomKey) event.preventDefault();
  });
}

function appIconPath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "icon.png")
    : path.join(__dirname, "../build/icon.png");
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: "#ecece8",
    icon: appIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  mainWindow = win;
  lockPageZoom(win);
  win.on("closed", () => {
    // The hidden render window would otherwise keep the app running after the main window closes.
    stopRenderWorker();
    if (mainWindow === win) mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

function registerIpc() {
  ipcMain.handle("dashboard:get", () => {
    const stats = store.dashboard();
    const detected = detectPhotoshop(store.getSettings().photoshopPath);
    return {
      ...stats,
      photoshopReady: detected.found,
      photoshopPath: detected.path,
      activity: store.listActivity().slice(0, 12),
    };
  });

  ipcMain.handle("categories:list", () => store.listCategories());
  ipcMain.handle("categories:create", (_e, name: string) => store.addCategory(name));
  ipcMain.handle("categories:rename", (_e, id: string, name: string) => store.renameCategory(id, name));
  ipcMain.handle("categories:delete", (_e, id: string) => store.deleteCategory(id));

  ipcMain.handle("profiles:list", () => store.listProfiles());
  ipcMain.handle("profiles:get", (_e, id: string) => store.getProfile(id));
  ipcMain.handle("profiles:save", (_e, profile: Partial<GarmentProfile>) => {
    const saved = store.saveProfile(profile);
    profileSync.syncOne(saved.id);
    return saved;
  });
  ipcMain.handle("profiles:delete", (_e, id: string) => {
    const existing = store.getProfile(id);
    store.deleteProfile(id);
    if (existing && !existing.catalogImport) {
      store.queueProfileDelete(id);
      void profileSync.flushDeletes();
    }
  });
  ipcMain.handle("catalog:list", () => profileSync.listPublic());
  ipcMain.handle("catalog:download", (_e, profile: PublicCatalogProfile) => profileSync.download(profile));
  ipcMain.handle("support:list", () => supportVideos.list());
  ipcMain.handle("support:download", (_e, tutorial: { id: string; title?: string; description?: string; fileName?: string; videoUrl?: string }) =>
    supportVideos.download(tutorial),
  );

  ipcMain.handle("orders:list", () => store.listOrders());
  ipcMain.handle("orders:get", (_e, id: string) => store.getOrder(id));
  ipcMain.handle("orders:save", (_e, order: ProductionOrder) => store.saveOrder(order));
  ipcMain.handle("orders:delete", (_e, id: string) => store.deleteOrder(id));
  ipcMain.handle("jobs:list", () => store.listJobs());
  ipcMain.handle("jobs:get", (_e, id: string) => store.getJob(id));
  ipcMain.handle("jobs:runOrder", async (_e, orderId: string) => {
    license.assertUsable();
    const order = store.getOrder(orderId);
    // Orders with a Studio design use the built-in renderer; every other order runs in Photoshop as before.
    if (order?.designId) {
      const design = store.getDesign(order.designId);
      if (!design) throw new Error("This order's Studio design was deleted. Pick another design on the order.");
      return runDesignOrder(store, order, design);
    }
    return runOrder(store, orderId);
  });
  ipcMain.handle("jobs:cancel", (_e, jobId: string) => {
    requestCancel(jobId);
    const job = store.getJob(jobId);
    if (job && job.status === "running") store.saveJob({ ...job, cancelRequested: true });
  });

  ipcMain.handle("designs:list", () => store.listDesigns());
  ipcMain.handle("designs:get", (_e, id: string) => store.getDesign(id));
  ipcMain.handle("designs:save", (_e, design: Design) => store.saveDesign(design));
  ipcMain.handle("designs:delete", (_e, id: string) => store.deleteDesign(id));
  // Design templates: everyone reads this computer's edits; only the template admin account may change them.
  const templateAdmin = () => {
    const s = license.status();
    if (!s.signedIn || !canManageTemplates({ email: s.email })) throw new Error("Only the template admin account can change design templates.");
  };
  ipcMain.handle("templates:edits", () => store.getTemplateEdits());
  ipcMain.handle("templates:canManage", () => {
    const s = license.status();
    return s.signedIn && canManageTemplates({ email: s.email });
  });
  ipcMain.handle("templates:save", (_e, t: DesignTemplate) => (templateAdmin(), store.saveTemplate(t)));
  ipcMain.handle("templates:delete", (_e, id: string, name: string) => (templateAdmin(), store.deleteTemplate(id, name)));
  ipcMain.handle("assets:deleted", () => store.getDeletedAssets());
  ipcMain.handle("assets:setDeleted", (_e, ids: string[], deleted: boolean) => (templateAdmin(), store.setAssetsDeleted(Array.isArray(ids) ? ids : [], deleted !== false)));
  ipcMain.handle("templates:restore", (_e, ids?: string[]) => (templateAdmin(), store.restoreTemplates(ids)));
  ipcMain.handle("templates:reset", (_e, id: string) => (templateAdmin(), store.resetTemplate(id)));
  // Imported EPS/SVG designs (elements, patterns, templates): everyone reads them; only the template admin adds or removes.
  ipcMain.handle("imports:library", () => imported.get());

  // The online library: previews are served as app-library://thumb/<type>/<id>?v=<version> (cached for offline use).
  const forRenderer = (cat: CloudCatalog) => ({
    catalog: { ...cat, items: cat.items.map((i) => (i.thumbUrl ? { ...i, thumbUrl: `app-library://thumb/${i.type}/${encodeURIComponent(i.id)}?v=${i.version}` } : i)) },
    cached: library.cached(),
    payloads: library.cachedPayloads(),
  });
  ipcMain.handle("library:catalog", () => forRenderer(library.catalog()));
  ipcMain.handle("library:sync", async () => forRenderer(await library.sync()));
  ipcMain.handle("library:ensure", (_e, refs: { type: CloudItemType; id: string }[]) => library.ensure(Array.isArray(refs) ? refs.slice(0, 500) : []));
  ipcMain.handle("library:publishAsset", (_e, input: PublishAssetInput) => (templateAdmin(), library.publishAsset(input)));
  ipcMain.handle("library:publishTemplate", (_e, input: PublishTemplateInput) => (templateAdmin(), library.publishTemplate(input)));
  ipcMain.handle("library:hide", (_e, type: CloudItemType, id: string, hidden: boolean) => (templateAdmin(), library.setHidden(type, id, hidden)));
  ipcMain.handle("library:outbox", () => library.outbox());
  ipcMain.handle("library:clearOutbox", (_e, done: { type: CloudItemType; id: string }[]) => (templateAdmin(), library.clearOutbox(done)));
  ipcMain.handle("review:list", () => (templateAdmin(), review.list()));
  ipcMain.handle("review:listFull", () => (templateAdmin(), review.listFull()));
  ipcMain.handle("review:batch", (_e, batchId: string) => (templateAdmin(), review.batch(String(batchId))));
  ipcMain.handle("review:previews", (_e, batchId: string) => (templateAdmin(), review.previewsOf(String(batchId))));
  ipcMain.handle("review:setPreview", (_e, batchId: string, itemId: string, dataUrl: string) => (templateAdmin(), review.setPreview(String(batchId), String(itemId), String(dataUrl))));
  ipcMain.handle("review:takeGenerated", () => (templateAdmin(), review.takeGenerated()));
  // Designs other accounts generated, waiting on the website: into this computer's review queue first.
  ipcMain.handle("review:pullShared", async () => {
    templateAdmin();
    return shared.pull((entries) => review.queueGenerated(entries)).catch(() => 0);
  });
  ipcMain.handle("review:clearGenerated", (_e, ids: unknown) => (templateAdmin(), review.clearGenerated(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string").slice(0, 200) : [])));
  ipcMain.handle("review:decide", (_e, batchId: string, changes: Parameters<ReviewStore["decide"]>[1]) => (templateAdmin(), review.decide(String(batchId), Array.isArray(changes) ? changes.slice(0, 500) : [])));
  ipcMain.handle("review:create", (_e, batch: unknown) => {
    templateAdmin();
    const items = (batch as { items?: unknown })?.items;
    if (Array.isArray(items) && items.length > 500) throw new Error("A batch holds at most 500 items.");
    return review.create(batch);
  });
  ipcMain.handle("review:markAdded", (_e, batchId: string, ids: Record<string, string>) => (templateAdmin(), review.markAdded(String(batchId), ids && typeof ids === "object" ? ids : {})));
  // Reels studio: every call is for the template admin only.
  const reel = (name: string, run: (...args: any[]) => unknown) => ipcMain.handle(`reels:${name}`, (_e, ...args) => (templateAdmin(), run(...args)));
  reel("state", () => reels.state());
  reel("create", (title, brief) => reels.create(title, brief));
  reel("duplicate", (id) => reels.duplicate(id));
  reel("update", (id, patch) => reels.update(id, patch));
  reel("remove", (id) => reels.remove(id));
  reel("addLogo", (id, side) => reels.addLogo(id, side === "right" ? "right" : "left"));
  reel("resetLogo", (id, side) => reels.resetLogo(id, side === "right" ? "right" : "left"));
  reel("picture", (id, name) => reels.picture(id, String(name ?? "")));
  reel("addPhoto", (id, photo) => reels.addPhoto(id, photo));
  reel("pickFonts", (jpeg, blocks) => reels.pickFonts(jpeg, blocks));
  reel("readPhoto", (id, jpeg, w, h) => reels.readPhoto(id, jpeg, Number(w), Number(h)));
  reel("saveArt", (id, view, dataUrl, about) => reels.saveArt(id, view, dataUrl, about ?? {}));
  reel("make", (id, template, assets) => reels.make(id, template ?? null, assets));
  reel("cancel", (id) => reels.cancel(id));
  reel("move", (id, by) => reels.move(id, Number(by)));
  reel("ideas", (o) => reels.ideas(o));
  reel("writeLines", (id) => reels.writeLines(id));
  reel("writeCaptions", (id, platforms) => reels.writeCaptions(id, Array.isArray(platforms) ? platforms : []));
  reel("accounts", () => reels.listAccounts());
  reel("saveApp", (platform, id, secret, config) => reels.accounts.saveApp(platform, String(id ?? ""), String(secret ?? ""), String(config ?? "")));
  reel("importShortReels", () => reels.importShortReels());
  reel("connect", (platform) => reels.accounts.connect(platform));
  reel("cancelConnect", () => reels.accounts.cancelSignIn());
  reel("disconnect", (platform, channel) => reels.accounts.disconnect(platform, channel));
  reel("schedule", (id, posts, at) => reels.schedule(id, Array.isArray(posts) ? posts : [], at ?? null));
  reel("postAction", (id, action) => reels.postAction(id, action));
  reel("saveSettings", (patch) => reels.saveSettings(patch));
  reel("health", () => reels.health());
  reel("saveVideo", (id) => reels.saveVideo(id));
  reel("openLink", (url) => {
    if (!/^https:\/\//.test(String(url))) throw new Error("Only web links can be opened.");
    return shell.openExternal(String(url));
  });
  reel("showFolder", (id) => shell.openPath(reels.folder(id)));
  ipcMain.handle("imports:add", (_e, additions: ImportedAdditions) => (templateAdmin(), imported.add(additions)));
  ipcMain.handle("imports:remove", (_e, removals: ImportedRemovals) => (templateAdmin(), imported.remove(removals)));
  ipcMain.handle("studio:panels", (_e, profile: GarmentProfile, sizeId: string, referenceSizeId: string) =>
    studioPanels(profile, sizeId, referenceSizeId, true),
  );
  ipcMain.handle("studio:image", (_e, filePath: string) => readImageAsDataUrl(filePath));
  ipcMain.handle("activity:list", () => store.listActivity());

  ipcMain.handle("auth:status", () => license.status());
  ipcMain.handle("auth:login", async (_e, email: string, password: string) => license.login(email, password));
  ipcMain.handle("auth:startWebLogin", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
    return startWebLoginWindow({
      parent,
      license,
      onChanged: notifyAuthChanged,
    });
  });
  ipcMain.handle("auth:logout", async () => {
    const status = await license.logout();
    notifyAuthChanged(status);
    return status;
  });
  ipcMain.handle("auth:refresh", async () => {
    const status = await license.refresh();
    notifyAuthChanged(status);
    return status;
  });
  ipcMain.handle("auth:profile", () => license.profile());
  ipcMain.handle("auth:updateProfile", (_e, patch: { displayName?: string }) => license.updateProfile(patch));
  ipcMain.handle("billing:plans", async () => {
    try {
      const data = await license.callFunction("listPlans", {});
      const plans = data.plans;
      if (data.ok === true && Array.isArray(plans) && plans.length > 0) return plans;
    } catch {
      // The local catalog is shown when the pricing service cannot be reached.
    }
    return PLANS;
  });
  ipcMain.handle("billing:status", () => license.billingStatus());
  ipcMain.handle("billing:subscribe", async (event, planId: string) => {
    const parent = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
    const started = await license.createCheckout(planId);
    return startBillingWindow({
      parent,
      license,
      checkoutUrl: String(started.checkoutUrl),
      onChanged: notifyAuthChanged,
    });
  });
  ipcMain.handle("billing:changePlan", (_e, planId: string) => license.changePlan(planId));
  ipcMain.handle("billing:cancel", () => license.cancelBilling());

  // Design generator (OpenAI through the website's functions; the key never comes to this computer).
  ipcMain.handle("generator:account", () => generator.account());
  ipcMain.handle("generator:generate", (_e, req: unknown) => generator.generate(req));
  ipcMain.handle("generator:buy", (_e, req: unknown) => generator.buy(req));
  ipcMain.handle("generator:style", (_e, req: unknown) => generator.style(req));
  ipcMain.handle("generator:history", (_e, designId: unknown) => generator.history(designId));
  ipcMain.handle("generator:remember", (_e, designId: unknown, entries: unknown) => generator.remember(designId, entries));
  ipcMain.handle("generator:forget", (_e, designId: unknown, id: unknown) => generator.forget(designId, id));

  ipcMain.handle("settings:get", () => store.getSettings());
  ipcMain.handle("settings:update", (_e, patch) => store.updateSettings(patch));

  ipcMain.handle("dialog:openFile", async (_e, options: { title?: string; filters?: Electron.FileFilter[] }) => {
    const result = await dialog.showOpenDialog({
      title: options?.title ?? "Select file",
      properties: ["openFile"],
      filters: options?.filters ?? [{ name: "All files", extensions: ["*"] }],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("dialog:openFolder", async (_e, title?: string) => {
    const result = await dialog.showOpenDialog({
      title: title ?? "Select folder",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("system:openPath", async (_e, target: unknown) => {
    if (typeof target !== "string" || !target.trim()) return "No path given.";
    return shell.openPath(target);
  });
  ipcMain.handle("system:listPngs", (_e, folder: unknown) => {
    if (typeof folder !== "string" || !folder.trim()) return [];
    try {
      return fs
        .readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
        .map((entry) => path.join(folder, entry.name));
    } catch {
      return [];
    }
  });
  ipcMain.handle("system:showItem", (_e, target: unknown) => {
    if (typeof target !== "string" || !target.trim()) return;
    shell.showItemInFolder(target);
  });

  ipcMain.handle("workspace:backup", async () => {
    const result = await dialog.showSaveDialog({
      title: "Backup workspace",
      defaultPath: "garment-workspace.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (result.canceled || !result.filePath) return null;
    return store.backupTo(result.filePath);
  });

  ipcMain.handle("workspace:restore", async () => {
    const result = await dialog.showOpenDialog({
      title: "Restore workspace",
      properties: ["openFile"],
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return store.restoreFrom(result.filePaths[0]);
  });

  ipcMain.handle("photoshop:detect", () => detectPhotoshop(store.getSettings().photoshopPath));

  ipcMain.handle("layout:preview", (_e, profile: GarmentProfile, sizeId: string) => previewLayoutSize(profile, sizeId));
  ipcMain.handle("layout:open", (_e, profile: GarmentProfile, sizeId: string) =>
    openLayoutDocument(profile, sizeId, store.getSettings().photoshopPath),
  );
  ipcMain.handle("layout:capture", (_e, profile: GarmentProfile) =>
    captureLayoutDocument(profile, store.getSettings().photoshopPath),
  );
  ipcMain.handle("template:generate", (_e, profile: GarmentProfile) =>
    generateDesignTemplate(profile, store.getSettings().photoshopPath),
  );

  ipcMain.handle("update:restart", () => {
    installUpdate();
  });
}

app.whenReady().then(() => {
  const userData = app.getPath("userData");
  initBase44Config(userData);
  store = new WorkspaceStore(userData);
  imported = new ImportedLibraryStore(userData);
  review = new ReviewStore(userData);
  license = new LicenseService(new LicenseStore(userData));
  // Counts only (projects, orders, runs, garment profiles), for the admin console.
  license.usage = () => store.usage();
  shared = new GeneratedShare(userData, (name, data, timeoutMs) => license.callFunction(name, data, timeoutMs));
  profileSync = new ProfileSync(store, license, userData);
  supportVideos = new SupportVideos(userData, license);
  library = new LibraryCloud(userData, {
    call: (name, data, timeoutMs) => license.callFunction(name, data, timeoutMs),
    upload: (access, name, bytes, type) => license.uploadFile(access, name, bytes, type),
    fetch: (url) => net.fetch(url),
  });
  protocol.handle("app-library", async (request) => {
    try {
      const u = new URL(request.url);
      if (u.hostname === "model") {
        // The Studio's 3D shirt models (dist/models): the built page is a file:// page, where fetch() can't read files.
        const name = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
        if (!/^(?:(?:necks\/[a-z0-9-]+\/)?[a-z0-9-]+\.glb|thumbs\/[a-z0-9-]+\.png)$/.test(name)) return new Response("Not found", { status: 404 });
        return net.fetch(pathToFileURL(path.join(__dirname, "../dist/models", name)).href);
      }
      const [type, id] = u.pathname.replace(/^\/+/, "").split("/").map(decodeURIComponent);
      if (u.hostname !== "thumb" || (type !== "asset" && type !== "template")) return new Response("Not found", { status: 404 });
      const img = await library.thumb(type, id);
      if (!img) return new Response("Not found", { status: 404 });
      return new Response(Buffer.from(img.bytes), { headers: { "Content-Type": img.type, "Cache-Control": "max-age=31536000, immutable" } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
  protocol.handle("app-video", (request) => {
    try {
      const id = decodeURIComponent(new URL(request.url).pathname.replace(/^\/+/, ""));
      const filePath = supportVideos.fileFor(id);
      if (!filePath) return new Response("Not found", { status: 404 });
      return net.fetch(pathToFileURL(filePath).href, { method: request.method, headers: request.headers });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
  if (process.env.SHUZEE_LAB) {
    // Developer-only OpenAI image lab run: no window, results saved in the folder, then quit.
    void runImageLab(process.env.SHUZEE_LAB, (name, data, timeoutMs) => license.callFunction(name, data, timeoutMs), (url) => net.fetch(url)).finally(() => app.exit(0));
    return;
  }
  generator = new Generator({
    call: (name, data, timeoutMs) => license.callFunction(name, data, timeoutMs),
    fetch: (url) => net.fetch(url),
    openExternal: (url) => shell.openExternal(url),
    userData,
    isAdmin: async () => (await license.profile()).role === "admin",
    // The template admin's vector designs wait for Asset review, so good ones can go into the library.
    onKept: (entries) => {
      const s = license.status();
      if (!s.signedIn) return;
      const designs = entries.filter((e) => e.format === "svg").map((e) => ({ id: e.id, at: e.at, path: e.path, mode: e.mode, ...(e.prompt ? { prompt: e.prompt } : {}) }));
      // The admin's own designs go straight to this computer's Asset review; everyone else's are sent to it.
      if (canManageTemplates({ email: s.email })) review.queueGenerated(designs);
      else shared.send(designs);
    },
  });
  reels = new ReelsService({
    dir: path.join(userData, "reels"),
    sources: { library: () => imported.get(), edits: () => store.getTemplateEdits(), deletedAssets: () => store.getDeletedAssets(), profiles: () => store.listProfiles(), categories: () => store.listCategories() },
    isAdmin: () => { const s = license.status(); return s.signedIn && canManageTemplates({ email: s.email }); },
    window: () => mainWindow,
    changed: (state) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("reels:changed", state); },
    notify: (title, body) => { if (store.getSettings().notifyOnJobFinished && Notification.isSupported()) new Notification({ title, body }).show(); },
  });
  protocol.handle("app-reel", (request) => { try { return reels.serve(request); } catch { return new Response("Not found", { status: 404 }); } });
  reels.start();
  registerIpc();
  void profileSync.syncPending();
  void shared.flush();
  setInterval(() => {
    void profileSync.syncPending();
    void shared.flush();
  }, 60_000);
  void license.refresh()
    .then((status) => notifyLicenseExpiry(status))
    .catch(() => {});
  createWindow();
  startAutoUpdate(() => mainWindow);
});

// Unsaved workspace changes are written before the app goes.
app.on("before-quit", () => {
  store?.flush();
  reels?.stop();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
