import { useState } from "react";
import { ClipboardPaste, Copy, Plus, Trash2 } from "lucide-react";
import type { GarmentProfile, OrderItem } from "@shared/types";
import { createId } from "@shared/ids";
import { emptyOrderItem } from "@shared/orders";
import { Banner, Dialog, EmptyState, useFeedback } from "../kit";
import { plural } from "../../lib/format";
import { parsePastedRows, pasteColumns, rowIsBlank } from "../../lib/orderTools";
import type { OrderDraft } from "./useOrderDraft";

/**
 * The order's rows: one column per print field, then Size and Qty. `sizeChips` shows sizes as a row of chips
 * (the order dialog) instead of a dropdown (the full page); layouts with many sizes keep the dropdown.
 */
export function OrderRowsTable({ d, sizeChips = false, heading = true, footNote }: { d: OrderDraft; sizeChips?: boolean; heading?: boolean; footNote?: React.ReactNode }) {
  const { toast } = useFeedback();
  const [pasteOpen, setPasteOpen] = useState(false);
  const order = d.order!;
  const profile = d.profile;
  const { attrs, sizes } = d;
  const chips = sizeChips && sizes.length > 0 && sizes.length <= 8;

  function addRow() {
    if (!profile) return;
    d.patch({ items: [...order.items, emptyOrderItem(profile)] });
    requestAnimationFrame(() => {
      const rows = document.querySelectorAll<HTMLElement>(".order-rows tbody tr");
      rows[rows.length - 1]?.querySelector<HTMLElement>("input, select")?.focus();
    });
  }

  return (
    <section className="section order-rows">
      {heading ? (
        <div className="section-head">
          <h2>
            Rows <span className="muted num">({order.items.length})</span>
          </h2>
          <div className="btn-row">
            <button className="btn sm" type="button" disabled={!profile} onClick={() => setPasteOpen(true)}>
              <ClipboardPaste aria-hidden="true" /> Paste rows…
            </button>
          </div>
        </div>
      ) : null}
      {order.items.length === 0 ? (
        <EmptyState
          title="No rows yet"
          compact
          actions={
            <>
              <button className="btn primary" type="button" disabled={!profile} onClick={() => profile && d.patch({ items: [emptyOrderItem(profile)] })}>
                <Plus aria-hidden="true" /> Add row
              </button>
              <button className="btn" type="button" disabled={!profile} onClick={() => setPasteOpen(true)}>
                <ClipboardPaste aria-hidden="true" /> Paste from a spreadsheet
              </button>
            </>
          }
        >
          Each row is one garment: a name, a number and a size, for example.
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="row-index">#</th>
                {attrs.map((attr) => (
                  <th key={attr.id}>
                    {attr.displayName || attr.key}
                    {attr.required ? <span aria-hidden="true"> *</span> : null}
                  </th>
                ))}
                <th style={chips ? undefined : { width: 110 }}>Size</th>
                <th style={{ width: 84 }}>Qty</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((row, index) => {
                const sizeErr = d.rowIssue(index, "sizeId");
                const qtyErr = d.rowIssue(index, "quantity");
                return (
                  <tr key={row.id}>
                    <td className="row-index">{index + 1}</td>
                    {attrs.map((attr) => {
                      const err = d.rowIssue(index, attr.key);
                      const value = row.attributeValues[attr.id];
                      const label = `${attr.displayName || attr.key}, row ${index + 1}`;
                      return (
                        <td key={attr.id}>
                          {attr.type === "checkbox" ? (
                            <input type="checkbox" aria-label={label} checked={Boolean(value)} onChange={(e) => d.setAttr(row.id, attr.id, e.target.checked)} />
                          ) : attr.type === "select" ? (
                            <select
                              className={err ? "select invalid" : "select"}
                              aria-label={label}
                              aria-invalid={Boolean(err)}
                              title={err?.message}
                              value={value === null || value === undefined ? "" : String(value)}
                              onChange={(e) => d.setAttr(row.id, attr.id, e.target.value)}
                            >
                              <option value="">—</option>
                              {attr.options.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              className={err ? "input invalid" : "input"}
                              aria-label={label}
                              aria-invalid={Boolean(err)}
                              title={err?.message}
                              inputMode={attr.type === "number" ? "numeric" : undefined}
                              value={value === null || value === undefined ? "" : String(value)}
                              onChange={(e) => d.setAttr(row.id, attr.id, e.target.value)}
                            />
                          )}
                        </td>
                      );
                    })}
                    <td>
                      {chips ? (
                        <div className={sizeErr ? "size-chips invalid" : "size-chips"} role="radiogroup" aria-label={`Size, row ${index + 1}`}>
                          {sizes.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              role="radio"
                              aria-checked={row.sizeId === s.id}
                              className={row.sizeId === s.id ? "size-chip on" : "size-chip"}
                              onClick={() => d.patchRow(row.id, { sizeId: s.id })}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <select
                          className={sizeErr ? "select invalid" : "select"}
                          aria-label={`Size, row ${index + 1}`}
                          aria-invalid={Boolean(sizeErr)}
                          value={row.sizeId}
                          onChange={(e) => d.patchRow(row.id, { sizeId: e.target.value })}
                        >
                          {!sizes.some((s) => s.id === row.sizeId) ? <option value={row.sizeId}>Pick a size</option> : null}
                          {sizes.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td>
                      <input
                        className={qtyErr ? "input num invalid" : "input num"}
                        aria-label={`Quantity, row ${index + 1}`}
                        type="number"
                        min={1}
                        value={row.quantity}
                        onChange={(e) => d.patchRow(row.id, { quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
                      />
                    </td>
                    <td className="actions">
                      <button
                        className="btn sm ghost icon-btn"
                        type="button"
                        aria-label={`Duplicate row ${index + 1}`}
                        title="Duplicate row"
                        onClick={() => {
                          const items = [...order.items];
                          items.splice(index + 1, 0, { ...row, id: createId("row") });
                          d.patch({ items });
                        }}
                      >
                        <Copy aria-hidden="true" />
                      </button>
                      <button
                        className="btn sm ghost icon-btn"
                        type="button"
                        aria-label={`Delete row ${index + 1}`}
                        title="Delete row"
                        onClick={() => {
                          const before = order.items;
                          d.patch({ items: order.items.filter((r) => r.id !== row.id) });
                          if (profile && !rowIsBlank(row, profile)) toast(`Deleted row ${index + 1}.`, { label: "Undo", run: () => d.patch({ items: before }) });
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="table-foot">
            <button className="btn sm" type="button" disabled={!profile} onClick={addRow}>
              <Plus aria-hidden="true" /> Add row
            </button>
            {heading ? null : (
              <button className="btn sm" type="button" disabled={!profile} onClick={() => setPasteOpen(true)}>
                <ClipboardPaste aria-hidden="true" /> Paste rows…
              </button>
            )}
            {footNote ?? <span className="hint">{d.totalPieces} pieces in total</span>}
          </div>
        </div>
      )}
      {pasteOpen && profile ? (
        <PasteDialog
          profile={profile}
          onClose={() => setPasteOpen(false)}
          onAdd={(rows, replace) => {
            const onlyBlank = order.items.length === 1 && rowIsBlank(order.items[0], profile);
            const keep = replace || onlyBlank ? [] : order.items;
            d.patch({ items: [...keep, ...rows] });
            setPasteOpen(false);
            toast(`Added ${plural(rows.length, "row")}.`);
          }}
        />
      ) : null}
    </section>
  );
}

function PasteDialog({ profile, onClose, onAdd }: { profile: GarmentProfile; onClose: () => void; onAdd: (rows: OrderItem[], replace: boolean) => void }) {
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(false);
  const columns = pasteColumns(profile);
  const parsed = text.trim() ? parsePastedRows(text, profile) : { rows: [], problems: [] };

  return (
    <Dialog
      title="Paste rows"
      size="medium"
      onClose={onClose}
      initialFocus="textarea"
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="button" disabled={parsed.rows.length === 0} onClick={() => onAdd(parsed.rows, replace)}>
            Add {parsed.rows.length ? plural(parsed.rows.length, "row") : "rows"}
          </button>
        </>
      }
    >
      <p>Copy rows from Excel or Google Sheets and paste them here, one garment per line. Columns, in this order:</p>
      <div className="token-row">
        {columns.map((c) => (
          <span key={c} className="chip">
            {c}
          </span>
        ))}
      </div>
      <textarea
        className="textarea mono"
        style={{ minHeight: 160 }}
        aria-label="Rows to paste"
        placeholder={columns.join("\t")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {parsed.problems.length ? (
        <Banner tone="warn" title="Some lines need a look">
          <ul>
            {parsed.problems.slice(0, 5).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          Those lines get the first size and can be fixed in the table.
        </Banner>
      ) : null}
      <label className="check-inline">
        <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
        Replace the rows already in the order
      </label>
    </Dialog>
  );
}
