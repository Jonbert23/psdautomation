import { useEffect, useRef, useState } from "react";
import type { DesignLayer } from "@shared/design";
import { renderArtwork } from "@shared/render";

/**
 * A small preview drawn by the same renderer as the editor and the export, so it can't drift.
 * `lazy` waits until the tile scrolls into view (the pattern library has hundreds).
 */
/**
 * `aspect`: the width / height of the part the layer's box is measured in. Given it, the element keeps its real
 * proportions in the tile (a long strip stays long, a sliver stays thin) instead of being squeezed into a square.
 */
export function ElementThumb({ layer, background = null, size = 64, lazy = false, aspect }: { layer: DesignLayer; background?: string | null; size?: number; lazy?: boolean; aspect?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(!lazy || typeof IntersectionObserver === "undefined");
  const key = JSON.stringify({ ...layer, id: "" });
  useEffect(() => {
    if (visible || !ref.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !visible) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    // Thumbnails show the element as large as fits in most of the tile, in its own proportions when they are known.
    const shown = layer.w === 1 && layer.h === 1 ? layer : { ...layer, ...fitBox(aspect ? ((layer.w || 1) / (layer.h || 1)) * aspect : 1), rotation: 0 };
    renderArtwork(ctx, { background, layers: [shown] }, { w: size, h: size }, { w: size, h: size }, {}, () => undefined);
  }, [key, background, size, visible, aspect]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="el-thumb" style={{ width: size, height: size, background: visible ? undefined : (background ?? undefined) }} aria-hidden="true" />;
}

/** A centred box, at most 80% of the tile each way, of the given width / height ratio. */
export function fitBox(ratio: number) {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const w = r >= 1 ? 0.8 : 0.8 * r;
  const h = r >= 1 ? 0.8 / r : 0.8;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}
