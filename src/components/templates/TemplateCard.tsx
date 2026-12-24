import type { CSSProperties } from "react";
import { Loader2 } from "lucide-react";
import type { DesignTemplate } from "@shared/designTemplates";
import type { GarmentProfile } from "@shared/types";
import { TemplatePicture, type useStartTemplate } from "../home/TemplateShowcase";
import { tileGradient } from "../../lib/tileGradient";

/**
 * A template as Canva shows one: the finished look on your own layout, no frame, its name under it.
 * Clicking it makes a project from it and opens Studio.
 */
export function TemplateCard({
  t,
  profile,
  aspects,
  starter,
  width = 260,
}: {
  t: DesignTemplate;
  profile?: GarmentProfile;
  aspects?: Record<string, number>;
  starter: ReturnType<typeof useStartTemplate>;
  width?: number;
}) {
  const busy = starter.busy === t.id;
  return (
    <div role="listitem" className="tcard">
      <button
        type="button"
        className="tcard-btn"
        data-busy={busy || undefined}
        disabled={!!starter.busy && !busy}
        onClick={() => void starter.start(profile, t)}
        aria-label={`Start a project from ${t.name}`}
        style={{ "--tpl-base": t.colors[0] } as CSSProperties}
      >
        <span className="tcard-pic" style={tileGradient(t.colors)}>
          <TemplatePicture t={t} profile={profile} aspects={aspects} width={width} height={Math.round(width * 0.66)} />
          <span className="tcard-cta" aria-hidden="true">
            {busy ? (
              <>
                <Loader2 className="spin" /> Starting…
              </>
            ) : (
              "Use this template"
            )}
          </span>
        </span>
        <span className="tcard-name">{t.name}</span>
        <span className="tcard-meta">
          <span className="tcard-dots" aria-hidden="true">
            {t.colors.slice(0, 4).map((c, i) => (
              <i key={i} style={{ background: c }} />
            ))}
          </span>
          {t.group}
        </span>
      </button>
    </div>
  );
}
