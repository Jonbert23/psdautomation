import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { DesignTemplate } from "@shared/designTemplates";
import type { GarmentProfile } from "@shared/types";
import { Dialog } from "../kit";
import { plural } from "../../lib/format";
import { panelAspects } from "../../lib/garmentThumb";
import { TemplatePicture } from "../home/TemplateShowcase";

/** Each part's width ÷ height on one layout, so the template is drawn on that layout's real panels. */
function useAspects(profile: GarmentProfile) {
  const [aspects, setAspects] = useState<Record<string, number> | undefined>();
  useEffect(() => {
    let alive = true;
    panelAspects(profile).then(
      (a) => alive && setAspects(a),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [profile.id, profile.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return aspects;
}

function LayoutChoice({
  t,
  profile,
  busy,
  disabled,
  onPick,
}: {
  t: DesignTemplate;
  profile: GarmentProfile;
  busy: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const aspects = useAspects(profile);
  const parts = profile.parts.filter((x) => x.enabled);
  const sizes = profile.sizes.filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  const range = sizes.length ? (sizes.length === 1 ? sizes[0].label : `${sizes[0].label}–${sizes[sizes.length - 1].label}`) : "No sizes";
  return (
    <button type="button" className="cp-card tlp-card" disabled={disabled} onClick={onPick} aria-label={`Use ${profile.name || "Untitled layout"}`}>
      <span className="tlp-pic">
        <TemplatePicture t={t} profile={profile} aspects={aspects} width={220} height={132} />
      </span>
      {busy ? (
        <span className="cp-busy">
          <Loader2 className="spin" aria-hidden="true" /> Starting…
        </span>
      ) : null}
      <span className="cp-name">{profile.name || "Untitled layout"}</span>
      <span className="cp-meta">
        {plural(parts.length, "part")} · {range}
      </span>
    </button>
  );
}

/**
 * Before a template becomes a project: which layout it goes on. Each choice shows the template already drawn on
 * that layout; picking one starts the project and opens Studio.
 */
export function TemplateLayoutPicker({
  t,
  layouts,
  busy,
  onPick,
  onClose,
}: {
  t: DesignTemplate;
  layouts: GarmentProfile[];
  /** Id of the layout being started on, while it starts. */
  busy: string;
  onPick: (profile: GarmentProfile) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={`Choose a layout for ${t.name}`} onClose={busy ? () => undefined : onClose} size="wide" locked={Boolean(busy)} initialFocus=".tlp-card">
      <p className="tlp-lede">The template is fitted to the layout you pick. You can change colours, text and pieces in Studio.</p>
      <div className="cp-grid tlp-grid">
        {layouts.map((p) => (
          <LayoutChoice key={p.id} t={t} profile={p} busy={busy === p.id} disabled={Boolean(busy)} onPick={() => onPick(p)} />
        ))}
      </div>
    </Dialog>
  );
}
