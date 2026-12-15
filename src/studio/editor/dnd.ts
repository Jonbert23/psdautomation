import type { DragEvent } from "react";
import type { DesignLayer } from "@shared/design";

/** The element being dragged from a side panel onto the canvas (drag-and-drop, as in Canva). */
let pending: (() => DesignLayer) | null = null;

export const STUDIO_DRAG = "application/x-shuzee-layer";

export function dragProps(make: () => DesignLayer, disabled = false) {
  return {
    draggable: !disabled,
    onDragStart: (e: DragEvent) => {
      pending = make;
      e.dataTransfer.setData(STUDIO_DRAG, "1");
      e.dataTransfer.effectAllowed = "copy";
    },
    onDragEnd: () => {
      pending = null;
    },
  };
}

export function takeDragged(): DesignLayer | null {
  const make = pending;
  pending = null;
  return make ? make() : null;
}
