import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Braces,
  ChevronDown,
  Copy,
  Grid3x3,
  Layers,
  Lock,
  Minus,
  MoveVertical,
  Plus,
  RotateCcw,
  Wand2,
  Crop,
  Sparkles,
  Spline,
  Trash2,
  Unlock,
  Group,
  Ungroup,
} from "lucide-react";
import { colourSwatches } from "@shared/recolor";
import { findDesignFont, fontFamily, fontWeight, fontWeights, type ImageLayer, type ShapeLayer, type TextLayer, type VectorLayer } from "@shared/design";
import { Popover, SliderField } from "./Popover";
import type { Editor } from "./types";

const toPt = (px: number, dpi: number) => (px / dpi) * 72;
const fromPt = (pt: number, dpi: number) => (pt / 72) * dpi;

function Swatch({ color, label, onClick, letter }: { color: string | null; label: string; onClick: () => void; letter?: string }) {
  return (
    <button type="button" className="cv-tool swatch-tool" title={label} aria-label={label} data-label={label} onClick={onClick}>
      {letter ? (
        <span className="swatch-letter">
          {letter}
          <i style={{ background: color ?? "transparent" }} />
        </span>
      ) : (
        <span className={color ? "swatch-chip" : "swatch-chip none"} style={{ background: color ?? undefined }} />
      )}
    </button>
  );
}

/** How see-through the layer is: 100% is solid, 0% invisible. Shows the value so it can be read at a glance. */
function Transparency({ ed }: { ed: Editor }) {
  const layer = ed.layer!;
  const pct = Math.round(layer.opacity * 100);
  return (
    <Popover
      title="Opacity"
      align="right"
      className="cv-tool text opacity-tool"
      label={
        <>
          <span className="checker-icon" aria-hidden="true" /> {pct}%
        </>
      }
    >
      <SliderField label="Opacity" value={pct} min={0} max={100} suffix="%" onChange={(v) => ed.update({ opacity: v / 100 }, "live")} onCommit={ed.settle} />
      <div className="seg small opacity-steps" role="group" aria-label="Quick opacity">
        {[25, 50, 75, 100].map((v) => (
          <button key={v} type="button" className={pct === v ? "on" : ""} onClick={() => ed.update({ opacity: v / 100 })}>
            {v}%
          </button>
        ))}
      </div>
    </Popover>
  );
}

/** Group / Ungroup, shown when several layers or a group are selected (as in Canva). */
function GroupButton({ ed }: { ed: Editor }) {
  const picked = ed.part ? ed.part.layers.filter((l) => ed.selectedIds.includes(l.id)) : [];
  const groupIds = new Set(picked.map((l) => l.groupId).filter(Boolean));
  // The selection is exactly one whole group: offer to ungroup it.
  const oneGroup = groupIds.size === 1 && picked.every((l) => l.groupId) && ed.part!.layers.filter((l) => groupIds.has(l.groupId)).length === picked.length;
  if (oneGroup) {
    return (
      <button type="button" className="cv-tool text" title="Ungroup (Ctrl+Shift+G)" onClick={ed.ungroup}>
        <Ungroup aria-hidden="true" /> Ungroup
      </button>
    );
  }
  if (picked.length < 2) return null;
  return (
    <button type="button" className="cv-tool text" title="Group (Ctrl+G)" onClick={ed.group}>
      <Group aria-hidden="true" /> Group
    </button>
  );
}

function CommonEnd({ ed }: { ed: Editor }) {
  const layer = ed.layer!;
  return (
    <div className="cv-bar-end">
      <GroupButton ed={ed} />
      {ed.lowRes ? (
        <span className="cv-warn-chip" title={ed.lowRes}>
          <AlertTriangle aria-hidden="true" /> Low resolution
        </span>
      ) : null}
      <Transparency ed={ed} />
      <button type="button" className="cv-tool" title={layer.locked ? "Unlock" : "Lock"} aria-label={layer.locked ? "Unlock" : "Lock"} data-label={layer.locked ? "Unlock" : "Lock"} onClick={ed.toggleLock}>
        {layer.locked ? <Lock aria-hidden="true" /> : <Unlock aria-hidden="true" />}
      </button>
      <button type="button" className="cv-tool" title="Duplicate (Ctrl+D)" aria-label="Duplicate" data-label="Duplicate" onClick={ed.duplicate}>
        <Copy aria-hidden="true" />
      </button>
      <button type="button" className="cv-tool danger" title="Delete (Del)" aria-label="Delete" data-label="Delete" onClick={ed.remove}>
        <Trash2 aria-hidden="true" />
      </button>
    </div>
  );
}

