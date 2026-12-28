import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { GeneratedQueued } from "../shared/review";

/**
 * Generated designs travel to the template admin's Asset review, from every account.
 *
 * On a user's computer, every vector design the generator keeps goes into an outbox and is sent to the website
 * (submitGeneratedDesign). The outbox survives a closed app or no internet: it is sent again every minute until the
 * website has it. On the admin's computer, `pull` takes the designs waiting on the website into the review queue.
 */

type Call = (name: string, data: Record<string, unknown>, timeoutMs?: number) => Promise<Record<string, unknown>>;

const MAX_OUTBOX = 500;

function writeAtomic(file: string, text: string) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
/** Gzip-base64 characters the website accepts (keep in step with web/base44/shared/submissions.ts). */
const MAX_CHARS = 1_500_000;

export class GeneratedShare {
  private outboxFile: string;
  private incomingDir: string;
  private sending: Promise<void> | null = null;
  private pulling: Promise<number> | null = null;

  constructor(userDataDir: string, private call: Call) {
    this.outboxFile = path.join(userDataDir, "generated-outbox.json");
    this.incomingDir = path.join(userDataDir, "library", "review", "incoming");
  }

  private outbox(): GeneratedQueued[] {
    try {
      const raw = JSON.parse(fs.readFileSync(this.outboxFile, "utf8"));
      return Array.isArray(raw) ? raw.filter((e) => e && typeof e.id === "string" && typeof e.path === "string") : [];
    } catch {
      return [];
    }
  }

  private saveOutbox(list: GeneratedQueued[]) {
    if (list.length) writeAtomic(this.outboxFile, JSON.stringify(list.slice(-MAX_OUTBOX)));
    else fs.rmSync(this.outboxFile, { force: true });
  }

  /** Designs a user just generated: sent now, or later if that fails. */
  send(entries: GeneratedQueued[]): void {
    if (!entries.length) return;
    const now = this.outbox();
    const ids = new Set(now.map((e) => e.id));
    this.saveOutbox([...now, ...entries.filter((e) => !ids.has(e.id))]);
    void this.flush();
  }

  /** Sends what is waiting, oldest first; stops at the first failure that a later try could fix. */
  flush(): Promise<void> {
    this.sending ??= this.sendAll().finally(() => {
      this.sending = null;
    });
    return this.sending;
  }

  private async sendAll(): Promise<void> {
    for (const e of this.outbox()) {
      let data = "";
      try {
        data = zlib.gzipSync(fs.readFileSync(e.path)).toString("base64");
      } catch {
        // The design's file is gone (history cleared): nothing to send.
      }
      if (data && data.length <= MAX_CHARS) {
        const r = await this.call("submitGeneratedDesign", { id: e.id, at: e.at, mode: e.mode, ...(e.prompt ? { prompt: e.prompt } : {}), data }, 60_000).catch(() => null);
        if (!r) return; // offline or signed out: try again later
        // Refused for good (bad or too large): drop it. Over today's limit, or a server problem: try again later.
        if (r.ok !== true && !["bad-id", "bad-data", "too-big"].includes(String(r.code))) return;
      }
      this.saveOutbox(this.outbox().filter((x) => x.id !== e.id));
    }
  }

  /** On the admin's computer: takes the designs users sent into the review queue. Returns how many arrived. */
  pull(queue: (entries: GeneratedQueued[]) => void): Promise<number> {
    this.pulling ??= this.pullAll(queue).finally(() => {
      this.pulling = null;
    });
    return this.pulling;
  }

  private async pullAll(queue: (entries: GeneratedQueued[]) => void): Promise<number> {
    let total = 0;
    for (let round = 0; round < 10; round++) {
      const r = await this.call("takeGeneratedDesigns", { limit: 20 }, 60_000);
      const designs = Array.isArray(r.designs) ? (r.designs as Record<string, unknown>[]) : [];
      if (r.ok !== true || !designs.length) break;
      fs.mkdirSync(this.incomingDir, { recursive: true });
      const entries: GeneratedQueued[] = [];
      const received: string[] = [];
      for (const d of designs) {
        const sid = String(d.submissionId ?? "");
        received.push(sid);
        try {
          const svg = zlib.gunzipSync(Buffer.from(String(d.data ?? ""), "base64"));
          const id = `sub-${sid.replace(/[^A-Za-z0-9._-]/g, "_")}`.slice(0, 120);
          const file = path.join(this.incomingDir, `${id}.svg`);
          fs.writeFileSync(file, svg);
          const at = Date.parse(String(d.generatedAt ?? ""));
          entries.push({ id, at: Number.isFinite(at) ? at : Date.now(), path: file, mode: String(d.mode ?? ""), ...(d.prompt ? { prompt: String(d.prompt) } : {}), ...(d.email ? { by: String(d.email) } : {}) });
        } catch {
          // A design that can't be unpacked is marked received too, so it doesn't come back every time.
        }
      }
      queue(entries);
      await this.call("ackGeneratedDesigns", { ids: received }, 30_000);
      total += entries.length;
      if (r.more !== true) break;
    }
    return total;
  }
}
