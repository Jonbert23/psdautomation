import { Copy, Plus, Ruler, Sparkles, Trash2 } from "lucide-react";
import type { GarmentProfile, SizeDefinition } from "@shared/types";
import { STARTER_SIZE_LABELS } from "@shared/starters";
import { createId } from "@shared/ids";
import { newSize } from "../../lib/profileFactories";
import { plural } from "../../lib/format";
import { ReorderHandle, useRowReorder } from "../../components/ReorderHandle";
import { EmptyState, HeaderHelp, useFeedback } from "../../components/kit";

export function SizesStep({
  profile,
  onChange,
}: {
  profile: GarmentProfile;
  onChange: (patch: Partial<GarmentProfile>) => void;
}) {
  const { confirm, toast } = useFeedback();
  const sizes = [...profile.sizes].sort((a, b) => a.sortOrder - b.sortOrder);
  const reorder = useRowReorder(sizes, (next: SizeDefinition[]) => setSizes(next));

  function setSizes(next: SizeDefinition[], assignments = profile.presetAssignments) {
    onChange({ sizes: next.map((s, i) => ({ ...s, sortOrder: i })), presetAssignments: assignments });
  }

  function patchSize(id: string, patch: Partial<SizeDefinition>) {
    setSizes(sizes.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function add() {
    setSizes([...sizes, newSize(sizes.length)]);
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>("[data-size-label]");
      inputs[inputs.length - 1]?.focus();
    });
  }

  const missingStarter = STARTER_SIZE_LABELS.filter((label) => !sizes.some((s) => s.label.toUpperCase() === label));

  function insertStarterSizes() {
    setSizes([...sizes, ...missingStarter.map((label, i) => newSize(sizes.length + i, label))]);
  }

  function duplicate(size: SizeDefinition) {
    const id = createId("size");
    const copy: SizeDefinition = { ...size, id, label: `${size.label || "Size"} copy`, partDimensions: { ...size.partDimensions } };
    const extra = profile.presetAssignments.filter((a) => a.sizeId === size.id).map((a) => ({ ...a, sizeId: id }));
    const index = sizes.findIndex((s) => s.id === size.id);
    const next = [...sizes];
    next.splice(index + 1, 0, copy);
    setSizes(next, [...profile.presetAssignments, ...extra]);
  }

  async function remove(size: SizeDefinition) {
    const presets = profile.presetAssignments.filter((a) => a.sizeId === size.id && a.filePath.trim()).length;
    if (presets > 0) {
      const ok = await confirm({
        title: `Delete size “${size.label || "Untitled"}”?`,
        body: `${plural(presets, "PNG preset")} attached to this size will be removed. To hide it from new orders instead, turn it off.`,
        confirmLabel: "Delete size",
        danger: true,
      });
      if (!ok) return;
    }
    const before = { sizes: profile.sizes, presetAssignments: profile.presetAssignments };
    setSizes(
      sizes.filter((s) => s.id !== size.id),
      profile.presetAssignments.filter((a) => a.sizeId !== size.id),
    );
    toast(`Deleted size “${size.label || "Untitled"}”.`, { label: "Undo", run: () => onChange(before) });
  }

  const dupes = new Set(
    sizes.map((s) => s.label.trim().toUpperCase()).filter((l, i, all) => l && all.indexOf(l) !== i),
  );

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={add}>
          <Plus aria-hidden="true" /> Add size
        </button>
        <button className="btn" type="button" onClick={insertStarterSizes} disabled={missingStarter.length === 0}>
          <Sparkles aria-hidden="true" /> Add XS to 3XL
        </button>
      </div>
      {sizes.length === 0 ? (
        <EmptyState
          icon={Ruler}
          title="No sizes yet"
          actions={
            <>
              <button className="btn primary" type="button" onClick={insertStarterSizes}>
                <Sparkles aria-hidden="true" /> Add XS to 3XL
              </button>
              <button className="btn" type="button" onClick={add}>
                <Plus aria-hidden="true" /> Add one size
              </button>
            </>
          }
        >
          Add the standard adult sizes in one click, or type your own, like kids' sizes or numbered sizes.
        </EmptyState>
      ) : (
        <div className="table-wrap">
          {reorder.liveRegion}
          <table>
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <span className="sr-only">Order</span>
                </th>
                <th style={{ width: 160 }}>Label</th>
                <th>
                  Note <span className="muted">(optional)</span>
                </th>
                <th className="center">
                  In use
                  <HeaderHelp text="Sizes that are off do not appear on new orders and need no presets." />
                </th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sizes.map((size, index) => {
                const label = size.label || `size ${index + 1}`;
                const dupe = dupes.has(size.label.trim().toUpperCase());
                return (
                  <tr key={size.id} {...reorder.rowProps(index)}>
                    <td>
                      <ReorderHandle label={`Move ${label}`} {...reorder.handleProps(index)} />
                    </td>
                    <td>
                      <input
                        data-size-label
                        className={dupe || !size.label.trim() ? "input invalid" : "input"}
                        aria-label={`Label of size ${index + 1}`}
                        aria-invalid={dupe}
                        title={dupe ? "Two sizes have the same label" : undefined}
                        value={size.label}
                        placeholder="L"
                        onChange={(e) => patchSize(size.id, { label: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        className="input"
                        aria-label={`Note for ${label}`}
                        value={size.description}
                        placeholder="e.g. chest 52 cm"
                        onChange={(e) => patchSize(size.id, { description: e.target.value })}
                      />
                    </td>
                    <td className="center">
                      <input
                        type="checkbox"
                        aria-label={`${label} is in use`}
                        checked={size.enabled}
                        onChange={(e) => patchSize(size.id, { enabled: e.target.checked })}
                      />
                    </td>
                    <td className="actions">
                      <button className="btn sm ghost icon-btn" type="button" aria-label={`Duplicate ${label}`} title="Duplicate with its presets" onClick={() => duplicate(size)}>
                        <Copy aria-hidden="true" />
                      </button>
                      <button className="btn sm ghost icon-btn danger" type="button" aria-label={`Delete ${label}`} title="Delete" onClick={() => void remove(size)}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {dupes.size > 0 ? (
        <p className="field-error" style={{ marginTop: 8 }}>
          Two or more sizes share a label. Give each size its own label.
        </p>
      ) : null}
    </>
  );
}
