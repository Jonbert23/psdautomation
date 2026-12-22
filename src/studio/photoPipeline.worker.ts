import { runPhotoPipeline, type PipelineJob } from "./photoPipelineCore";

/** "From a photo" after the server: colour snap and Pen fit, off the main thread. */
self.onmessage = (e: MessageEvent<PipelineJob & { id: number }>) => {
  const { id } = e.data;
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
  try {
    const out = runPhotoPipeline(e.data, (step) => post({ id, step }));
    post({ id, ok: true, ...out });
  } catch (err) {
    post({ id, ok: false, error: (err as Error).message || String(err) });
  }
};
