import type { DragEvent } from "react";
import type { DesignLayer } from "@shared/design";

/**
 * The element being dragged from a side panel onto the canvas (drag-and-drop, as in Canva). An online library item
 * may still be downloading when it is dropped: its maker then returns a promise (null when the download failed).
 */
type Maker = () => DesignLayer | Promise<DesignLayer | null>;
let pending: Maker | null = null;

export const STUDIO_DRAG = "application/x-shuzee-layer";

/** `onStart` runs as the drag begins (an online item starts downloading then, so it is usually ready by the drop). */
export function dragProps(make: Maker, disabled = false, onStart?: () => void) {
  return {
    draggable: !disabled,
    onDragStart: (e: DragEvent) => {
      pending = make;
      onStart?.();
      e.dataTransfer.setData(STUDIO_DRAG, "1");
      e.dataTransfer.effectAllowed = "copy";
    },
    onDragEnd: () => {
      pending = null;
    },
  };
}

export function takeDragged(): DesignLayer | Promise<DesignLayer | null> | null {
  const make = pending;
  pending = null;
  return make ? make() : null;
}
