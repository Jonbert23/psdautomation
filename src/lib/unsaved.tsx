import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useNavigate, type To } from "react-router-dom";
import { useFeedback } from "../components/kit";

/**
 * Tracks whether the current editor has unsaved edits, so leaving it
 * (sidebar, Back, Close) asks first instead of silently dropping work.
 */
interface UnsavedApi {
  setDirty: (dirty: boolean) => void;
  confirmLeave: () => Promise<boolean>;
}

const UnsavedContext = createContext<UnsavedApi | null>(null);

export function UnsavedProvider({ children }: { children: ReactNode }) {
  const dirty = useRef(false);
  const { confirm } = useFeedback();

  const setDirty = useCallback((next: boolean) => {
    dirty.current = next;
  }, []);

  const confirmLeave = useCallback(async () => {
    if (!dirty.current) return true;
    const ok = await confirm({
      title: "Leave without saving?",
      body: "You have changes that are not saved yet. If you leave now they are lost.",
      confirmLabel: "Discard changes",
      cancelLabel: "Keep editing",
      danger: true,
    });
    if (ok) dirty.current = false;
    return ok;
  }, [confirm]);

  const value = useMemo(() => ({ setDirty, confirmLeave }), [setDirty, confirmLeave]);
  return <UnsavedContext.Provider value={value}>{children}</UnsavedContext.Provider>;
}

function useUnsavedApi(): UnsavedApi {
  const ctx = useContext(UnsavedContext);
  if (!ctx) throw new Error("UnsavedProvider missing");
  return ctx;
}

/** Register the editor's dirty flag. Clears itself on unmount. */
export function useUnsavedChanges(dirty: boolean) {
  const { setDirty } = useUnsavedApi();
  useEffect(() => {
    setDirty(dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
}

/** navigate() that asks before dropping unsaved edits. */
export function useGuardedNavigate() {
  const navigate = useNavigate();
  const { confirmLeave } = useUnsavedApi();
  return useCallback(
    async (to: To, options?: { replace?: boolean }) => {
      if (await confirmLeave()) navigate(to, options);
    },
    [confirmLeave, navigate],
  );
}
