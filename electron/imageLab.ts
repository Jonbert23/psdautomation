import fs from "node:fs";
import path from "node:path";

/**
 * Developer-only: runs OpenAI image lab jobs through the signed-in admin's session (the OpenAI key stays on the
 * server), saves each result next to the jobs file, then the app quits. Started with SHUZEE_LAB=<folder>, which
 * holds jobs.json: [{ id, path, body }]. A body value "file:/abs/pic.png" is sent as that picture's data URL.
 */
export async function runImageLab(dir: string, call: (name: string, data: Record<string, unknown>, timeoutMs: number) => Promise<Record<string, unknown>>, fetchUrl: (url: string) => Promise<Response>): Promise<void> {
  const jobs = JSON.parse(fs.readFileSync(path.join(dir, "jobs.json"), "utf8")) as { id: string; path?: string; body?: Record<string, unknown>; fn?: string; data?: Record<string, unknown> }[];
  const log: unknown[] = [];
  const inline = (v: unknown): unknown => {
    if (typeof v === "string" && v.startsWith("file:")) {
      const file = v.slice(5);
      const ext = path.extname(file).toLowerCase();
      const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
      return `data:${type};base64,${fs.readFileSync(file).toString("base64")}`;
    }
    return v;
  };
  const run = async (job: (typeof jobs)[number]) => {
    const started = Date.now();
    const inlineAll = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, inline(v)]));
    try {
      // A job either calls the lab (path + body) or any app function (fn + data), e.g. generateDesign.
      const out = job.fn ? await call(job.fn, inlineAll(job.data ?? {}), 240_000) : await call("imageLab", { path: job.path, body: inlineAll(job.body ?? {}) }, 240_000);
      // The lab answers with OpenAI's own JSON (pictures as base64); generateDesign answers with data URLs.
      const result = (out.result ?? {}) as { data?: { b64_json?: string; url?: string }[]; usage?: unknown };
      const images = Array.isArray(out.images) ? (out.images as { url?: string }[]) : [];
      const pics: { bytes: Buffer; ext: string }[] = [];
      const extOf = (b: Buffer) => (b.subarray(0, 64).toString("utf8").includes("<svg") || b.subarray(0, 5).toString() === "<?xml" ? "svg" : b[0] === 0x89 ? "png" : b.subarray(8, 12).toString() === "WEBP" ? "webp" : "jpg");
      for (const d of result.data ?? []) {
        if (d.b64_json) {
          const bytes = Buffer.from(d.b64_json, "base64");
          pics.push({ bytes, ext: extOf(bytes) });
        }
      }
      for (const url of [...(result.data ?? []).map((d) => d.url), ...images.map((i) => i.url)].filter((u): u is string => !!u)) {
        const m = /^data:[^;]+;base64,(.*)$/s.exec(url);
        const bytes = m ? Buffer.from(m[1], "base64") : Buffer.from(await (await fetchUrl(url)).arrayBuffer());
        pics.push({ bytes, ext: extOf(bytes) });
      }
      const files: string[] = [];
      for (const [i, pic] of pics.entries()) {
        const file = path.join(dir, `${job.id}-${i}.${pic.ext}`);
        fs.writeFileSync(file, pic.bytes);
        files.push(file);
      }
      log.push({ id: job.id, ok: out.ok, message: out.message, mils: out.mils, usage: result.usage, files, seconds: (Date.now() - started) / 1000 });
    } catch (error) {
      log.push({ id: job.id, ok: false, message: String((error as Error)?.message || error) });
    }
    fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify(log, null, 2));
  };
  const queue = [...jobs];
  await Promise.all([0, 1, 2].map(async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await run(job);
  }));
}
