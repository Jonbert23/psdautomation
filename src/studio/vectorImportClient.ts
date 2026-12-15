import type { Extraction } from "@shared/vectorImport/extract";

/** Runs the EPS/SVG reader in a worker; one file at a time is plenty for an admin tool. */
let worker: Worker | null = null;
let next = 1;
const pending = new Map<number, { resolve: (x: Extraction) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./vectorImport.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; extraction?: Extraction; error?: string }>) => {
      const job = pending.get(e.data.id);
      if (!job) return;
      pending.delete(e.data.id);
      if (e.data.ok && e.data.extraction) job.resolve(e.data.extraction);
      else job.reject(new Error(e.data.error || "The file could not be read."));
    };
    worker.onerror = (e) => {
      for (const job of pending.values()) job.reject(new Error(e.message || "The file reader stopped."));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

export function readDesignInBackground(file: File): Promise<Extraction> {
  return file.arrayBuffer().then(
    (bytes) =>
      new Promise<Extraction>((resolve, reject) => {
        const id = next++;
        pending.set(id, { resolve, reject });
        getWorker().postMessage({ id, name: file.name, bytes }, [bytes]);
      }),
  );
}
