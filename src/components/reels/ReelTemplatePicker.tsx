import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { DesignTemplate } from "@shared/designTemplates";
import type { GarmentProfile } from "@shared/types";
import { Dialog, EmptyState } from "../kit";
import { usePagedList } from "../LoadMore";
import { TemplatePicture } from "../home/TemplateShowcase";
import { newestFirst } from "../../lib/templateOrder";

export function ReelTemplatePicker({ templates, profile, aspects, value, onPick, onClose }: { templates: readonly DesignTemplate[]; profile?: GarmentProfile; aspects?: Record<string, number>; value: string; onPick: (t: DesignTemplate) => void; onClose: () => void }) {
  const [q, setQ] = useState(""), [group, setGroup] = useState("");
  const groups = useMemo(() => [...new Set(templates.map((t) => t.group))], [templates]);
  const found = useMemo(() => newestFirst(templates.filter((t) => (!group || t.group === group) && `${t.name} ${t.group}`.toLowerCase().includes(q.trim().toLowerCase()))), [templates, group, q]);
  const { visible, more } = usePagedList(found, 24, [q, group]);
  return (
    <Dialog title="Pick the template for this reel" size="xl" onClose={onClose} initialFocus="input"><div className="reel-pick">
      <div className="reel-pick-bar">
        <div className="search-wrap"><Search aria-hidden="true" /><input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" aria-label="Search templates" /></div>
        <select className="select" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Style"><option value="">All styles</option>{groups.map((g) => <option key={g}>{g}</option>)}</select>
      </div>
      {found.length ? (
        <ul className="reel-pick-grid">
          {visible.map((t) => (
            <li key={t.id}>
              <button type="button" aria-pressed={t.id === value} onClick={() => onPick(t)}>
                <span className="reel-pick-pic"><TemplatePicture t={t} profile={profile} aspects={aspects} width={200} height={130} /></span>
                <span className="reel-pick-name">{t.name}</span><span className="hint">{t.group}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={Search} title="No templates match" compact>Try another word or style.</EmptyState>}
      {more}
    </div></Dialog>
  );
}
