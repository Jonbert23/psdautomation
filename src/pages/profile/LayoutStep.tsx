import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Move, RotateCcw } from "lucide-react";
import type { GarmentPart, GarmentProfile } from "@shared/types";
import {
  defaultLayoutSizeId,
  documentPlacements,
  layoutBounds,
  layoutPlacements,
  resetLayoutOffsets,
  sizesWithPresetCoverage,
  usesFreeOffsets,
} from "@shared/layout";
import type { LayoutPreviewPart } from "../../vite-env";
import { api } from "../../lib/api";
import { Banner, EmptyState, useFeedback } from "../../components/kit";

export function LayoutStep({
  profile,
  onChange,
  onGoTo,
}: {
  profile: GarmentProfile;
  onChange: (patch: Partial<GarmentProfile>) => void;
  onGoTo: (step: "presets") => void;
}) {
  const { confirm, toast } = useFeedback();
  const covered = useMemo(() => sizesWithPresetCoverage(profile), [profile]);
  const [previewSizeId, setPreviewSizeId] = useState<string>(() => defaultLayoutSizeId(profile) || "");
  const sizeId = covered.some((s) => s.id === previewSizeId) ? previewSizeId : defaultLayoutSizeId(profile) || "";
  const [previews, setPreviews] = useState<LayoutPreviewPart[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [canvasSize, setCanvasSize] = useState({ width: 1, height: 1 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ partId: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const presetKey = profile.presetAssignments.map((a) => `${a.sizeId}:${a.partId}:${a.filePath}`).join("|");

  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      setCanvasSize({ width: Math.max(1, rect.width), height: Math.max(1, rect.height) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [covered.length]);

  useEffect(() => {
    if (!sizeId) {
      setPreviews([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api()
      .layout.preview(profile, sizeId)
      .then((rows) => {
        if (!cancelled) setPreviews(rows);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // profile snapshot for PNG paths only — offsets are applied from profile.parts below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeId, presetKey]);

  const sizes = previews.map((p) => ({ partId: p.partId, width: p.width, height: p.height }));
  const placed = layoutPlacements(profile.parts, sizes);
  const bounds = layoutBounds(placed);
  const docPlaced = documentPlacements(placed);
  const pad = 32;
  const scale = Math.min(
    (canvasSize.width - pad * 2) / Math.max(bounds.width, 1),
    (canvasSize.height - pad * 2) / Math.max(bounds.height, 1),
  );
  const offsetX = (canvasSize.width - bounds.width * scale) / 2;
  const offsetY = (canvasSize.height - bounds.height * scale) / 2;
  const previewById = new Map(previews.map((p) => [p.partId, p]));
  const selected = profile.parts.find((p) => p.id === selectedId);
  const selectedPlace = placed.find((p) => p.partId === selectedId);
  const custom = usesFreeOffsets(profile.parts);

  function bakeRowIfNeeded(parts: GarmentPart[]): GarmentPart[] {
    if (usesFreeOffsets(parts)) return parts;
    const baked = layoutPlacements(parts, sizes);
    return parts.map((part) => {
      const hit = baked.find((p) => p.partId === part.id);
      return hit ? { ...part, offsetX: hit.x, offsetY: hit.y } : part;
    });
  }

  function setPartOffset(partId: string, x: number, y: number) {
    const next = bakeRowIfNeeded(profile.parts).map((part) =>
      part.id === partId ? { ...part, offsetX: Math.round(x), offsetY: Math.round(y) } : part,
    );
    onChange({ parts: next, layoutReferenceSizeId: sizeId });
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>, partId: string) {
    const hit = placed.find((p) => p.partId === partId);
    if (!hit) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(partId);
    drag.current = { partId, startX: event.clientX, startY: event.clientY, origX: hit.x, origY: hit.y };
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state) return;
    const dx = (event.clientX - state.startX) / scale;
    const dy = (event.clientY - state.startY) / scale;
    setPartOffset(state.partId, state.origX + dx, state.origY + dy);
  }

  function onPointerUp() {
    drag.current = null;
  }

  function onPartKey(event: KeyboardEvent<HTMLButtonElement>, partId: string) {
    const step = event.shiftKey ? 10 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[event.key];
    const hit = placed.find((p) => p.partId === partId);
    if (!d || !hit) return;
    event.preventDefault();
    setSelectedId(partId);
    setPartOffset(partId, hit.x + d[0], hit.y + d[1]);
  }

  async function resetRow() {
    const ok = await confirm({
      title: "Reset to a simple row?",
      body: "Your arrangement is cleared and the parts are placed side by side, left to right, in the order of the Parts step.",
      confirmLabel: "Reset arrangement",
      danger: true,
    });
    if (!ok) return;
    const before = { parts: profile.parts, layoutReferenceSizeId: profile.layoutReferenceSizeId };
    onChange({ parts: resetLayoutOffsets(profile.parts), layoutReferenceSizeId: sizeId });
    toast("Arrangement reset to a row.", { label: "Undo", run: () => onChange(before) });
  }

  if (covered.length === 0) {
    return (
      <EmptyState
        icon={Move}
        title="Attach the required presets first"
        actions={
          <button className="btn primary" type="button" onClick={() => onGoTo("presets")}>
            Go to Presets
          </button>
        }
      >
        The sheet is drawn from your PNG presets. Once at least one size has a preset for every required part, you can arrange it here.
      </EmptyState>
    );
  }

  return (
    <div className="layout-step">
      {error ? (
        <Banner tone="error" title="Could not draw the presets" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      <div className="toolbar">
        <span className="field-label">Preview size</span>
        <div className="segmented" role="group" aria-label="Preview size">
          {covered.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.id === sizeId} onClick={() => setPreviewSizeId(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <span className="badge plain">{custom ? "Custom arrangement" : "Simple row"}</span>
        <button className="btn sm" type="button" onClick={() => void resetRow()} disabled={!custom}>
          <RotateCcw aria-hidden="true" /> Reset to row
        </button>
      </div>
      <div className="layout-body">
        <div
          ref={canvasRef}
          className="layout-canvas"
          aria-busy={loading}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerDown={(e) => e.target === e.currentTarget && setSelectedId(null)}
        >
          {docPlaced.map((item) => {
            const preview = previewById.get(item.partId);
            if (!preview) return null;
            return (
              <button
                key={item.partId}
                type="button"
                className={`layout-part${selectedId === item.partId ? " selected" : ""}`}
                aria-label={`${preview.name}. Arrow keys move 1 pixel, Shift and arrow move 10.`}
                aria-pressed={selectedId === item.partId}
                style={{
                  left: offsetX + item.x * scale,
                  top: offsetY + item.y * scale,
                  width: item.width * scale,
                  height: item.height * scale,
                  backgroundImage: `url(${preview.dataUrl})`,
                }}
                onPointerDown={(e) => onPointerDown(e, item.partId)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onFocus={() => setSelectedId(item.partId)}
                onKeyDown={(e) => onPartKey(e, item.partId)}
              >
                <span>{preview.name}</span>
              </button>
            );
          })}
          {!loading && previews.length === 0 ? (
            <div className="layout-empty">
              <EmptyState title="Nothing to draw for this size" compact>
                The PNG files for this size could not be read. Check that they still exist on disk.
              </EmptyState>
            </div>
          ) : null}
        </div>
        <aside className="inspector" aria-label="Selected part">
          {selected && selectedPlace ? (
            <>
              <h3>{selected.name || "Part"}</h3>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="layout-x">X (px)</label>
                  <input
                    id="layout-x"
                    className="input num"
                    type="number"
                    value={Math.round(selectedPlace.x)}
                    onChange={(e) => setPartOffset(selected.id, Number(e.target.value), selectedPlace.y)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="layout-y">Y (px)</label>
                  <input
                    id="layout-y"
                    className="input num"
                    type="number"
                    value={Math.round(selectedPlace.y)}
                    onChange={(e) => setPartOffset(selected.id, selectedPlace.x, Number(e.target.value))}
                  />
                </div>
              </div>
              <p className="hint">
                {Math.round(selectedPlace.width)} × {Math.round(selectedPlace.height)} px at this size
              </p>
            </>
          ) : (
            <>
              <h3>No part selected</h3>
              <p className="hint">Click or Tab to a part on the sheet to move it.</p>
            </>
          )}
          <div className="hint" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <p>
              <span className="kbd">←</span> <span className="kbd">→</span> <span className="kbd">↑</span> <span className="kbd">↓</span> move 1 px
            </p>
            <p style={{ marginTop: 4 }}>
              <span className="kbd">Shift</span> + arrows move 10 px
            </p>
            <p style={{ marginTop: 8 }}>The same arrangement is used for every size. Your PNG files are never changed.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
