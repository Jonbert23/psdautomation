import { Copy, Plus, Puzzle, Sparkles, Trash2 } from "lucide-react";
import type { GarmentPart, GarmentProfile } from "@shared/types";
import { starterParts } from "@shared/starters";
import { newPart } from "../../lib/profileFactories";
import { plural } from "../../lib/format";
import { ReorderHandle, useRowReorder } from "../../components/ReorderHandle";
import { EmptyState, HeaderHelp, useFeedback } from "../../components/kit";

export function PartsStep({
  profile,
  onChange,
}: {
  profile: GarmentProfile;
  onChange: (patch: Partial<GarmentProfile>) => void;
}) {
  const { confirm, toast } = useFeedback();
  const parts = [...profile.parts].sort((a, b) => a.sortOrder - b.sortOrder);
  const reorder = useRowReorder(parts, (next: GarmentPart[]) => setParts(next));
  const hasStarter = parts.some((p) => p.photoshopLayer === "front");

  function setParts(next: GarmentPart[]) {
    onChange({ parts: next.map((p, i) => ({ ...p, sortOrder: i })) });
  }

  function patchPart(id: string, patch: Partial<GarmentPart>) {
    setParts(parts.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function add() {
    setParts([...parts, newPart(parts.length)]);
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>("[data-part-name]");
      inputs[inputs.length - 1]?.focus();
    });
  }

  async function remove(part: GarmentPart) {
    const presets = profile.presetAssignments.filter((a) => a.partId === part.id && a.filePath.trim()).length;
    const fields = profile.attributes.filter((a) => a.mapping?.partId === part.id).length;
    if (presets > 0 || fields > 0) {
      const ok = await confirm({
        title: `Delete “${part.name || "this part"}”?`,
        body: [
          presets > 0 ? `${plural(presets, "PNG preset")} attached to it will be removed.` : "",
          fields > 0 ? `${plural(fields, "field")} will no longer be tied to a part.` : "",
        ]
          .filter(Boolean)
          .join(" "),
        confirmLabel: "Delete part",
        danger: true,
      });
      if (!ok) return;
    }
    const before = { parts: profile.parts, presetAssignments: profile.presetAssignments, attributes: profile.attributes };
    onChange({
      parts: parts.filter((p) => p.id !== part.id).map((p, i) => ({ ...p, sortOrder: i })),
      presetAssignments: profile.presetAssignments.filter((a) => a.partId !== part.id),
      attributes: profile.attributes.map((attr) =>
        attr.mapping?.partId === part.id ? { ...attr, mapping: { ...attr.mapping, partId: undefined } } : attr,
      ),
    });
    toast(`Deleted part “${part.name || "Untitled"}”.`, { label: "Undo", run: () => onChange(before) });
  }

  function duplicate(part: GarmentPart) {
    const copy: GarmentPart = { ...part, id: newPart(parts.length).id, name: `${part.name || "Part"} copy` };
    const index = parts.findIndex((p) => p.id === part.id);
    const next = [...parts];
    next.splice(index + 1, 0, copy);
    setParts(next);
  }

  const missingLayer = (p: GarmentPart) => p.enabled && !p.photoshopLayer.trim();

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={add}>
          <Plus aria-hidden="true" /> Add part
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => setParts([...parts, ...starterParts(parts.length)])}
          disabled={hasStarter}
          title={hasStarter ? "The T-shirt parts are already in this layout" : undefined}
        >
          <Sparkles aria-hidden="true" /> Add T-shirt parts
        </button>
        <span className="spacer" />
        <span className="hint">Parts are stretched to fill their PNG preset.</span>
      </div>
      {parts.length === 0 ? (
        <EmptyState
          icon={Puzzle}
          title="No parts yet"
          actions={
            <>
              <button className="btn primary" type="button" onClick={add}>
                <Plus aria-hidden="true" /> Add part
              </button>
              <button className="btn" type="button" onClick={() => setParts(starterParts(0))}>
                <Sparkles aria-hidden="true" /> Add T-shirt parts
              </button>
            </>
          }
        >
          A T-shirt usually has a front, a back and two sleeves. Start with those, or add your own.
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
                <th>Part name</th>
                <th>
                  Photoshop layer
                  <HeaderHelp text="The exact layer or group name in your design file, for example: front" />
                </th>
                <th className="center">
                  Required
                  <HeaderHelp text="A run stops with an error if a required part or its preset is missing." />
                </th>
                <th className="center">
                  In use
                  <HeaderHelp text="Turn off to skip this part without deleting it." />
                </th>
                <th className="center">
                  Clip to shape
                  <HeaderHelp text="Masks the design to the PNG preset's shape, so nothing prints outside the cut line." />
                </th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part, index) => {
                const label = part.name || `part ${index + 1}`;
                return (
                  <tr key={part.id} {...reorder.rowProps(index)}>
                    <td>
                      <ReorderHandle label={`Move ${label}`} {...reorder.handleProps(index)} />
                    </td>
                    <td>
                      <input
                        data-part-name
                        className="input"
                        aria-label={`Name of part ${index + 1}`}
                        value={part.name}
                        placeholder="Front"
                        onChange={(e) => patchPart(part.id, { name: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        className={missingLayer(part) ? "input mono invalid" : "input mono"}
                        aria-label={`Photoshop layer for ${label}`}
                        aria-invalid={missingLayer(part)}
                        value={part.photoshopLayer}
                        placeholder="front"
                        onChange={(e) => patchPart(part.id, { photoshopLayer: e.target.value })}
                      />
                    </td>
                    <td className="center">
                      <input
                        type="checkbox"
                        aria-label={`${label} is required`}
                        checked={part.required}
                        onChange={(e) => patchPart(part.id, { required: e.target.checked })}
                      />
                    </td>
                    <td className="center">
                      <input
                        type="checkbox"
                        aria-label={`${label} is in use`}
                        checked={part.enabled}
                        onChange={(e) => patchPart(part.id, { enabled: e.target.checked })}
                      />
                    </td>
                    <td className="center">
                      <input
                        type="checkbox"
                        aria-label={`Clip ${label} to its preset shape`}
                        checked={part.clippingMask}
                        onChange={(e) => patchPart(part.id, { clippingMask: e.target.checked })}
                      />
                    </td>
                    <td className="actions">
                      <button className="btn sm ghost icon-btn" type="button" aria-label={`Duplicate ${label}`} title="Duplicate" onClick={() => duplicate(part)}>
                        <Copy aria-hidden="true" />
                      </button>
                      <button className="btn sm ghost icon-btn danger" type="button" aria-label={`Delete ${label}`} title="Delete" onClick={() => void remove(part)}>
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
      {parts.some(missingLayer) ? (
        <p className="field-error" style={{ marginTop: 8 }}>
          Every part that is in use needs its Photoshop layer name.
        </p>
      ) : parts.length > 0 && !parts.some((p) => p.enabled && p.required) ? (
        <p className="hint" style={{ marginTop: 8 }}>
          Mark at least one part as required. That is how SHUZEE knows the layout is complete.
        </p>
      ) : null}
    </>
  );
}
