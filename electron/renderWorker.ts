import path from "node:path";
import { BrowserWindow, ipcMain } from "electron";
import type { GarmentResult, RenderTask } from "../shared/studio";

/**
 * A hidden window that renders Studio designs with the same drawing code as the editor.
 * Started on first use and kept for later runs; recreated if it crashes.
 */
let win: BrowserWindow | null = null;
let ready: Promise<void> | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
let wired = false;

function wire() {
  if (wired) return;
  wired = true;
  ipcMain.on("render:done", (_e, msg: { id: number; ok: boolean; result?: unknown; error?: string }) => {
    const job = pending.get(msg.id);
    if (!job) return;
    clearTimeout(job.timer);
    pending.delete(msg.id);
    if (msg.ok) job.resolve(msg.result);
    else job.reject(new Error(msg.error || "The renderer failed."));
  });
}

function failAll(message: string) {
  for (const [id, job] of pending) {
    clearTimeout(job.timer);
    job.reject(new Error(message));
    pending.delete(id);
  }
}

function start(): Promise<void> {
  wire();
  if (ready && win && !win.isDestroyed()) return ready;
  win = new BrowserWindow({
    show: false,
    width: 400,
    height: 300,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  const current = win;
  current.webContents.on("render-process-gone", () => {
    failAll("The renderer stopped unexpectedly. The garment may be too large; try again.");
    if (win === current) {
      win = null;
      ready = null;
    }
  });
  current.on("closed", () => {
    if (win === current) {
      win = null;
      ready = null;
    }
  });
  ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The renderer did not start.")), 30_000);
    ipcMain.once("render:ready", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) void current.loadURL(new URL("render.html", devUrl.endsWith("/") ? devUrl : `${devUrl}/`).toString());
  else void current.loadFile(path.join(__dirname, "../dist/render.html"));
  return ready;
}

export async function renderTask(task: Extract<RenderTask, { kind: "garment" }>): Promise<GarmentResult>;
export async function renderTask(task: Exclude<RenderTask, { kind: "garment" }>): Promise<null>;
export async function renderTask(task: RenderTask): Promise<unknown> {
  await start();
  const target = win;
  if (!target || target.isDestroyed()) throw new Error("The renderer is not running.");
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("The renderer took longer than 3 minutes on one garment."));
    }, 180_000);
    pending.set(id, { resolve, reject, timer });
    target.webContents.send("render:task", { id, task });
  });
}

export function stopRenderWorker() {
  failAll("The renderer was closed.");
  if (win && !win.isDestroyed()) win.destroy();
  win = null;
  ready = null;
}
