import { extractDesign } from "@shared/vectorImport/extract";
import { readDesignFile } from "@shared/vectorImport/read";

/** Reads an EPS/SVG design and finds its elements and patterns in the background (big files take a second or two). */
self.onmessage = (e: MessageEvent<{ id: number; name: string; bytes: ArrayBuffer }>) => {
  const { id, name, bytes } = e.data;
  try {
    const extraction = extractDesign(readDesignFile(name, new Uint8Array(bytes)));
    (self as unknown as Worker).postMessage({ id, ok: true, extraction });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (err as Error).message || String(err) });
  }
};
