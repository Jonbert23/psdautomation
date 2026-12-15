import { useState } from "react";
import { profileCategoryIds } from "@shared/defaults";
import type { Category, GarmentProfile } from "@shared/types";

export function IdentityStep({
  profile,
  categories,
  onChange,
}: {
  profile: GarmentProfile;
  categories: Category[];
  onChange: (patch: Partial<GarmentProfile>) => void;
}) {
  const selected = profileCategoryIds(profile);
  const [touched, setTouched] = useState(false);
  const [lastBlocked, setLastBlocked] = useState(false);
  const nameMissing = touched && !profile.name.trim();

  const toggle = (id: string, checked: boolean) => {
    const next = checked ? [...selected, id] : selected.filter((item) => item !== id);
    const unique = [...new Set(next)];
    if (!unique.length) {
      setLastBlocked(true);
      return;
    }
    setLastBlocked(false);
    const ordered = categories.map((category) => category.id).filter((item) => unique.includes(item));
    const ids = [...ordered, ...unique.filter((item) => !ordered.includes(item))];
    onChange({ categoryIds: ids, categoryId: ids[0] });
  };

  return (
    <section className="card">
      <div className="card-body form-grid">
        <div className="field span-2">
          <label htmlFor="layout-name">Layout name</label>
          <input
            id="layout-name"
            className={nameMissing ? "input invalid" : "input"}
            value={profile.name}
            placeholder="e.g. Round-neck jersey"
            aria-invalid={nameMissing}
            aria-describedby="layout-name-hint"
            onBlur={() => setTouched(true)}
            onChange={(e) => onChange({ name: e.target.value })}
            autoFocus={!profile.name}
          />
          {nameMissing ? (
            <span id="layout-name-hint" className="field-error">
              Give the layout a name so you can find it when you start an order.
            </span>
          ) : (
            <span id="layout-name-hint" className="hint">
              Shown in the layout list and when you start an order.
            </span>
          )}
        </div>
        <fieldset className="field span-2" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="field-label" style={{ marginBottom: 6 }}>
            Categories
          </legend>
          <div className="check-list">
            {categories.map((c) => (
              <label key={c.id} className="check-chip">
                <input type="checkbox" checked={selected.includes(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
                {c.name}
              </label>
            ))}
          </div>
          {lastBlocked ? (
            <span className="field-error" role="status">
              A layout needs at least one category. Pick another one first, then remove this one.
            </span>
          ) : (
            <span className="hint">Used to filter layouts and orders. Add new categories in Settings.</span>
          )}
        </fieldset>
        <div className="field span-2">
          <label htmlFor="layout-description">
            Notes <span className="optional">(optional)</span>
          </label>
          <textarea
            id="layout-description"
            className="textarea"
            value={profile.description}
            placeholder="Anything your team should know, like the fabric or the print method."
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </div>
      </div>
    </section>
  );
}
