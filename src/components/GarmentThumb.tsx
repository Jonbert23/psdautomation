import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Shirt } from "lucide-react";
import type { Design } from "@shared/design";
import type { GarmentProfile } from "@shared/types";
import { layoutPicture, projectPicture } from "../lib/garmentThumb";

/**
 * The garment picture on layout and project cards. It draws once the card scrolls near the screen,
 * shows a quiet placeholder while it draws, and a plain garment icon when the layout has no presets yet.
 */
export function GarmentThumb({
  profile,
  design,
  width = 240,
  height = 150,
  className = "",
  style,
}: {
  profile: GarmentProfile | undefined;
  design?: Design;
  width?: number;
  height?: number;
  className?: string;
  /** Extra inline style, e.g. the `--tile-bg` gradient from `tileGradient`. */
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  const key = profile ? `${profile.id}:${profile.updatedAt}:${design?.id ?? ""}:${design?.updatedAt ?? ""}` : "";
  useEffect(() => {
    if (!near || !profile) return;
    let alive = true;
    setFailed(false);
    const job = design ? projectPicture(profile, design, { w: width, h: height }) : layoutPicture(profile, { w: width, h: height });
    job.then(
      (url) => alive && setSrc(url),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [near, key, width, height]); // eslint-disable-line react-hooks/exhaustive-deps

  const state = src ? "ready" : failed || !profile ? "empty" : "loading";
  return (
    <div ref={ref} className={`garment-thumb ${className}`} data-state={state} aria-hidden="true" style={style}>
      {src ? <img src={src} alt="" draggable={false} /> : state === "empty" ? <Shirt strokeWidth={1.25} /> : null}
    </div>
  );
}
