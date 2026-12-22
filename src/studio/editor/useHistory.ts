import { useCallback, useRef, useState } from "react";
import type { Design } from "@shared/design";

/**
 * Undo history. The undo and redo lists are changed here, never inside a state updater: React may run an updater
 * twice (it does in development), which used to make one Undo jump back two steps.
 */
export function useHistory(initial: Design | null) {
  const [design, setDesign] = useState<Design | null>(initial);
  const current = useRef<Design | null>(initial);
  const past = useRef<Design[]>([]);
  const future = useRef<Design[]>([]);
  const show = useCallback((d: Design | null) => {
    current.current = d;
    setDesign(d);
  }, []);
  const commit = useCallback(
    (next: Design, previous?: Design) => {
      const before = previous ?? current.current;
      if (before && before !== next) {
        past.current = [...past.current.slice(-99), before];
        future.current = [];
      }
      show(next);
    },
    [show],
  );
  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev || !current.current) return;
    future.current.push(current.current);
    show(prev);
  }, [show]);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next || !current.current) return;
    past.current.push(current.current);
    show(next);
  }, [show]);
  return { design, setInitial: show, commit, live: show, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
