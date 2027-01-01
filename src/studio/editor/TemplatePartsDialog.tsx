import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";

export interface TemplatePartOption {
  id: string;
  name: string;
}

/**
 * Asked after picking a template (or applying a design traced from a photo): which parts it goes on. Each tile
 * shows the part's real shape: picked parts preview the artwork, the others show the design they keep, so the result
 * is visible before applying.
 */
export function TemplatePartsDialog({
  name,
  pickedLabel = "Gets the template",
  parts,
  initial,
  drawPreview,
  onApply,
  onClose,
}: {
  /** The template's (or design's) name, for the title. */
  name: string;
  /** What a picked tile says. */
  pickedLabel?: string;
  parts: TemplatePartOption[];
  initial: string[];
  /** Draws one part into a canvas: with the artwork, or as it is now (`picked`: every part chosen so far). */
  drawPreview: (canvas: HTMLCanvasElement, partId: string, withTemplate: boolean, picked: string[]) => void;
  onApply: (partIds: string[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initial.length ? initial : parts.map((p) => p.id)));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>(".tpp-tile")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const n = picked.size;
  const all = n === parts.length;
  const ids = parts.map((p) => p.id).filter((id) => picked.has(id));
  return (
    <div className="cv-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="cv-dialog tpp" role="dialog" aria-modal="true" aria-labelledby="tpp-title">
        <header>
          <h2 id="tpp-title">Apply “{name}”</h2>
          <button type="button" className="cv-tool" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        <p className="tpp-lead">Choose the parts it goes on. The others keep their design.</p>
        <div className="tpp-grid" role="group" aria-label="Parts">
          {parts.map((p) => {
            const on = picked.has(p.id);
            return (
              <button key={p.id} type="button" role="checkbox" aria-checked={on} className={on ? "tpp-tile on" : "tpp-tile"} onClick={() => toggle(p.id)}>
                <PartPreview partId={p.id} withTemplate={on} picked={ids.join("|")} draw={drawPreview} />
                <span className="tpp-name">
                  <span className="tpp-check" aria-hidden="true">
                    {on ? <Check /> : null}
                  </span>
                  {p.name}
                </span>
                <span className="tpp-state">{on ? pickedLabel : "Stays as it is"}</span>
              </button>
            );
          })}
        </div>
        {parts.length > 2 ? (
          <div className="tpp-quick">
            <button type="button" className="tpp-link" disabled={all} onClick={() => setPicked(new Set(parts.map((p) => p.id)))}>
              Select all
            </button>
            <button type="button" className="tpp-link" disabled={n === 0} onClick={() => setPicked(new Set())}>
              Clear
            </button>
          </div>
        ) : null}
        <footer className="tpp-foot">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={n === 0} onClick={() => onApply(ids)}>
            {n === 0 ? "Choose a part" : all ? "Apply to all parts" : `Apply to ${n} part${n === 1 ? "" : "s"}`}
          </button>
        </footer>
      </div>
    </div>
  );
}

function PartPreview({ partId, withTemplate, picked, draw }: { partId: string; withTemplate: boolean; picked: string; draw: (c: HTMLCanvasElement, id: string, t: boolean, picked: string[]) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) draw(ref.current, partId, withTemplate, picked ? picked.split("|") : []);
  }, [partId, withTemplate, picked, draw]);
  return <canvas ref={ref} className="tpp-preview" aria-hidden="true" />;
}
