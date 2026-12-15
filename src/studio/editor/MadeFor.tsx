import { MADE_FOR, madeForLabel, type MadeForId } from "@shared/madeFor";

/** "Made for" picker: one choice shared by the Templates, Elements and Patterns panels. */
export function MadeForPicker({ value, onChange }: { value: MadeForId | null; onChange: (id: MadeForId | null) => void }) {
  return (
    <label className={value ? "mf on" : "mf"}>
      <span className="mf-label">Made for</span>
      <select className="input" value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as MadeForId | null)}>
        <option value="">Everything</option>
        {MADE_FOR.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Shown when a category has nothing yet: says so, and offers the way back. */
export function MadeForEmpty({ id, what, onClear }: { id: MadeForId; what: string; onClear: () => void }) {
  return (
    <div className="mf-empty" role="status">
      <strong>No {what} made for {madeForLabel(id)} yet</strong>
      <p>They appear here once {what} are made for this category.</p>
      <button type="button" className="btn sm" onClick={onClear}>
        Show everything
      </button>
    </div>
  );
}

/** Shown when a library has nothing in it at all. */
export function LibraryEmpty({ title, children }: { title: string; children: string }) {
  return (
    <div className="mf-empty" role="status">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
