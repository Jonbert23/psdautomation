import { useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Design } from "@shared/design";
import { createId, nowIso } from "@shared/ids";
import type { ProductionOrder } from "@shared/types";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";
import { Dialog, useFeedback } from "../kit";
import type { ProjectActions } from "./ProjectCard";

/** Open, copy, rename, delete and "use in an order" for project cards, shared by Home and Projects. */
export function useProjectActions({
  designs,
  orders,
  refresh,
  onError,
}: {
  designs: Design[];
  orders: ProductionOrder[];
  refresh: () => Promise<void>;
  onError: (message: string) => void;
}): { actions: ProjectActions; dialogs: ReactNode } {
  const navigate = useNavigate();
  const location = useLocation();
  const { confirm, toast } = useFeedback();
  const [renaming, setRenaming] = useState<Design | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  function uniqueName(base: string) {
    const taken = new Set(designs.map((d) => d.name));
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
  }

  const actions: ProjectActions = {
    open: (d) => navigate(`/designs/${d.id}`),
    copy: async (d) => {
      try {
        const stamp = nowIso();
        await api().designs.save({ ...structuredClone(d), id: createId("dsn"), name: uniqueName(`${d.name} copy`), createdAt: stamp, updatedAt: stamp });
        await refresh();
        toast(`Made a copy of “${d.name}”.`);
      } catch (e) {
        onError((e as Error).message);
      }
    },
    order: (d) => navigate(`/orders/new?layout=${encodeURIComponent(d.profileId)}&design=${encodeURIComponent(d.id)}`, { state: { background: location } }),
    rename: (d) => {
      setName(d.name);
      setRenaming(d);
    },
    remove: async (d) => {
      const used = orders.filter((o) => o.designId === d.id);
      if (used.length) {
        onError(
          `“${d.name}” is used by ${plural(used.length, "order")} (${used
            .slice(0, 3)
            .map((o) => o.name || "Untitled")
            .join(", ")}). Pick another project on ${used.length === 1 ? "it" : "them"} first.`,
        );
        return;
      }
      const ok = await confirm({
        title: `Delete “${d.name}”?`,
        body: <>The project is removed from this PC. Files you already produced with it are not touched.</>,
        confirmLabel: "Delete project",
        danger: true,
      });
      if (!ok) return;
      try {
        await api().designs.delete(d.id);
        await refresh();
        toast(`Deleted “${d.name}”.`);
      } catch (e) {
        onError((e as Error).message);
      }
    },
  };

  async function saveName() {
    if (!renaming) return;
    const next = name.trim();
    if (!next || next === renaming.name) {
      setRenaming(null);
      return;
    }
    setSaving(true);
    try {
      await api().designs.save({ ...renaming, name: next, updatedAt: nowIso() });
      await refresh();
      setRenaming(null);
      toast(`Renamed to “${next}”.`);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const dialogs = renaming ? (
    <Dialog
      title="Rename project"
      onClose={() => setRenaming(null)}
      initialFocus="#project-name"
      footer={
        <>
          <button type="button" className="btn" onClick={() => setRenaming(null)}>
            Cancel
          </button>
          <button type="submit" form="rename-project" className="btn primary" disabled={!name.trim() || saving}>
            {saving ? "Saving…" : "Rename"}
          </button>
        </>
      }
    >
      <form
        id="rename-project"
        onSubmit={(e) => {
          e.preventDefault();
          void saveName();
        }}
      >
        <label className="field-label" htmlFor="project-name">
          Project name
        </label>
        <input id="project-name" className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()} />
      </form>
    </Dialog>
  ) : null;

  return { actions, dialogs };
}
