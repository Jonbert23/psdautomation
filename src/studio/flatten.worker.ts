import { flattenImage, mainColours } from "@shared/flatten";

/** "Flatten shading" and the main-colour reading for Generate › From a photo, off the main thread. */
self.onmessage = (e: MessageEvent<{ id: number; buf: ArrayBuffer; w: number; h: number; flatten: boolean }>) => {
  const { id, buf, w, h, flatten } = e.data;
  try {
    const rgba = new Uint8ClampedArray(buf);
    if (flatten) {
      const f = flattenImage(rgba, w, h);
      (self as unknown as Worker).postMessage({ id, ok: true, buf: f.rgba.buffer, dominant: f.dominant, colors: f.palette.length }, [f.rgba.buffer]);
    } else {
      const colours = mainColours(rgba);
      (self as unknown as Worker).postMessage({ id, ok: true, dominant: colours[0]?.hex ?? "#ffffff", colours });
    }
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (err as Error).message || String(err) });
  }
};
