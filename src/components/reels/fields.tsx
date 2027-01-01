import { Plus, X } from "lucide-react";
import type { ReelBrief } from "@shared/reels";

export const Field = ({ label, id, hint, optional, children }: { label: string; id: string; hint?: string; optional?: boolean; children: React.ReactNode }) => <div className="field"><label htmlFor={id}>{label}{optional ? <span className="optional"> (optional)</span> : null}</label>{children}{hint ? <span className="hint">{hint}</span> : null}</div>;
export const Switch = ({ label, hint, on, onChange, disabled }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) => (
  <label className="switch"><span><strong>{label}</strong>{hint ? <><br /><span className="hint">{hint}</span></> : null}</span><input className="switch-input" type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span className="switch-track" aria-hidden="true" /></label>
);

export function Players({ value, sizes, onChange }: { value: ReelBrief["players"]; sizes: string[]; onChange: (v: ReelBrief["players"]) => void }) {
  const put = (i: number, p: Partial<ReelBrief["players"][number]>) => onChange(value.map((x, n) => (n === i ? { ...x, ...p } : x)));
  return (
    <div className="field"><span className="field-label">Players</span>
      <div className="reel-players">{value.map((p, i) => (
        <div key={i}>
          <input className="input" aria-label={`Name of player ${i + 1}`} value={p.name} maxLength={14} onChange={(e) => put(i, { name: e.target.value.toUpperCase() })} />
          <input className="input" aria-label={`Number of player ${i + 1}`} inputMode="numeric" value={p.number} maxLength={3} onChange={(e) => put(i, { number: e.target.value.replace(/\D/g, "") })} />
          <select className="select" aria-label={`Size of player ${i + 1}`} value={p.size} onChange={(e) => put(i, { size: e.target.value })}>{(sizes.includes(p.size) ? sizes : [p.size, ...sizes]).map((s) => <option key={s}>{s}</option>)}</select>
          <button type="button" className="btn ghost icon-btn" aria-label={`Remove player ${i + 1}`} disabled={value.length === 1} onClick={() => onChange(value.filter((_, n) => n !== i))}><X aria-hidden="true" /></button>
        </div>))}</div>
      <span className="hint">The first player is the one on the shirt.</span>
      {value.length < 3 ? <div className="btn-row"><button type="button" className="btn sm" onClick={() => onChange([...value, { name: "", number: "", size: sizes[Math.floor(sizes.length / 2)] ?? "M" }])}><Plus aria-hidden="true" /> Add player</button></div> : null}
    </div>
  );
}
