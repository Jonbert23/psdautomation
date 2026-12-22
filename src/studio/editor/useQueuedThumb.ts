import { type RefObject, useLayoutEffect, useState } from "react";
import { cachedThumb, keepThumb, queueThumb } from "./thumbQueue";

/**
 * Fills a canvas with a drawing made on demand: once it is near the screen it takes its turn in the shared thumbnail
 * queue (nearest first, a few at a time), and the finished drawing is kept, so the same tile shown again is instant.
 * `owner` + `key` name what is drawn; `make` draws it into a new canvas (in a worker where it can).
 */
export function useQueuedThumb(
  ref: RefObject<HTMLCanvasElement | null>,
  owner: unknown,
  key: string,
  make: () => Promise<HTMLCanvasElement>,
  enabled = true,
): { drawn: boolean; instant: boolean } {
  const [state, setState] = useState(() => {
    const hit = enabled && !!cachedThumb(owner, key);
    return { drawn: hit, instant: hit };
  });
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || !enabled) return;
    const paint = (src: HTMLCanvasElement) => {
      canvas.width = src.width;
      canvas.height = src.height;
      canvas.getContext("2d")!.drawImage(src, 0, 0);
    };
    const hit = cachedThumb(owner, key);
    if (hit) {
      paint(hit);
      setState({ drawn: true, instant: true });
      return;
    }
    setState({ drawn: false, instant: false });
    let live = true;
    let finished = false;
    let cancel: (() => void) | null = null;
    const draw = async () => {
      const off = await make();
      keepThumb(owner, key, off);
      if (!live) return;
      paint(off);
      setState({ drawn: true, instant: false });
    };
    const start = () => {
      if (finished || cancel) return;
      cancel = queueThumb(canvas, async () => {
        finished = true;
        io?.disconnect();
        await draw();
        // A font that only started loading for this drawing: draw once more when it arrives.
        if (document.fonts?.status === "loading") document.fonts.ready.then(() => draw());
      });
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              if (entries.some((e) => e.isIntersecting)) start();
              else if (cancel && !finished) {
                // Scrolled past before its turn: give the turn to tiles that are on screen.
                cancel();
                cancel = null;
              }
            },
            { rootMargin: "400px 0px" },
          );
    if (io) io.observe(canvas);
    else start();
    return () => {
      live = false;
      io?.disconnect();
      cancel?.();
    };
  }, [owner, key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
