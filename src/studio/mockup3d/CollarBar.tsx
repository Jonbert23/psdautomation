import { useEffect, useId, useRef, useState } from "react";
import { ChevronUp, ImagePlus, Plus, Shirt, X } from "lucide-react";
import type { CollarPanelArt } from "@shared/design";
import { colourName } from "@shared/vectorImport/styleName";
import { collarSwatches, type MockupModel } from "./models";

/**
 * The collar's settings in the 3D preview: one slim bar with a button per part that says what the part wears now, and a
 * small editor for the part being changed. The bar never changes height, so the shirt keeps its room.
 */
export type CollarPart = "collar" | "second";

type Mode = "commit" | "live";
export interface CollarProps {
  /** Colour for the collar rib (no layout part paints it): the user's pick, else `frontColor`. */
  collarColor?: string;
  /** The front's background, which the collar follows until the user picks a colour. */
  frontColor: string;
  /** Colours used in the design, offered as quick picks. */
  docColors: string[];
  /** undefined = follow the front again. "live" while dragging in the colour picker, then onCollarSettle. */
  onCollarColor: (color: string | undefined, mode?: Mode) => void;
  onCollarSettle: () => void;
  /** The collar's second colour (piping, insert, panel), on the models that have one: the user's pick, else `frontColor`. */
  accentColor?: string;
  onAccentColor: (color: string | undefined, mode?: Mode) => void;
  /** What the angular collars show in their panel. Picking a colour takes the front's design out again. */
  panelArt?: CollarPanelArt;
  onPanelArt: (art: CollarPanelArt | undefined, mode?: Mode) => void;
  /** Pictures already in the design, offered for the panel. */
  pictures: string[];
  /** A loaded picture, or undefined while it loads. */
  imageFor: (src: string) => HTMLImageElement | undefined;
  onPickImage: () => Promise<string | null>;
}

interface BarProps extends CollarProps {
  model: MockupModel;
  open: CollarPart | null;
  onOpen: (part: CollarPart | null) => void;
  /** Height of the open editor, so the camera can keep the collar in sight above it. */
  onEditorHeight: (px: number) => void;
}

const isFront = (a?: CollarPanelArt) => a?.kind === "front";

