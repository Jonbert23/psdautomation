import { useState } from "react";
import { FolderSearch, ImageOff, ImagePlus, X } from "lucide-react";
import type { GarmentPart, GarmentProfile, PresetAssignment, SizeDefinition } from "@shared/types";
import { resolvePresets } from "@shared/presets";
import { presetCoverage } from "@shared/steps";
import { api } from "../../lib/api";
import { fileName, plural } from "../../lib/format";
import { matchPresets } from "../../lib/presetMatch";
import { Banner, EmptyState } from "../../components/kit";

export function PresetsStep({
  profile,
  onChange,
  onGoTo,
}: {
  profile: GarmentProfile;
  onChange: (patch: Partial<GarmentProfile>) => void;
  onGoTo: (step: "parts" | "sizes") => void;
}) {
  const [matchResult, setMatchResult] = useState<{ added: number; empty: number; files: number } | null>(null);
  const parts = [...profile.parts].filter((p) => p.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  const sizes = [...profile.sizes].filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
  const issues = resolvePresets(profile).issues;
  const coverage = presetCoverage(profile);

  function assignment(sizeId: string, partId: string): PresetAssignment | undefined {
    return profile.presetAssignments.find((a) => a.sizeId === sizeId && a.partId === partId);
  }

  function setCell(sizeId: string, partId: string, filePath: string) {
    const rest = profile.presetAssignments.filter((a) => !(a.sizeId === sizeId && a.partId === partId));
    onChange({ presetAssignments: filePath.trim() ? [...rest, { sizeId, partId, filePath }] : rest });
  }

  async function browse(size: SizeDefinition, part: GarmentPart) {
    const file = await api().dialogs.openFile({
      title: `PNG preset for ${part.name || "part"} · size ${size.label || "?"}`,
      filters: [{ name: "PNG image", extensions: ["png"] }],
    });
    if (file) setCell(size.id, part.id, file);
  }

  async function autoMatch() {
    const folder = await api().dialogs.openFolder("Folder with your PNG presets");
    if (!folder) return;
    const files = await api().system.listPngs(folder);
    const { added, empty } = matchPresets(files, sizes, parts, profile.presetAssignments);
    if (added.length) onChange({ presetAssignments: [...profile.presetAssignments, ...added] });
    setMatchResult({ added: added.length, empty, files: files.length });
  }

  if (parts.length === 0 || sizes.length === 0) {
    return (
      <EmptyState
        icon={ImageOff}
        title={parts.length === 0 ? "Add parts first" : "Add sizes first"}
        actions={
          <button className="btn primary" type="button" onClick={() => onGoTo(parts.length === 0 ? "parts" : "sizes")}>
            Go to {parts.length === 0 ? "Parts" : "Sizes"}
          </button>
        }
      >
        Presets are attached per part and per size, so this step needs at least one part and one size that are in use.
      </EmptyState>
    );
  }

  const pct = coverage.required ? Math.round((coverage.filled / coverage.required) * 100) : 100;
  const cellIssue = (sizeId: string, partId: string, code: string) =>
    issues.some((i) => i.path === `presetAssignments.${sizeId}.${partId}` && i.code === code);

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={() => void autoMatch()}>
          <FolderSearch aria-hidden="true" /> Match from a folder…
        </button>
        <span className="hint">Picks files whose names contain the size and the part, like <code>front_XL.png</code>.</span>
        <span className="spacer" />
        <div className="coverage" aria-label={`Required presets: ${coverage.filled} of ${coverage.required}`}>
          <div className={pct === 100 ? "meter full" : "meter"} aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className="num">
            {coverage.filled}/{coverage.required} required
          </span>
        </div>
      </div>
      {matchResult ? (
        <Banner
          tone={matchResult.added > 0 ? "ok" : "warn"}
          title={matchResult.added > 0 ? `Matched ${plural(matchResult.added, "preset")}` : "No files matched"}
          onClose={() => setMatchResult(null)}
        >
          {matchResult.files === 0
            ? "That folder has no PNG files."
            : matchResult.empty > 0
              ? `${plural(matchResult.empty, "cell")} are still empty. Name files like front_XL.png, or pick them one by one below.`
              : "Every empty cell now has a preset."}
        </Banner>
      ) : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 80 }}>Size</th>
              {parts.map((part) => (
                <th key={part.id}>
                  {part.name || "Untitled"} {part.required ? null : <span className="muted">(optional)</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sizes.map((size) => (
              <tr key={size.id}>
                <td>
                  <strong className="mono">{size.label || "?"}</strong>
                </td>
                {parts.map((part) => {
                  const current = assignment(size.id, part.id);
                  const missing = cellIssue(size.id, part.id, "missing_preset");
                  const notPng = cellIssue(size.id, part.id, "invalid_preset_type");
                  const duplicate = cellIssue(size.id, part.id, "duplicate_assignment");
                  const filled = Boolean(current?.filePath);
                  const where = `${part.name || "part"}, size ${size.label || "?"}`;
                  return (
                    <td key={part.id}>
                      <div className="preset-cell">
                        <button
                          type="button"
                          className={`preset-pick${filled ? " filled" : ""}${missing || notPng ? " missing" : ""}`}
                          title={current?.filePath || "Choose a PNG"}
                          aria-label={filled ? `${where}: ${fileName(current!.filePath)}. Change file` : `${where}: choose PNG${part.required ? " (required)" : ""}`}
                          onClick={() => void browse(size, part)}
                        >
                          <span className="preset-thumb" aria-hidden="true">
                            {filled ? null : <ImagePlus />}
                          </span>
                          <span className="file">{filled ? fileName(current!.filePath) : part.required ? "Required" : "Optional"}</span>
                        </button>
                        {filled ? (
                          <button
                            type="button"
                            className="btn sm ghost icon-btn"
                            aria-label={`Remove preset for ${where}`}
                            title="Remove"
                            onClick={() => setCell(size.id, part.id, "")}
                          >
                            <X aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      {notPng ? <div className="field-error">Must be a .png file</div> : null}
                      {duplicate ? <div className="field-error">Assigned twice</div> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
