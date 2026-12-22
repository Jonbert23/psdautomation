import type { DesignLayer } from "@shared/design";
import type { CloudState } from "@shared/libraryCloud";
import { ensureAssets, needsDownload, useCloudLibrary } from "../cloudLibrary";
import { dragProps } from "./dnd";

/**
 * Using online library items in the panels: their artwork downloads on first use (click, drag, apply), once, while the
 * card shows its preview image and a spinner.
 */

const inflight = new Map<string, Promise<string[]>>();

/** Download one asset (shared between a click and a drag of the same card). Resolves with any problems. */
export function fetchAsset(id: string): Promise<string[]> {
  if (!needsDownload(id)) return Promise.resolve([]);
  const running = inflight.get(id);
  if (running) return running;
  const p = ensureAssets([id]).finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

/** Add an item once its artwork is here. `make` must read the item afresh (downloading replaces it in the panels). */
export async function addWhenReady(id: string, make: () => DesignLayer, add: (layer: DesignLayer) => void, notify: (text: string) => void): Promise<void> {
  const problems = await fetchAsset(id);
  if (problems.length) notify(problems[0]);
  else add(make());
}

/** Drag props for a card: the download starts as the drag begins; the drop waits for it. */
export function cloudDragProps(id: string, make: () => DesignLayer, notify: (text: string) => void, disabled = false) {
  return dragProps(
    () => (needsDownload(id) ? fetchAsset(id).then((p) => (p.length ? (notify(p[0]), null) : make())) : make()),
    disabled,
    () => void fetchAsset(id),
  );
}

/** A card's preview: the online preview image until the artwork is on this computer, then the live drawing. */
export function CloudThumb({ id, cloud, size = 64, background, children }: { id: string; cloud?: CloudState; size?: number; background?: string | null; children: React.ReactNode }) {
  const { pending } = useCloudLibrary();
  if (!cloud) return <>{children}</>;
  const busy = pending.has(id);
  if (cloud.ready) return <>{children}</>;
  return (
    <span className="cloud-thumb" style={{ width: size, height: size, background: background ?? undefined }} aria-busy={busy || undefined}>
      {cloud.thumbUrl ? <img src={cloud.thumbUrl} alt="" loading="lazy" decoding="async" draggable={false} ref={(el) => { if (el?.complete) el.classList.add("is-drawn"); }} onLoad={(e) => e.currentTarget.classList.add("is-drawn")} /> : null}
      {busy ? <span className="cloud-spin" aria-hidden="true" /> : null}
    </span>
  );
}
