import { Fragment } from "react";
import { Plus, Sparkles, TextCursorInput, Trash2 } from "lucide-react";
import type { AttributeDefinition, AttributeType, GarmentProfile } from "@shared/types";
import { starterFields } from "@shared/starters";
import { enabledPartsSorted } from "@shared/layout";
import { TEXT_FIELD_TYPES } from "@shared/templateSpec";
import { newAttribute, slugKey } from "../../lib/profileFactories";
import { ReorderHandle, useRowReorder } from "../../components/ReorderHandle";
import { EmptyState, HeaderHelp, useFeedback } from "../../components/kit";

const TYPES: { id: AttributeType; label: string }[] = [
  { id: "text", label: "Text" },
  { id: "number", label: "Number" },
  { id: "select", label: "List of options" },
  { id: "color", label: "Colour" },
  { id: "image", label: "Image" },
  { id: "checkbox", label: "Yes / no" },
];

export function FieldsStep({
  profile,
  onChange,
}: {
  profile: GarmentProfile;
  onChange: (patch: Partial<GarmentProfile>) => void;
}) {
  const { toast } = useFeedback();
  const attrs = [...profile.attributes].sort((a, b) => a.sortOrder - b.sortOrder);
  const parts = enabledPartsSorted(profile.parts);
  const reorder = useRowReorder(attrs, (next: AttributeDefinition[]) => setAttrs(next));
  const hasStarter = attrs.some((a) => a.key === "name");

  function setAttrs(next: AttributeDefinition[]) {
    onChange({ attributes: next.map((a, i) => ({ ...a, sortOrder: i })) });
  }

  function patch(id: string, next: Partial<AttributeDefinition>) {
    setAttrs(attrs.map((a) => (a.id === id ? { ...a, ...next } : a)));
  }

  function patchMapping(attr: AttributeDefinition, next: Partial<NonNullable<AttributeDefinition["mapping"]>>) {
    patch(attr.id, {
      mapping: {
        layerName: attr.mapping?.layerName ?? "",
        layerKind: attr.mapping?.layerKind ?? "text",
        partId: attr.mapping?.partId,
        ...next,
      },
    });
  }

  function setType(attr: AttributeDefinition, type: AttributeType) {
    patch(attr.id, {
      type,
      options: type === "select" ? (attr.options.length ? attr.options : [{ value: "option_1", label: "Option 1" }]) : attr.options,
      mapping: {
        layerName: attr.mapping?.layerName ?? "",
        layerKind: TEXT_FIELD_TYPES.has(type)
          ? "text"
          : type === "image"
            ? "smartObject"
            : type === "checkbox"
              ? "group"
              : (attr.mapping?.layerKind ?? "auto"),
        partId: attr.mapping?.partId,
      },
    });
  }

  function add() {
    setAttrs([...attrs, newAttribute(attrs.length)]);
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>("[data-field-name]");
      inputs[inputs.length - 1]?.focus();
    });
  }

  function remove(attr: AttributeDefinition) {
    const before = profile.attributes;
    setAttrs(attrs.filter((a) => a.id !== attr.id));
    toast(`Deleted field “${attr.displayName || attr.key}”.`, { label: "Undo", run: () => onChange({ attributes: before }) });
  }

  const dupKeys = new Set(attrs.map((a) => a.key).filter((k, i, all) => k && all.indexOf(k) !== i));

  return (
    <>
      <details className="disclosure">
        <summary>How fields reach Photoshop</summary>
        <div>
          <dl className="help-list">
            <div>
              <dt>Text and number</dt>
              <dd>Replace the text of the layer you name, for example a layer called <code>surname</code>.</dd>
            </div>
            <div>
              <dt>Part</dt>
              <dd>Tells SHUZEE which panel the text belongs to, so it is printed on the right piece.</dd>
            </div>
            <div>
              <dt>Image and yes / no</dt>
              <dd>Are kept with the order for your records. They are not printed as text.</dd>
            </div>
            <div>
              <dt>Token</dt>
              <dd>
                Use it in the order's file name pattern, like <code>{"{order}_{name}"}</code>.
              </dd>
            </div>
          </dl>
        </div>
      </details>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={add}>
          <Plus aria-hidden="true" /> Add field
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => setAttrs([...attrs, ...starterFields(attrs.length, profile.parts)])}
          disabled={hasStarter}
        >
          <Sparkles aria-hidden="true" /> Add name and number
        </button>
      </div>
      {attrs.length === 0 ? (
        <EmptyState
          icon={TextCursorInput}
          title="No fields yet (optional)"
          actions={
            <button className="btn primary" type="button" onClick={() => setAttrs(starterFields(0, profile.parts))}>
              <Sparkles aria-hidden="true" /> Add name and number
            </button>
          }
        >
          Skip this step if every garment in an order looks the same and only the size changes.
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
                <th>Field name</th>
                <th style={{ width: 150 }}>Type</th>
                <th style={{ width: 160 }}>Part</th>
                <th>
                  Photoshop layer
                  <HeaderHelp text="The text layer this field replaces, for example: surname" />
                </th>
                <th style={{ width: 130 }}>
                  Token
                  <HeaderHelp text="Use {token} in the order's file name pattern." />
                </th>
                <th className="center">Required</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {attrs.map((attr, index) => {
                const label = attr.displayName || `field ${index + 1}`;
                const printed = TEXT_FIELD_TYPES.has(attr.type);
                return (
                  <Fragment key={attr.id}>
                    <tr {...reorder.rowProps(index)}>
                      <td>
                        <ReorderHandle label={`Move ${label}`} {...reorder.handleProps(index)} />
                      </td>
                      <td>
                        <input
                          data-field-name
                          className="input"
                          aria-label={`Name of field ${index + 1}`}
                          value={attr.displayName}
                          placeholder="Player name"
                          onChange={(e) => {
                            const displayName = e.target.value;
                            const key = !attr.key || attr.key.startsWith("field_") ? slugKey(displayName) : attr.key;
                            patch(attr.id, { displayName, key });
                          }}
                        />
                      </td>
                      <td>
                        <select className="select" aria-label={`Type of ${label}`} value={attr.type} onChange={(e) => setType(attr, e.target.value as AttributeType)}>
                          {TYPES.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="select"
                          aria-label={`Part for ${label}`}
                          value={attr.mapping?.partId ?? ""}
                          onChange={(e) => patchMapping(attr, { partId: e.target.value || undefined })}
                        >
                          <option value="">No part</option>
                          {parts.map((part) => (
                            <option key={part.id} value={part.id}>
                              {part.name || part.photoshopLayer || "Untitled part"}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {printed ? (
                          <input
                            className="input mono"
                            aria-label={`Photoshop layer for ${label}`}
                            value={attr.mapping?.layerName ?? ""}
                            placeholder="surname"
                            onChange={(e) => patchMapping(attr, { layerName: e.target.value })}
                          />
                        ) : (
                          <span className="hint">Not printed</span>
                        )}
                      </td>
                      <td>
                        <input
                          className={dupKeys.has(attr.key) ? "input mono invalid" : "input mono"}
                          aria-label={`Token for ${label}`}
                          aria-invalid={dupKeys.has(attr.key)}
                          value={attr.key}
                          onChange={(e) => patch(attr.id, { key: slugKey(e.target.value) })}
                        />
                      </td>
                      <td className="center">
                        <input
                          type="checkbox"
                          aria-label={`${label} is required on every row`}
                          checked={attr.required}
                          onChange={(e) => patch(attr.id, { required: e.target.checked })}
                        />
                      </td>
                      <td className="actions">
                        <button className="btn sm ghost icon-btn danger" type="button" aria-label={`Delete ${label}`} title="Delete" onClick={() => remove(attr)}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                    {attr.type === "select" ? (
                      <tr>
                        <td />
                        <td colSpan={7}>
                          <div className="field">
                            <label htmlFor={`options-${attr.id}`} className="hint">
                              Options for {label}, separated by commas
                            </label>
                            <input
                              id={`options-${attr.id}`}
                              className="input"
                              value={attr.options.map((o) => o.label).join(", ")}
                              placeholder="Home, Away, Third"
                              onChange={(e) =>
                                patch(attr.id, {
                                  options: e.target.value
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean)
                                    .map((optionLabel) => ({ value: slugKey(optionLabel), label: optionLabel })),
                                })
                              }
                            />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {dupKeys.size > 0 ? (
        <p className="field-error" style={{ marginTop: 8 }}>
          Two fields share a token. Each token must be unique.
        </p>
      ) : null}
    </>
  );
}