export function CollarBar(p: BarProps) {
  const { model, open, onOpen, onEditorHeight } = p;
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const parts: { part: CollarPart; label: string; color?: string; art?: CollarPanelArt }[] = [{ part: "collar", label: "Collar", color: p.collarColor }];
  if (model.second) parts.push({ part: "second", label: model.second, color: p.accentColor, art: model.panelArt ? p.panelArt : undefined });
  const now = parts.find((x) => x.part === open);
  const close = (refocus: boolean) => {
    if (refocus) root.current?.querySelector<HTMLElement>(`[data-part="${open}"]`)?.focus();
    onOpen(null);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  const settle = useRef(p.onCollarSettle);
  settle.current = p.onCollarSettle;

  // Pictures added here stay on offer, and the last one keeps its place, after trying something else.
  const [added, setAdded] = useState<string[]>([]);
  const last = useRef<Extract<CollarPanelArt, { kind: "image" }> | null>(null);
  if (p.panelArt?.kind === "image") last.current = p.panelArt;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      // Turning the shirt is part of the work; a click on the cloth closes the editor from Mockup3D.
      if (!root.current?.contains(t) && !t.closest?.(".m3d-stage")) closeRef.current(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation(); // Escape closes the editor and nothing behind it
      closeRef.current(true);
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      settle.current(); // a colour still being dragged becomes one undo step
    };
  }, [open]);

  const height = useRef(onEditorHeight);
  height.current = onEditorHeight;
  useEffect(() => {
    const el = editor.current;
    if (!open || !el) return;
    const ro = new ResizeObserver(() => height.current(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  return (
    <div className="m3d-trim" ref={root}>
      <div className="m3d-parts" role="group" aria-label="Collar parts">
        {parts.map(({ part, label, color, art }) => (
          <button
            key={part}
            type="button"
            data-part={part}
            className={open === part ? "m3d-part on" : "m3d-part"}
            aria-expanded={open === part}
            aria-controls={open === part ? id : undefined}
            title={`Change the ${label.toLowerCase()}`}
            onClick={() => (open === part ? close(false) : onOpen(part))}
          >
            <Dot color={color ?? p.frontColor} art={art} imageFor={p.imageFor} />
            <span className="m3d-part-text">
              <strong>{label}</strong>
              <span>{isFront(art) ? "Front design" : art ? "Picture" : color ? colourName(color) : "Matches front"}</span>
            </span>
            <ChevronUp aria-hidden="true" />
          </button>
        ))}
      </div>
      {now ? (
        <div className="m3d-editor" id={id} ref={editor} role="dialog" aria-label={`${now.label} settings`} key={now.part}>
          <button type="button" className="m3d-icon m3d-editor-close" aria-label="Close" title="Close" onClick={() => close(true)}>
            <X aria-hidden="true" />
          </button>
          {now.part === "second" && model.panelArt ? (
            <PanelEditor
              {...p}
              last={last.current}
              offered={[...new Set([...(last.current ? [last.current.src] : []), ...added, ...p.pictures])].slice(0, 8)}
              onAdded={(src) => setAdded((a) => [src, ...a.filter((s) => s !== src)])}
            />
          ) : (
            <Colours label={now.label} color={now.color} frontColor={p.frontColor} docColors={p.docColors} onPick={now.part === "collar" ? p.onCollarColor : p.onAccentColor} onSettle={p.onCollarSettle} />
          )}
        </div>
      ) : null}
    </div>
  );
}

/** What a part wears now, small. */
function Dot({ color, art, imageFor }: { color: string; art?: CollarPanelArt; imageFor: CollarProps["imageFor"] }) {
  const img = art?.kind === "image" ? imageFor(art.src) : undefined;
  return (
    <span className="m3d-dot" style={isFront(art) ? undefined : { background: color }} aria-hidden="true">
      {isFront(art) ? <Shirt /> : img ? <img src={img.src} alt="" draggable={false} /> : null}
    </span>
  );
}

/** One colour: follow the front, one already in the design, or any other. */
function Colours({ label, color, frontColor, docColors, onPick, onSettle }: { label: string; color?: string; frontColor: string; docColors: string[]; onPick: CollarProps["onCollarColor"]; onSettle: () => void }) {
  const picked = color?.toLowerCase();
  const swatches = collarSwatches(docColors);
  const custom = picked && !swatches.includes(picked) ? picked : null;
  return (
    <div className="m3d-colours" role="group" aria-label={`${label} colour`}>
      <button type="button" className={picked ? "m3d-match" : "m3d-match on"} aria-pressed={!picked} title="Always the same colour as the front" onClick={() => onPick(undefined)}>
        <i style={{ background: frontColor }} aria-hidden="true" />
        Match front
      </button>
      {swatches.map((c) => (
        <button key={c} type="button" className={picked === c ? "m3d-swatch on" : "m3d-swatch"} style={{ background: c }} aria-pressed={picked === c} aria-label={`${label} colour ${c}`} title={`${colourName(c)} ${c}`} onClick={() => onPick(c)} />
      ))}
      <label className={custom ? "m3d-swatch any on" : "m3d-swatch any"} style={custom ? { background: custom } : undefined} title={custom ? `Your colour: ${custom}. Click to change it.` : "Pick any colour"}>
        <input type="color" aria-label={`Pick any ${label.toLowerCase()} colour`} value={(picked ?? frontColor).slice(0, 7)} onChange={(e) => onPick(e.target.value, "live")} onBlur={onSettle} />
        {custom ? null : <Plus aria-hidden="true" />}
      </label>
    </div>
  );
}

type Fill = "color" | "front" | "image";
const FILLS: { id: Fill; label: string }[] = [
  { id: "color", label: "Colour" },
  { id: "front", label: "Front design" },
  { id: "image", label: "Picture" },
];

/** An angular collar's panel: a plain colour, the front's design running on into it, or a picture on a colour. */
function PanelEditor(p: BarProps & { last: Extract<CollarPanelArt, { kind: "image" }> | null; offered: string[]; onAdded: (src: string) => void }) {
  const { panelArt: art, onPanelArt: onArt, onCollarSettle: onSettle, imageFor } = p;
  const worn: Fill = art ? (art.kind === "front" ? "front" : "image") : "color";
  const [fill, setFill] = useState<Fill>(worn);
  useEffect(() => setFill(worn), [worn]); // undo and redo move the tab too
  const own = art?.kind === "image" ? art : null;
  const use = (src: string) => onArt({ kind: "image", size: p.last?.size ?? 0.4, y: p.last?.y ?? 0.45, src });
  const choose = (f: Fill) => {
    setFill(f);
    if (f === worn) return;
    if (f === "color") onArt(undefined);
    else if (f === "front") onArt({ kind: "front" });
    else if (p.last) onArt(p.last);
  };
  const upload = async () => {
    const src = await p.onPickImage();
    if (!src) return;
    p.onAdded(src);
    use(src);
  };
  const colours = <Colours label="Panel" color={p.accentColor} frontColor={p.frontColor} docColors={p.docColors} onPick={p.onAccentColor} onSettle={onSettle} />;
  return (
    <>
      <div className="m3d-views m3d-fills" role="group" aria-label="What the panel shows">
        {FILLS.map((f) => (
          <button key={f.id} type="button" className={fill === f.id ? "on" : ""} aria-pressed={fill === f.id} onClick={() => choose(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {fill === "color" ? colours : null}
      {fill === "front" ? <p className="m3d-hint">Your front design continues up into the panel.</p> : null}
      {fill === "image" ? (
        <>
          <div className="m3d-pics" role="group" aria-label="Picture">
            {p.offered.map((src, i) => {
              const img = imageFor(src);
              return (
                <button key={src} type="button" className={own?.src === src ? "m3d-pic on" : "m3d-pic"} aria-pressed={own?.src === src} aria-label={`Picture ${i + 1}`} title="Use this picture" onClick={() => use(src)}>
                  {img ? <img src={img.src} alt="" draggable={false} /> : null}
                </button>
              );
            })}
            <button type="button" className={p.offered.length ? "m3d-pic add" : "m3d-pic add wide"} aria-label="Add picture" title="Choose a picture or logo from your computer" onClick={() => void upload()}>
              <ImagePlus aria-hidden="true" />
              {p.offered.length ? null : "Add a picture or logo"}
            </button>
          </div>
          {own ? (
            <>
              <div className="m3d-fit">
                <label>
                  Size
                  <input type="range" min={0.1} max={2} step={0.01} value={own.size} onChange={(e) => onArt({ ...own, size: Number(e.target.value) }, "live")} onPointerUp={onSettle} onKeyUp={onSettle} onBlur={onSettle} />
                </label>
                <label>
                  Height
                  {/* Right is up. */}
                  <input type="range" min={0} max={1} step={0.01} value={1 - own.y} onChange={(e) => onArt({ ...own, y: 1 - Number(e.target.value) }, "live")} onPointerUp={onSettle} onKeyUp={onSettle} onBlur={onSettle} />
                </label>
              </div>
              <div className="m3d-behind">
                <span title="The colour behind the picture">Behind</span>
                {colours}
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}