export function ContextBar({ ed }: { ed: Editor }) {
  const { layer, box } = ed;

  if (!layer || !box) {
    if (!ed.sel || !ed.part || !ed.panel) return <div className="cv-bar"><span className="cv-bar-hint">Click a page to start designing.</span></div>;
    return (
      <div className="cv-bar">
        <Swatch color={ed.part.background} label="Background colour" onClick={() => ed.openPanel("color", "background")} />
        {ed.part.backgroundPattern?.pattern ? <Swatch color={ed.part.backgroundPattern.fill2 ?? "#ffffff"} label="Background pattern colour" onClick={() => ed.openPanel("color", "background2")} /> : null}
        <button type="button" className={ed.part.backgroundPattern?.pattern ? "cv-tool text on" : "cv-tool text"} aria-pressed={!!ed.part.backgroundPattern?.pattern} onClick={() => ed.openPanel("pattern")} title="A pattern over the whole background">
          <Grid3x3 aria-hidden="true" /> Pattern
        </button>
        <span className="cv-bar-label">{ed.partName(ed.sel.partId)}</span>
        <span className="cv-bar-sep" />
        <span className="cv-bar-hint mono">
          {ed.panel.bounds.w} × {ed.panel.bounds.h} px · {ed.panel.dpi} DPI · {((ed.panel.bounds.w / ed.panel.dpi) * 2.54).toFixed(1)} × {((ed.panel.bounds.h / ed.panel.dpi) * 2.54).toFixed(1)} cm
        </span>
        <div className="cv-bar-end">
          <button type="button" className="cv-tool text" title="Show or hide the Layers panel (F7)" onClick={ed.toggleLayers}>
            <Layers aria-hidden="true" /> Layers
          </button>
        </div>
      </div>
    );
  }

  const positionBtn = (
    <button type="button" className="cv-tool text" onClick={() => ed.openPanel("position")}>
      Position
    </button>
  );
  const effectsBtn = (
    <button type="button" className="cv-tool text" onClick={() => ed.openPanel("effects")}>
      <Sparkles aria-hidden="true" /> Effects
    </button>
  );

  if (layer.kind === "text") {
    const t = layer as TextLayer;
    const pt = toPt(box.h, ed.dpi);
    const setPt = (next: number) => {
      const h = fromPt(Math.max(1, next), ed.dpi);
      ed.setBox({ y: box.y + (box.h - h) / 2, h });
    };
    const weights = fontWeights(t.font);
    const bold = fontWeight(t.font, t.weight) >= 700;
    const canBold = weights.some((w) => w >= 700) && weights.some((w) => w < 700);
    const nextAlign = t.align === "left" ? "center" : t.align === "center" ? "right" : "left";
    const AlignIcon = t.align === "left" ? AlignLeft : t.align === "right" ? AlignRight : AlignCenter;
    return (
      <div className="cv-bar">
        <button type="button" className="cv-tool font-pick" onClick={() => ed.openPanel("font")} style={{ fontFamily: `"${fontFamily(t.font)}"` }} title="Font">
          {findDesignFont(t.font)?.label ?? "Inter"}
          <ChevronDown aria-hidden="true" />
        </button>
        <div className="cv-size" role="group" aria-label="Font size">
          <button type="button" className="cv-tool" aria-label="Smaller" onClick={() => setPt(Math.round(pt) - 1)}>
            <Minus aria-hidden="true" />
          </button>
          <input
            key={Math.round(pt)}
            className="cv-size-input"
            aria-label="Font size in points"
            defaultValue={Math.round(pt)}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            onBlur={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n) && n > 0 && Math.abs(n - Math.round(pt)) >= 0.5) setPt(n);
            }}
          />
          <button type="button" className="cv-tool" aria-label="Bigger" onClick={() => setPt(Math.round(pt) + 1)}>
            <Plus aria-hidden="true" />
          </button>
        </div>
        <Swatch letter="A" color={t.color} label="Text colour" onClick={() => ed.openPanel("color", "text")} />
        {t.pattern ? <Swatch color={t.fill2 ?? "#ffffff"} label={t.pattern === "gradient" ? "Fade colour" : "Pattern colour"} onClick={() => ed.openPanel("color", "fill2")} /> : null}
        <button
          type="button"
          className={bold ? "cv-tool on bold" : "cv-tool bold"}
          aria-pressed={bold}
          disabled={!canBold}
          title={canBold ? "Bold" : "This font has one weight"}
          aria-label="Bold"
          onClick={() => ed.update({ weight: bold ? weights.filter((w) => w < 700).pop() ?? 400 : weights.find((w) => w >= 700) ?? 700 } as Partial<TextLayer>)}
        >
          B
        </button>
        <button type="button" className={t.uppercase ? "cv-tool on" : "cv-tool"} aria-pressed={t.uppercase} title="Capital letters" aria-label="Capital letters" onClick={() => ed.update({ uppercase: !t.uppercase } as Partial<TextLayer>)}>
          aA
        </button>
        <button type="button" className="cv-tool" title={`Align ${t.align}`} aria-label={`Align ${t.align}, click for ${nextAlign}`} onClick={() => ed.update({ align: nextAlign } as Partial<TextLayer>)}>
          <AlignIcon aria-hidden="true" />
        </button>
        <Popover title="Spacing" label={<MoveVertical aria-hidden="true" style={{ rotate: "90deg" }} />}>
          <SliderField label="Letter spacing" value={Math.round(t.letterSpacing * 100)} min={-10} max={60} suffix="%" onChange={(v) => ed.update({ letterSpacing: v / 100 } as Partial<TextLayer>, "live")} onCommit={ed.settle} />
          <label className="check-row">
            <input type="checkbox" checked={t.shrinkToFit} onChange={(e) => ed.update({ shrinkToFit: e.target.checked } as Partial<TextLayer>)} /> Shrink long names to fit
          </label>
        </Popover>
        <span className="cv-bar-sep" />
        <button type="button" className={t.pattern ? "cv-tool text on" : "cv-tool text"} aria-pressed={!!t.pattern} onClick={() => ed.openPanel("pattern")} title="A pattern or fade inside the letters">
          <Grid3x3 aria-hidden="true" /> Pattern
        </button>
        {effectsBtn}
        <button type="button" className="cv-tool text" onClick={() => ed.openPanel("fields")} title="Insert a field like {name}">
          <Braces aria-hidden="true" /> Fields
        </button>
        {positionBtn}
        <CommonEnd ed={ed} />
      </div>
    );
  }

  if (layer.kind === "shape") {
    const s = layer as ShapeLayer;
    const clear = s.fill.length === 9 && s.fill.endsWith("00");
    /** An open Pen path: its colour is its line. */
    const line = clear && s.strokeUnit === "part";
    const ref = ed.panel?.refBounds;
    return (
      <div className="cv-bar">
        {line ? null : <Swatch color={clear ? null : s.fill} label="Colour" onClick={() => ed.openPanel("color", "fill")} />}
        {s.pattern ? <Swatch color={s.fill2 ?? "#ffffff"} label={s.pattern === "gradient" ? "Fade colour" : "Pattern colour"} onClick={() => ed.openPanel("color", "fill2")} /> : null}
        <button type="button" className="cv-tool text" onClick={() => ed.openPanel("pattern")} title="Pattern or fade">
          <Grid3x3 aria-hidden="true" /> Pattern
        </button>
        {line ? (
          <Swatch color={s.strokeColor} label="Line colour" onClick={() => ed.openPanel("color", "stroke")} />
        ) : null}
        <Popover title={line ? "Line" : "Border"} label={<span className="border-icon" aria-hidden="true" />}>
          {s.strokeUnit === "part" && ref ? (
            <SliderField
              label={line ? "Line weight" : "Border weight"}
              value={Math.round(toPt(s.strokeWidth * Math.min(ref.w, ref.h), ed.dpi) * 2) / 2}
              min={0}
              max={60}
              step={0.5}
              suffix=" pt"
              onChange={(v) => ed.update({ strokeWidth: fromPt(v, ed.dpi) / Math.min(ref.w, ref.h) } as Partial<ShapeLayer>, "live")}
              onCommit={ed.settle}
            />
          ) : (
            <SliderField label="Border weight" value={Math.round(s.strokeWidth * 100)} min={0} max={50} suffix="%" onChange={(v) => ed.update({ strokeWidth: v / 100 } as Partial<ShapeLayer>, "live")} onCommit={ed.settle} />
          )}
          <button type="button" className="cv-pop-row" onClick={() => ed.openPanel("color", "stroke")}>
            <span className="swatch-chip" style={{ background: s.strokeColor }} /> Border colour
          </button>
          {s.shape === "rect" ? (
            <SliderField label="Corner rounding" value={Math.round(s.radius * 100)} min={0} max={50} suffix="%" onChange={(v) => ed.update({ radius: v / 100 } as Partial<ShapeLayer>, "live")} onCommit={ed.settle} />
          ) : null}
        </Popover>
        <button type="button" className="cv-tool text" title="Move its points and curves (A, or double-click a drawn path)" disabled={layer.locked} onClick={ed.editPoints}>
          <Spline aria-hidden="true" /> Edit points
        </button>
        {s.pen ? null : (
          <button type="button" className="cv-tool text" title="Crop the shape (or double-click it)" disabled={layer.locked} onClick={ed.startCrop}>
            <Crop aria-hidden="true" /> Crop
          </button>
        )}
        <span className="cv-bar-sep" />
        {effectsBtn}
        {positionBtn}
        <CommonEnd ed={ed} />
      </div>
    );
  }

  if (layer.kind === "vector") {
    const v = layer as VectorLayer;
    // One colour for the whole element: picking it recolours every piece, keeping the light and dark steps. Single
    // colours can still be changed one by one from the colour panel.
    const swatches = colourSwatches(v.groups);
    const main = [...swatches].sort((a, b) => b.share - a.share)[0];
    const changed = v.groups.some((g) => g.color !== g.original);
    return (
      <div className="cv-bar">
        <span className="cv-bar-label">Colour</span>
        <Swatch color={main?.color ?? null} label={swatches.length > 1 ? "Colour: changes the whole element, keeping its light and dark steps" : "Colour"} onClick={() => ed.openPanel("color", "vecAll")} />
        {changed ? (
          <button type="button" className="cv-tool text" title="Back to the traced colours" onClick={() => ed.update({ groups: v.groups.map((g) => ({ ...g, color: g.original })) } as Partial<VectorLayer>)}>
            <RotateCcw aria-hidden="true" /> Reset
          </button>
        ) : null}
        {v.pattern ? <Swatch color={v.fill2 ?? "#ffffff"} label={v.pattern === "gradient" ? "Fade colour" : "Pattern colour"} onClick={() => ed.openPanel("color", "fill2")} /> : null}
        <button type="button" className={v.pattern ? "cv-tool text on" : "cv-tool text"} title="Lay a pattern or a fade over this element" onClick={() => ed.openPanel("pattern")}>
          <Grid3x3 aria-hidden="true" /> Pattern
        </button>
        <button type="button" className="cv-tool text" title="Crop the element (or double-click it)" disabled={layer.locked} onClick={ed.startCrop}>
          <Crop aria-hidden="true" /> Crop
        </button>
        <span className="cv-bar-sep" />
        {effectsBtn}
        {positionBtn}
        <CommonEnd ed={ed} />
      </div>
    );
  }

  const img = layer as ImageLayer;
  return (
    <div className="cv-bar">
      <button
        type="button"
        className="cv-tool text"
        onClick={async () => {
          const file = await ed.pickImage();
          if (file) ed.update({ src: file } as Partial<ImageLayer>);
        }}
      >
        Replace
      </button>
      <button type="button" className="cv-tool text" title="Crop the picture (or double-click it)" disabled={layer.locked} onClick={ed.startCrop}>
        <Crop aria-hidden="true" /> Crop
      </button>
      <button type="button" className="cv-tool text" title="Turn this picture into colour shapes you can recolour" onClick={() => void ed.startVectorize("selected")}>
        <Wand2 aria-hidden="true" /> Convert to vector
      </button>
      <div className="seg small" role="radiogroup" aria-label="Fit">
        {(
          [
            ["contain", "Fit"],
            ["cover", "Fill"],
            ["stretch", "Stretch"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={img.fit === v} className={img.fit === v ? "on" : ""} onClick={() => ed.update({ fit: v } as Partial<ImageLayer>)}>
            {l}
          </button>
        ))}
      </div>
      <span className="cv-bar-sep" />
      {effectsBtn}
      {positionBtn}
      <CommonEnd ed={ed} />
    </div>
  );
}
