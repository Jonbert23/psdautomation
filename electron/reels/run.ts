import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Child processes for the Reels studio (engine, Claude Code, ffmpeg). Started from Finder the app has a bare PATH. */

const home = os.homedir();
let env: Promise<NodeJS.ProcessEnv> | null = null;
export function toolEnv(): Promise<NodeJS.ProcessEnv> {
  return (env ??= new Promise((resolve) => {
    const nodes = [path.join(home, ".local")].flatMap((d) => { try { return fs.readdirSync(d).filter((n) => n.startsWith("node-")).map((n) => path.join(d, n, "bin")); } catch { return []; } });
    const extra = [path.join(home, ".local/bin"), ...nodes, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"];
    const done = (shell: string) => {
      const e: NodeJS.ProcessEnv = { ...process.env, FORCE_COLOR: "0" };
      const dirs = process.platform === "win32" ? [e.PATH ?? ""] : [...shell.split(":"), ...extra, ...(e.PATH ?? "").split(":")];
      e.PATH = dirs.filter((v, i, a) => v && a.indexOf(v) === i).join(path.delimiter);
      delete e.ELECTRON_RUN_AS_NODE;
      resolve(e);
    };
    if (process.platform === "win32") return done("");
    execFile(process.env.SHELL || "/bin/zsh", ["-ilc", "printf '__P__%s__P__' \"$PATH\""], { timeout: 4000 }, (_e, out) => done(/__P__(.*)__P__/.exec(String(out ?? ""))?.[1] ?? ""));
  }));
}

export interface RunOptions { cwd?: string; env?: NodeJS.ProcessEnv; onLine?: (line: string) => void; timeoutMs?: number; signal?: AbortSignal; input?: string; onSpawn?: (c: ChildProcess) => void }
/** Resolves with stdout; rejects with the end of what the program said. */
export async function run(cmd: string, args: string[], o: RunOptions = {}): Promise<string> {
  const base = await toolEnv();
  if (o.signal?.aborted) throw new Error("Cancelled");
  return new Promise((resolve, reject) => {
    const c = spawn(cmd, args, { cwd: o.cwd, env: { ...base, ...o.env }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    o.onSpawn?.(c);
    c.stdin.on("error", () => undefined);
    c.stdin.end(o.input ?? "");
    let out = "", err = "", part = "", late = false;
    c.stdout.setEncoding("utf8"); c.stderr.setEncoding("utf8");
    c.stdout.on("data", (s: string) => {
      out = (out + s).slice(-4_000_000);
      if (!o.onLine) return;
      const lines = (part + s).split(/\r?\n/);
      part = lines.pop() ?? "";
      for (const l of lines) if (l.trim()) o.onLine(l);
    });
    c.stderr.on("data", (s: string) => (err = (err + s).slice(-4000)));
    const stop = () => { c.kill("SIGTERM"); setTimeout(() => c.exitCode === null && c.signalCode === null && c.kill("SIGKILL"), 5000).unref(); };
    o.signal?.addEventListener("abort", stop, { once: true });
    const timer = o.timeoutMs ? setTimeout(() => { late = true; stop(); }, o.timeoutMs) : null;
    const end = () => { if (timer) clearTimeout(timer); o.signal?.removeEventListener("abort", stop); };
    c.on("error", (e) => { end(); reject(e); });
    c.on("close", (code) => {
      end();
      if (o.signal?.aborted) reject(new Error("Cancelled"));
      else if (late) reject(new Error(`${path.basename(cmd)} took too long and was stopped.`));
      else if (code === 0) resolve(out);
      else reject(new Error((err + out).trim().slice(-900) || `${path.basename(cmd)} stopped (${code}).`));
    });
  });
}
