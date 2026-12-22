import { useLayoutEffect, useRef } from "react";
import type { DesignLayer } from "@shared/design";
import { renderArtwork } from "@shared/render";
import { drawPart } from "./thumbRender";
import { useQueuedThumb } from "./useQueuedThumb";

/**
 * A small preview drawn by the same renderer as the editor and the export, so it can't drift.
 *
 * `lazy` (library lists, which run to hundreds): the tile draws when it comes near the screen, taking its turn in the
 * shared thumbnail queue and drawing in a background worker, then fades in over a soft placeholder; a drawing shown
 * before is kept and appears at once. Without `lazy` (a single live preview) it draws straight away on every change.
 *
 * `aspect`: the width / height of the part the layer's box is measured in. Given it, the element keeps its real
 * proportions in the tile (a long strip stays long, a sliver stays thin) instead of being squeezed into a square.
 */
export function ElementThumb({ layer, background = null, size = 64, lazy = false, aspect }: { layer: DesignLayer; background?: string | null; size?: number; lazy?: boolean; aspect?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  // Thumbnails show the element as large as fits in most of the tile, in its own proportions when they are known.
  const shown: DesignLayer = layer.w === 1 && layer.h === 1 ? layer : ({ ...layer, ...fitBox(aspect ? ((layer.w || 1) / (layer.h || 1)) * aspect : 1), rotation: 0 } as DesignLayer);
  const key = JSON.stringify({ l: { ...shown, id: "" }, background, size, dpr });
  const { drawn, instant } = useQueuedThumb(ref, key, "el", () => drawPart({ background, layers: [shown] }, size, size, dpr, {}), lazy);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || lazy) return;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    renderArtwork(ctx, { background, layers: [shown] }, { w: size, h: size }, { w: size, h: size }, {}, () => undefined);
  }, [key, lazy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lazy) return <canvas ref={ref} className="el-thumb" style={{ width: size, height: size }} aria-hidden="true" />;
  return (
    <span className={`el-thumb-slot${drawn ? " is-drawn" : ""}`} style={{ width: size, height: size, background: background ?? undefined }}>
      <canvas ref={ref} className={`el-thumb${drawn ? (instant ? " is-drawn instant" : " is-drawn") : ""}`} style={{ width: size, height: size }} aria-hidden="true" />
    </span>
  );
}

/** A centred box, at most 80% of the tile each way, of the given width / height ratio. */
export function fitBox(ratio: number) {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const w = r >= 1 ? 0.8 : 0.8 * r;
  const h = r >= 1 ? 0.8 / r : 0.8;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}
