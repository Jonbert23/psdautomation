import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { GripVertical } from "lucide-react";
import { reorderItem } from "../lib/profileFactories";

/** Row reordering by mouse drag or keyboard (focus the handle, then ↑ / ↓). */
export function useRowReorder<T>(items: T[], commit: (next: T[]) => void) {
  const dragIndex = useRef<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");

  function handleProps(index: number) {
    return {
      draggable: true,
      onDragStart: (event: DragEvent<HTMLButtonElement>) => {
        dragIndex.current = index;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
      },
      onDragEnd: () => {
        dragIndex.current = null;
        setOverIndex(null);
      },
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        const to = index + (event.key === "ArrowUp" ? -1 : 1);
        if (to < 0 || to >= items.length) return;
        commit(reorderItem(items, index, to));
        setAnnounce(`Moved to position ${to + 1} of ${items.length}`);
        const handle = event.currentTarget;
        const table = handle.closest("tbody");
        requestAnimationFrame(() => table?.querySelectorAll<HTMLElement>(".drag-handle")[to]?.focus());
      },
    };
  }

  function rowProps(index: number) {
    return {
      className: overIndex === index ? "reorder-target" : undefined,
      onDragOver: (event: DragEvent<HTMLTableRowElement>) => {
        if (dragIndex.current === null) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (overIndex !== index) setOverIndex(index);
      },
      onDrop: (event: DragEvent<HTMLTableRowElement>) => {
        event.preventDefault();
        const from = dragIndex.current;
        dragIndex.current = null;
        setOverIndex(null);
        if (from === null || from === index) return;
        commit(reorderItem(items, from, index));
      },
    };
  }

  const liveRegion = (
    <span className="sr-only" aria-live="polite">
      {announce}
    </span>
  );

  return { handleProps, rowProps, liveRegion };
}

export function ReorderHandle({
  label,
  ...props
}: {
  label: string;
  draggable: boolean;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" className="drag-handle" aria-label={`${label}. Use up and down arrow keys to move.`} title="Drag, or focus and press ↑ ↓" {...props}>
      <GripVertical aria-hidden="true" />
    </button>
  );
}
