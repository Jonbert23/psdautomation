import { contextBridge, ipcRenderer } from "electron";
import type { AppUpdateStatus } from "../shared/appVersion";
import type { AuthStatus } from "../shared/licenseGrant";

contextBridge.exposeInMainWorld("api", {
  dashboard: () => ipcRenderer.invoke("dashboard:get"),
  categories: {
    list: () => ipcRenderer.invoke("categories:list"),
    create: (name: string) => ipcRenderer.invoke("categories:create", name),
    rename: (id: string, name: string) => ipcRenderer.invoke("categories:rename", id, name),
    delete: (id: string) => ipcRenderer.invoke("categories:delete", id),
  },
  profiles: {
    list: () => ipcRenderer.invoke("profiles:list"),
    get: (id: string) => ipcRenderer.invoke("profiles:get", id),
    save: (profile: unknown) => ipcRenderer.invoke("profiles:save", profile),
    delete: (id: string) => ipcRenderer.invoke("profiles:delete", id),
  },
  catalog: {
    list: () => ipcRenderer.invoke("catalog:list"),
    download: (profile: unknown) => ipcRenderer.invoke("catalog:download", profile),
  },
  support: {
    list: () => ipcRenderer.invoke("support:list"),
    download: (tutorial: unknown) => ipcRenderer.invoke("support:download", tutorial),
  },
  designs: {
    list: () => ipcRenderer.invoke("designs:list"),
    get: (id: string) => ipcRenderer.invoke("designs:get", id),
    save: (design: unknown) => ipcRenderer.invoke("designs:save", design),
    delete: (id: string) => ipcRenderer.invoke("designs:delete", id),
  },
  templates: {
    edits: () => ipcRenderer.invoke("templates:edits"),
    canManage: () => ipcRenderer.invoke("templates:canManage"),
    save: (template: unknown) => ipcRenderer.invoke("templates:save", template),
    delete: (id: string, name: string) => ipcRenderer.invoke("templates:delete", id, name),
    restore: (ids?: string[]) => ipcRenderer.invoke("templates:restore", ids),
    reset: (id: string) => ipcRenderer.invoke("templates:reset", id),
  },
  assets: {
    deleted: () => ipcRenderer.invoke("assets:deleted"),
    setDeleted: (ids: string[], deleted: boolean) => ipcRenderer.invoke("assets:setDeleted", ids, deleted),
  },
  imports: {
    library: () => ipcRenderer.invoke("imports:library"),
    add: (additions: unknown) => ipcRenderer.invoke("imports:add", additions),
    remove: (removals: unknown) => ipcRenderer.invoke("imports:remove", removals),
  },
  reels: {
    state: (...args: unknown[]) => ipcRenderer.invoke("reels:state", ...args),
    create: (...args: unknown[]) => ipcRenderer.invoke("reels:create", ...args),
    duplicate: (...args: unknown[]) => ipcRenderer.invoke("reels:duplicate", ...args),
    update: (...args: unknown[]) => ipcRenderer.invoke("reels:update", ...args),
    remove: (...args: unknown[]) => ipcRenderer.invoke("reels:remove", ...args),
    addLogo: (...args: unknown[]) => ipcRenderer.invoke("reels:addLogo", ...args),
    resetLogo: (...args: unknown[]) => ipcRenderer.invoke("reels:resetLogo", ...args),
    picture: (...args: unknown[]) => ipcRenderer.invoke("reels:picture", ...args),
    addPhoto: (...args: unknown[]) => ipcRenderer.invoke("reels:addPhoto", ...args),
    pickFonts: (...args: unknown[]) => ipcRenderer.invoke("reels:pickFonts", ...args),
    readPhoto: (...args: unknown[]) => ipcRenderer.invoke("reels:readPhoto", ...args),
    saveArt: (...args: unknown[]) => ipcRenderer.invoke("reels:saveArt", ...args),
    make: (...args: unknown[]) => ipcRenderer.invoke("reels:make", ...args),
    cancel: (...args: unknown[]) => ipcRenderer.invoke("reels:cancel", ...args),
    move: (...args: unknown[]) => ipcRenderer.invoke("reels:move", ...args),
    ideas: (...args: unknown[]) => ipcRenderer.invoke("reels:ideas", ...args),
    writeLines: (...args: unknown[]) => ipcRenderer.invoke("reels:writeLines", ...args),
    writeCaptions: (...args: unknown[]) => ipcRenderer.invoke("reels:writeCaptions", ...args),
    accounts: (...args: unknown[]) => ipcRenderer.invoke("reels:accounts", ...args),
    saveApp: (...args: unknown[]) => ipcRenderer.invoke("reels:saveApp", ...args),
    importShortReels: () => ipcRenderer.invoke("reels:importShortReels"),
    connect: (...args: unknown[]) => ipcRenderer.invoke("reels:connect", ...args),
    cancelConnect: (...args: unknown[]) => ipcRenderer.invoke("reels:cancelConnect", ...args),
    disconnect: (...args: unknown[]) => ipcRenderer.invoke("reels:disconnect", ...args),
    schedule: (...args: unknown[]) => ipcRenderer.invoke("reels:schedule", ...args),
    postAction: (...args: unknown[]) => ipcRenderer.invoke("reels:postAction", ...args),
    saveSettings: (...args: unknown[]) => ipcRenderer.invoke("reels:saveSettings", ...args),
    health: (...args: unknown[]) => ipcRenderer.invoke("reels:health", ...args),
    saveVideo: (...args: unknown[]) => ipcRenderer.invoke("reels:saveVideo", ...args),
    openLink: (...args: unknown[]) => ipcRenderer.invoke("reels:openLink", ...args),
    showFolder: (...args: unknown[]) => ipcRenderer.invoke("reels:showFolder", ...args),
    onChanged: (cb: (state: unknown) => void) => {
      const listener = (_e: unknown, state: unknown) => cb(state);
      ipcRenderer.on("reels:changed", listener);
      return () => {
        ipcRenderer.removeListener("reels:changed", listener);
      };
    },
  },
  review: {
    list: () => ipcRenderer.invoke("review:list"),
    listFull: () => ipcRenderer.invoke("review:listFull"),
    batch: (batchId: string) => ipcRenderer.invoke("review:batch", batchId),
    previews: (batchId: string) => ipcRenderer.invoke("review:previews", batchId),
    setPreview: (batchId: string, itemId: string, dataUrl: string) => ipcRenderer.invoke("review:setPreview", batchId, itemId, dataUrl),
    takeGenerated: () => ipcRenderer.invoke("review:takeGenerated"),
    pullShared: () => ipcRenderer.invoke("review:pullShared"),
    clearGenerated: (ids: string[]) => ipcRenderer.invoke("review:clearGenerated", ids),
    decide: (batchId: string, changes: unknown) => ipcRenderer.invoke("review:decide", batchId, changes),
    markAdded: (batchId: string, ids: unknown) => ipcRenderer.invoke("review:markAdded", batchId, ids),
    create: (batch: unknown) => ipcRenderer.invoke("review:create", batch),
  },
  library: {
    catalog: () => ipcRenderer.invoke("library:catalog"),
    sync: () => ipcRenderer.invoke("library:sync"),
    ensure: (refs: unknown) => ipcRenderer.invoke("library:ensure", refs),
    publishAsset: (input: unknown) => ipcRenderer.invoke("library:publishAsset", input),
    publishTemplate: (input: unknown) => ipcRenderer.invoke("library:publishTemplate", input),
    hide: (type: string, id: string, hidden: boolean) => ipcRenderer.invoke("library:hide", type, id, hidden),
    outbox: () => ipcRenderer.invoke("library:outbox"),
    clearOutbox: (done: unknown) => ipcRenderer.invoke("library:clearOutbox", done),
  },
  studio: {
    panels: (profile: unknown, sizeId: string, referenceSizeId: string) =>
      ipcRenderer.invoke("studio:panels", profile, sizeId, referenceSizeId),
    image: (filePath: string) => ipcRenderer.invoke("studio:image", filePath),
  },
  orders: {
    list: () => ipcRenderer.invoke("orders:list"),
    get: (id: string) => ipcRenderer.invoke("orders:get", id),
    save: (order: unknown) => ipcRenderer.invoke("orders:save", order),
    delete: (id: string) => ipcRenderer.invoke("orders:delete", id),
  },
  jobs: {
    list: () => ipcRenderer.invoke("jobs:list"),
    get: (id: string) => ipcRenderer.invoke("jobs:get", id),
    runOrder: (orderId: string) => ipcRenderer.invoke("jobs:runOrder", orderId),
    cancel: (jobId: string) => ipcRenderer.invoke("jobs:cancel", jobId),
  },
  auth: {
    status: () => ipcRenderer.invoke("auth:status"),
    login: (email: string, password: string) => ipcRenderer.invoke("auth:login", email, password),
    startWebLogin: () => ipcRenderer.invoke("auth:startWebLogin"),
    logout: () => ipcRenderer.invoke("auth:logout"),
    refresh: () => ipcRenderer.invoke("auth:refresh"),
    profile: () => ipcRenderer.invoke("auth:profile"),
    updateProfile: (patch: { displayName?: string }) => ipcRenderer.invoke("auth:updateProfile", patch),
    onChanged: (callback: (status: AuthStatus) => void) => {
      const listener = (_event: unknown, status: AuthStatus) => callback(status);
      ipcRenderer.on("auth:changed", listener);
      return () => {
        ipcRenderer.removeListener("auth:changed", listener);
      };
    },
  },
  billing: {
    plans: () => ipcRenderer.invoke("billing:plans"),
    status: () => ipcRenderer.invoke("billing:status"),
    subscribe: (planId: string) => ipcRenderer.invoke("billing:subscribe", planId),
    changePlan: (planId: string) => ipcRenderer.invoke("billing:changePlan", planId),
    cancel: () => ipcRenderer.invoke("billing:cancel"),
  },
  generator: {
    account: () => ipcRenderer.invoke("generator:account"),
    generate: (req: unknown) => ipcRenderer.invoke("generator:generate", req),
    buy: (req: unknown) => ipcRenderer.invoke("generator:buy", req),
    style: (req: unknown) => ipcRenderer.invoke("generator:style", req),
    history: (designId: string) => ipcRenderer.invoke("generator:history", designId),
    remember: (designId: string, entries: unknown) => ipcRenderer.invoke("generator:remember", designId, entries),
    forget: (designId: string, id: string) => ipcRenderer.invoke("generator:forget", designId, id),
  },
  activity: {
    list: () => ipcRenderer.invoke("activity:list"),
  },
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    update: (patch: unknown) => ipcRenderer.invoke("settings:update", patch),
  },
  dialogs: {
    openFile: (options?: { title?: string; filters?: { name: string; extensions: string[] }[] }) =>
      ipcRenderer.invoke("dialog:openFile", options),
    openFolder: (title?: string) => ipcRenderer.invoke("dialog:openFolder", title),
  },
  workspace: {
    backup: () => ipcRenderer.invoke("workspace:backup"),
    restore: () => ipcRenderer.invoke("workspace:restore"),
  },
  photoshop: {
    detect: () => ipcRenderer.invoke("photoshop:detect"),
  },
  system: {
    openPath: (target: string) => ipcRenderer.invoke("system:openPath", target),
    showItem: (target: string) => ipcRenderer.invoke("system:showItem", target),
    listPngs: (folder: string) => ipcRenderer.invoke("system:listPngs", folder),
  },
  layout: {
    preview: (profile: unknown, sizeId: string) => ipcRenderer.invoke("layout:preview", profile, sizeId),
    open: (profile: unknown, sizeId: string) => ipcRenderer.invoke("layout:open", profile, sizeId),
    capture: (profile: unknown) => ipcRenderer.invoke("layout:capture", profile),
  },
  template: {
    generate: (profile: unknown) => ipcRenderer.invoke("template:generate", profile),
  },
  updates: {
    onStatus: (callback: (status: AppUpdateStatus) => void) => {
      const listener = (_event: unknown, status: AppUpdateStatus) => callback(status);
      ipcRenderer.on("update:status", listener);
      return () => {
        ipcRenderer.removeListener("update:status", listener);
      };
    },
    restart: () => ipcRenderer.invoke("update:restart"),
  },
});

/** Used only by the hidden render window (render.html). */
contextBridge.exposeInMainWorld("renderWorker", {
  onTask: (handler: (task: unknown) => Promise<unknown>) => {
    ipcRenderer.on("render:task", async (_event, message: { id: number; task: unknown }) => {
      try {
        const result = await handler(message.task);
        ipcRenderer.send("render:done", { id: message.id, ok: true, result });
      } catch (error) {
        ipcRenderer.send("render:done", { id: message.id, ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
  },
  ready: () => ipcRenderer.send("render:ready"),
});
