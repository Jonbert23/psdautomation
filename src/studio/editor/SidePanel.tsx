import { BrowseBar, matches } from "./BrowseBar";
import { isMadeFor } from "@shared/madeFor";
import { LibraryEmpty, MadeForEmpty, MadeForPicker } from "./MadeFor";
import { useState } from "react";
import { AlertTriangle, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, BringToFront, ChevronDown, ChevronUp, FlipHorizontal2, FlipVertical2, ImagePlus, Search, SendToBack, Type, Wand2, X } from "lucide-react";
import {
  DESIGN_FONTS,
  type DesignLayer,
  type PatternFill,
  type ShapeLayer,
  type VectorLayer,
  type TextLayer,
  fontFamily,
  fontWeight,
  imageLayer,
  textLayer,
} from "@shared/design";
import { DEFAULT_COLORS, DESIGN_TEMPLATES, documentColors } from "@shared/designTemplates";
import { TemplateBrowser } from "./TemplateBrowser";
import { DUPLICATE_SHAPE_IDS } from "@shared/duplicateShapes";
import { colourSwatches, patternColourFor, recolourLike, tintAll } from "@shared/recolor";
import { REF_SET_MEMBERS } from "@shared/esportsElements";
import { libraryElement, libraryPatternFor, PATTERNS, SHAPE_GROUPS, SHAPES, type PatternDef, BACKGROUND_GROUPS, BACKGROUNDS, libraryBackground } from "@shared/elements";
import { useLibraryVersion } from "../importedLibrary";
import { PatternBrowser } from "./PatternBrowser";
import { dragProps } from "./dnd";
import { addWhenReady, cloudDragProps, CloudThumb } from "./cloudUse";
import { CloudLibraryStatus } from "./CloudLibraryStatus";
import { ElementThumb } from "./ElementThumb";
import { SliderField } from "./Popover";
import type { ColorTarget, Editor, PanelTab } from "./types";

const TITLES: Record<PanelTab, string> = {
  design: "Templates",
  elements: "Elements",
  backgrounds: "Backgrounds",
  patterns: "Patterns",
  text: "Text",
  uploads: "Uploads",
  fields: "Player fields",
  position: "Position",
  properties: "Properties",
  color: "Colour",
  font: "Font",
  effects: "Effects",
  pattern: "Pattern",
};

/**
 * One panel's content. Embedded in the Inspector card: with `onClose` it gets a small title row with a close
 * button (colour, font, pattern, effects); without, just the content (the Add sections, Arrange).
 */
export function SidePanel({ ed, tab, onClose, embedded = false }: { ed: Editor; tab: PanelTab; onClose?: () => void; embedded?: boolean }) {
  return (
    <section className={embedded ? "cv-panel embedded" : "cv-panel"} aria-label={tab === "color" ? colorTitle(ed.colorTarget) : TITLES[tab]}>
      {onClose ? (
        <header className="cv-panel-head">
          <h2>{tab === "color" ? colorTitle(ed.colorTarget) : TITLES[tab]}</h2>
          <button type="button" className="cv-tool" aria-label="Close panel" title="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
      ) : null}
      <div className="cv-panel-body" key={tab}>
        {tab === "design" ? <DesignTab ed={ed} /> : null}
        {tab === "elements" ? <ElementsTab ed={ed} /> : null}
        {tab === "backgrounds" ? <BackgroundsTab ed={ed} /> : null}
        {tab === "patterns" ? <PatternsTab ed={ed} /> : null}
        {tab === "text" ? <TextTab ed={ed} /> : null}
        {tab === "uploads" ? <UploadsTab ed={ed} /> : null}
        {tab === "fields" ? <FieldsTab ed={ed} /> : null}
        {tab === "position" ? <PositionTab ed={ed} /> : null}
        {tab === "color" ? <ColorTab ed={ed} /> : null}
        {tab === "font" ? <FontTab ed={ed} /> : null}
        {tab === "effects" ? <EffectsTab ed={ed} /> : null}
        {tab === "pattern" ? <PatternTab ed={ed} /> : null}
      </div>
    </section>
  );
}

function colorTitle(t: ColorTarget) {
  return t === "background" ? "Background colour" : t === "stroke" ? "Border colour" : t === "shadow" ? "Shadow colour" : t === "text" ? "Text colour" : t === "fill2" || t === "background2" ? "Pattern colour" : "Colour";
}

function Hint({ ed }: { ed: Editor }) {
  return <p className="cv-hint">{ed.sel ? <>Click to add to <strong>{ed.partName(ed.sel.partId)}</strong>, or drag onto any part.</> : "Click a part on the canvas first, or drag onto one."}</p>;
}

/* ---------------- Templates ---------------- */

function DesignTab({ ed }: { ed: Editor }) {
  return (
    <>
      <MadeForPicker value={ed.madeFor} onChange={ed.setMadeFor} />
      {DESIGN_TEMPLATES.length ? <p className="cv-hint">Start from a finished look. Pick one, then choose the parts it goes on; press Ctrl+Z to undo.</p> : null}
      <CloudLibraryStatus />
      <TemplateBrowser onPick={ed.pickTemplate} madeFor={ed.madeFor} onClearMadeFor={() => ed.setMadeFor(null)} admin={ed.templateAdmin} />
    </>
  );
}

/* ---------------- Elements ---------------- */

function ElementsTab({ ed }: { ed: Editor }) {
  // Imported elements join the list when they load or change.
  useLibraryVersion();
  const disabled = !ed.sel;
  // With a category chosen, only what is made for it shows. Near-copies of a shown element are left out.
  // Pieces of a family show as the one combined element instead (REF_SET_MEMBERS).
  const shapes = SHAPES.filter((def) => !DUPLICATE_SHAPE_IDS.has(def.id) && !REF_SET_MEMBERS.has(def.id) && isMadeFor(def, ed.madeFor));
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const groups = SHAPE_GROUPS.filter((g) => shapes.some((def) => def.group === g));
  const visible = shapes.filter((def) => (!group || def.group === group) && matches(query, def.label, def.group));
  const searching = query.trim() !== "" || group !== null;
  if (!SHAPES.length) {
    return (
      <>
        <MadeForPicker value={ed.madeFor} onChange={ed.setMadeFor} />
        <LibraryEmpty title="No elements yet">Shapes added to the library show here. To use your own artwork now, open Uploads.</LibraryEmpty>
      </>
    );
  }
  if (ed.madeFor && !shapes.length) {
    return (
      <>
        <MadeForPicker value={ed.madeFor} onChange={ed.setMadeFor} />
        <MadeForEmpty id={ed.madeFor} what="elements" onClear={() => ed.setMadeFor(null)} />
      </>
    );
  }
  return (
    <>
      <MadeForPicker value={ed.madeFor} onChange={ed.setMadeFor} />
      <Hint ed={ed} />
      <CloudLibraryStatus />
      <BrowseBar query={query} onQuery={setQuery} placeholder={`Search ${shapes.length} elements`} searchLabel="Search elements" groups={groups} group={group} onGroup={setGroup} groupLabel="Element category" />
      {searching ? (
        <p className="cv-hint" role="status">
          {visible.length ? `${visible.length} element${visible.length === 1 ? "" : "s"}` : `No elements match “${query.trim()}”${group ? ` in ${group}` : ""}.`}
        </p>
      ) : null}
      {groups.filter((g) => visible.some((def) => def.group === g)).map((g) => (
        <section key={g} aria-label={g}>
          <h3 className="cv-sub">{g}</h3>
          <div className="add-grid">
            {visible.filter((def) => def.group === g).map((def) => {
              // Read afresh: an online element's artwork replaces its entry when it downloads.
              const make = () => libraryElement(SHAPES.find((s) => s.id === def.id) ?? def, ed.refAspect);
              return (
                <button key={def.id} type="button" disabled={disabled} className="add-shape el" onClick={() => void addWhenReady(def.id, make, ed.add, ed.notify)} {...cloudDragProps(def.id, make, ed.notify)} title={`${def.label} — click or drag`}>
                  <CloudThumb id={def.id} cloud={def.cloud}>
                    <ElementThumb layer={make()} aspect={ed.refAspect} />
                  </CloudThumb>
                  {def.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

/* ---------------- Backgrounds ---------------- */

function BackgroundsTab({ ed }: { ed: Editor }) {
  // Imported backgrounds join the list when they load or change.
  useLibraryVersion();
  const disabled = !ed.sel;
  const partBg = ed.part?.background ?? null;
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const groups = BACKGROUND_GROUPS.filter((g) => BACKGROUNDS.some((def) => def.group === g));
  const visible = BACKGROUNDS.filter((def) => (!group || def.group === group) && matches(query, def.label, def.group));
  const searching = query.trim() !== "" || group !== null;
  if (!BACKGROUNDS.length) {
    return <LibraryEmpty title="No backgrounds yet">Backgrounds saved from Import designs show here: artwork that covers a whole part, behind your text and logos.</LibraryEmpty>;
  }
  return (
    <>
      <Hint ed={ed} />
      <p className="cv-hint">Artwork for a whole part, added behind your text and logos. Change its colours after adding.</p>
      <CloudLibraryStatus />
      <BrowseBar query={query} onQuery={setQuery} placeholder={`Search ${BACKGROUNDS.length} backgrounds`} searchLabel="Search backgrounds" groups={groups} group={group} onGroup={setGroup} groupLabel="Background category" />
      {searching ? (
        <p className="cv-hint" role="status">
          {visible.length ? `${visible.length} background${visible.length === 1 ? "" : "s"}` : `No backgrounds match “${query.trim()}”${group ? ` in ${group}` : ""}.`}
        </p>
      ) : null}
      {groups.filter((g) => visible.some((def) => def.group === g)).map((g) => (
        <section key={g} aria-label={`Backgrounds: ${g}`}>
          <h3 className="cv-sub">{g}</h3>
          <div className="add-grid bg-grid">
            {visible.filter((def) => def.group === g).map((def) => {
              const make = () => libraryBackground(BACKGROUNDS.find((b) => b.id === def.id) ?? def);
              return (
                <button key={def.id} type="button" disabled={disabled} className="add-shape el" onClick={() => void addWhenReady(def.id, make, ed.add, ed.notify)} {...cloudDragProps(def.id, make, ed.notify)} title={`${def.label} — click or drag`}>
                  <CloudThumb id={def.id} cloud={def.cloud} background={partBg}>
                    <ElementThumb layer={make()} background={partBg} lazy />
                  </CloudThumb>
                  {def.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

/* ---------------- Patterns ---------------- */

function PatternsTab({ ed }: { ed: Editor }) {
  // Imported patterns join the list when they load or change.
  useLibraryVersion();
  const disabled = !ed.sel;
  const partBg = ed.part?.background ?? null;
  const make = (def: PatternDef) => libraryPatternFor(def, partBg);
  // Thumbnails show the texture stronger than it is added, so it reads at this size.
  const sample = (def: PatternDef) => ({ ...make(def), opacity: Math.min(1, make(def).opacity * 2.5) });
  if (!PATTERNS.length) {
    return <LibraryEmpty title="No patterns yet">Patterns saved from Import designs show here: see-through textures for a whole part.</LibraryEmpty>;
  }
  return (
    <>
      <Hint ed={ed} />
      <p className="cv-hint">
        See-through textures for a whole part, placed behind your text and logos. {partBg ? "" : "Tip: give the part a colour first (click the swatch above the canvas) so the texture has something to sit on. "}
        Change colour, size and angle after adding.
      </p>
      <PatternBrowser
        sample={sample}
        background={partBg ?? "#f5f5f4"}
        disabled={disabled}
        onPick={(def) => ed.add(make(def))}
        notify={ed.notify}
        tileProps={(def) => cloudDragProps(def.id, () => make(PATTERNS.find((p) => p.id === def.id) ?? def), ed.notify)}
        madeFor={ed.madeFor}
        onClearMadeFor={() => ed.setMadeFor(null)}
      />
    </>
  );
}

/* ---------------- Text ---------------- */

function TextTab({ ed }: { ed: Editor }) {
  const disabled = !ed.sel;
  const nameField = ed.fields.find((f) => f.type === "text");
  const numberField = ed.fields.find((f) => f.type === "number");
  const styles: [string, string, () => DesignLayer][] = [
    ["heading", "Add a heading", () => textLayer({ name: "Heading", text: "Add a heading", font: "montserrat", weight: 800, h: 0.08, y: 0.2 })],
    ["sub", "Add a subheading", () => textLayer({ name: "Subheading", text: "Add a subheading", font: "inter", weight: 600, h: 0.05, y: 0.3 })],
    ["small", "Add a little bit of body text", () => textLayer({ name: "Body text", text: "Add a little bit of body text", font: "inter", weight: 400, h: 0.035, y: 0.4 })],
  ];
  const combos: [string, string, () => DesignLayer][] = [];
  combos.push(["outlined", "TEAM", () => textLayer({ name: "Outlined text", text: "TEAM", font: "bebas-neue", weight: 400, h: 0.1, y: 0.15, color: "#ffffff", strokeWidth: 0.05, strokeColor: "#1c1917" })]);
  combos.push(["shadowed", "CHAMPIONS", () => textLayer({ name: "Shadow text", text: "CHAMPIONS", font: "montserrat", weight: 900, h: 0.07, y: 0.6, color: "#ffffff", shadow: { color: "#00000080", x: 0.04, y: 0.06, blur: 0.08 } })]);
  return (
    <>
      <button type="button" className="btn primary cv-wide" disabled={disabled} onClick={() => ed.add(textLayer({ name: "Text", text: "Your text", font: "inter", weight: 600, h: 0.06, y: 0.45 }))}>
        <Type aria-hidden="true" /> Add a text box
      </button>
      <Hint ed={ed} />
      <h3 className="cv-sub">Default text styles</h3>
      <div className="add-list">
        {styles.map(([cls, label, make]) => (
          <button key={cls} type="button" disabled={disabled} className={`add-text ${cls}`} onClick={() => ed.add(make())} {...dragProps(make)}>
            {label}
          </button>
        ))}
      </div>
      <h3 className="cv-sub">Player name and number</h3>
      <p className="cv-hint">Filled in from each order row.</p>
      <div className="add-list">
        <button type="button" disabled={disabled} className="add-text jersey-name" onClick={() => void ed.addPlayerField("name")} {...(nameField ? dragProps(() => textLayer({ name: nameField.label, text: `{${nameField.key}}`, font: "oswald", weight: 700, uppercase: true, letterSpacing: 0.04, h: 0.08, y: 0.12 })) : {})}>
          PLAYER NAME
        </button>
        <button type="button" disabled={disabled} className="add-text jersey-number" onClick={() => void ed.addPlayerField("number")} {...(numberField ? dragProps(() => textLayer({ name: numberField.label, text: `{${numberField.key}}`, font: "anton", weight: 400, h: 0.32, y: 0.28, strokeWidth: 0.04, strokeColor: "#c2410c", color: "#ffffff" })) : {})}>
          23
        </button>
      </div>
      <h3 className="cv-sub">Team text</h3>
      <div className="add-list">
        {combos.map(([cls, label, make]) => (
          <button key={cls} type="button" disabled={disabled} className={`add-text ${cls}`} onClick={() => ed.add(make())} {...dragProps(make)}>
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------- Uploads ---------------- */

function UploadsTab({ ed }: { ed: Editor }) {
  const disabled = !ed.sel;
  return (
    <>
      <button type="button" className="btn primary cv-wide" disabled={disabled} onClick={() => void ed.addImage()}>
        <ImagePlus aria-hidden="true" /> Upload files
      </button>
      <button type="button" className="btn cv-wide" disabled={disabled} onClick={() => void ed.startVectorize("upload")}>
        <Wand2 aria-hidden="true" /> Upload and convert to vector
      </button>
      <p className="cv-hint">Vector turns a logo into clean colour shapes, so you can change each colour and it prints sharp at any size.</p>
      <p className="cv-hint">PNG, JPG or WebP. Logos with see-through backgrounds work best. Use images at least as big as they print.</p>
      {ed.uploads.length ? <h3 className="cv-sub">In this design</h3> : null}
      <div className="add-list">
        {ed.uploads.map((src, i) => {
          const embedded = src.startsWith("data:");
          const name = embedded ? `Picture ${i + 1}` : src.split(/[\\/]/).pop() || "Image";
          const make = () => imageLayer(src, { name });
          return (
            <button key={src} type="button" disabled={disabled} className="add-upload" title={embedded ? name : src} onClick={() => ed.add(make())} {...dragProps(make)}>
              <ImagePlus aria-hidden="true" /> <span className="ellipsis">{name}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------------- Fields ---------------- */

function FieldsTab({ ed }: { ed: Editor }) {
  const textual = ed.fields.filter((f) => ["text", "number", "select"].includes(f.type));
  const text = ed.layer?.kind === "text" ? (ed.layer as TextLayer) : null;
  return (
    <>
      <p className="cv-hint">
        Fields are filled in from each order row, so one design makes every player's garment.{" "}
        {text ? "Click a field to put it in the selected text." : "Click a field to add it as text."}
      </p>
      <div className="player-quick">
        <button type="button" className="player-btn" disabled={!ed.sel} onClick={() => void ed.addPlayerField("name", text ? "selected" : "new")}>
          <span className="player-sample name">SANTOS</span>
          <span>Player name</span>
        </button>
        <button type="button" className="player-btn" disabled={!ed.sel} onClick={() => void ed.addPlayerField("number", text ? "selected" : "new")}>
          <span className="player-sample number">23</span>
          <span>Number</span>
        </button>
      </div>
      {textual.length ? <h3 className="cv-sub">All fields in this layout</h3> : null}
      <div className="add-list">
        {textual.map((f) => {
          const make = () => textLayer({ name: f.label, text: `{${f.key}}`, font: "oswald", weight: 700, h: f.type === "number" ? 0.25 : 0.08 });
          return (
            <button
              key={f.key}
              type="button"
              disabled={!ed.sel}
              className="add-field"
              onClick={() => (text ? ed.update({ text: `${text.text}{${f.key}}` } as Partial<TextLayer>) : ed.add(make()))}
              {...dragProps(make)}
            >
              <span className="token">{`{${f.key}}`}</span> {f.label}
            </button>
          );
        })}
        {textual.length === 0 ? <p className="cv-hint">This layout has no player fields yet. Click Player name or Number above and the field is added to the layout for you.</p> : null}
      </div>
      <h3 className="cv-sub">Try it with</h3>
      <p className="cv-hint">See the design with other names. These are not saved; each order row fills its own.</p>
      <div className="cv-form">
        {ed.fields
          .filter((f) => f.type !== "checkbox" && f.type !== "image")
          .map((f) => (
            <label key={f.key} className="cv-field">
              <span>{f.label}</span>
              {f.options.length ? (
                <select className="input" value={ed.values[f.key] ?? ""} onChange={(e) => ed.setValues({ ...ed.values, [f.key]: e.target.value })}>
                  <option value="">—</option>
                  {f.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input className="input" value={ed.values[f.key] ?? ""} onChange={(e) => ed.setValues({ ...ed.values, [f.key]: e.target.value })} />
              )}
            </label>
          ))}
        {ed.fields.some((f) => f.type !== "checkbox" && f.type !== "image") ? (
          <button type="button" className="btn sm ghost" onClick={ed.resetValues}>
            Reset to sample
          </button>
        ) : null}
      </div>
    </>
  );
}

/* ---------------- Position ---------------- */

const toCm = (px: number, dpi: number) => (px / dpi) * 2.54;
const fromCm = (cm: number, dpi: number) => (cm / 2.54) * dpi;

function NumBox({ label, value, onCommit, suffix }: { label: string; value: number; onCommit: (v: number) => void; suffix?: string }) {
  return (
    <label className="cv-num">
      <span>{label}</span>
      <input
        key={value}
        className="input"
        inputMode="decimal"
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        onBlur={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n) && n !== value) onCommit(n);
          else e.target.value = String(value);
        }}
      />
      {suffix ? <em>{suffix}</em> : null}
    </label>
  );
}

function PositionTab({ ed }: { ed: Editor }) {
  // Layers live in their own panel on the right; this is the Arrange view.
  return <ArrangeView ed={ed} />;
}

function ArrangeView({ ed }: { ed: Editor }) {
  const { layer, box, panelSize } = ed;
  if (!layer || !box || !panelSize) return <p className="cv-hint">Select something on the canvas to arrange it.</p>;
  const r = (n: number) => (ed.unit === "px" ? Math.round(n) : Number(toCm(n, ed.dpi).toFixed(2)));
  const from = (v: number) => (ed.unit === "px" ? v : fromCm(v, ed.dpi));
  const p = panelSize;
  const visibleField = ed.fields.find((f) => f.key === layer.visibleWhen?.key);
  const optionFields = ed.fields.filter((f) => f.options.length);
  return (
    <>
      <div className="cv-btn-grid">
        <button type="button" className="cv-row-btn" onClick={() => ed.arrange("forward")}>
          <ChevronUp aria-hidden="true" /> Forward
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.arrange("backward")}>
          <ChevronDown aria-hidden="true" /> Backward
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.arrange("front")}>
          <BringToFront aria-hidden="true" /> To front
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.arrange("back")}>
          <SendToBack aria-hidden="true" /> To back
        </button>
      </div>
      <h3 className="cv-sub">Flip</h3>
      <div className="cv-btn-grid">
        <button type="button" className={layer.flipX ? "cv-row-btn on" : "cv-row-btn"} aria-pressed={!!layer.flipX} disabled={layer.locked} onClick={() => ed.flip("x")}>
          <FlipHorizontal2 aria-hidden="true" /> Horizontal
        </button>
        <button type="button" className={layer.flipY ? "cv-row-btn on" : "cv-row-btn"} aria-pressed={!!layer.flipY} disabled={layer.locked} onClick={() => ed.flip("y")}>
          <FlipVertical2 aria-hidden="true" /> Vertical
        </button>
      </div>
      <h3 className="cv-sub">Align to part</h3>
      <div className="cv-btn-grid">
        <button type="button" className="cv-row-btn" onClick={() => ed.setBox({ y: 0 })}>
          <AlignStartHorizontal aria-hidden="true" /> Top
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.setBox({ x: 0 })}>
          <AlignStartVertical aria-hidden="true" /> Left
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.setBox({ y: (p.h - box.h) / 2 })}>
          <AlignCenterHorizontal aria-hidden="true" /> Middle
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.setBox({ x: (p.w - box.w) / 2 })}>
          <AlignCenterVertical aria-hidden="true" /> Centre
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.setBox({ y: p.h - box.h })}>
          <AlignEndHorizontal aria-hidden="true" /> Bottom
        </button>
        <button type="button" className="cv-row-btn" onClick={() => ed.setBox({ x: p.w - box.w })}>
          <AlignEndVertical aria-hidden="true" /> Right
        </button>
      </div>
      <div className="cv-sub-row">
        <h3 className="cv-sub">Advanced</h3>
        <div className="seg small" role="radiogroup" aria-label="Units">
          {(["px", "cm"] as const).map((u) => (
            <button key={u} type="button" role="radio" aria-checked={ed.unit === u} className={ed.unit === u ? "on" : ""} onClick={() => ed.setUnit(u)}>
              {u}
            </button>
          ))}
        </div>
      </div>
      <div className="cv-num-grid">
        <NumBox label="Width" value={r(box.w)} onCommit={(v) => v > 0 && ed.setBox({ w: from(v) })} suffix={ed.unit} />
        <NumBox label="Height" value={r(box.h)} onCommit={(v) => v > 0 && ed.setBox({ h: from(v) })} suffix={ed.unit} />
        <NumBox label="X" value={r(box.x)} onCommit={(v) => ed.setBox({ x: from(v) })} suffix={ed.unit} />
        <NumBox label="Y" value={r(box.y)} onCommit={(v) => ed.setBox({ y: from(v) })} suffix={ed.unit} />
        <NumBox label="Rotate" value={Math.round(layer.rotation * 10) / 10} onCommit={(v) => ed.update({ rotation: ((v % 360) + 360) % 360 })} suffix="°" />
      </div>
      {ed.outside ? (
        <p className="prop-warn" role="status">
          <AlertTriangle aria-hidden="true" /> Part of this is outside the panel and will be cut off.
        </p>
      ) : null}
      <h3 className="cv-sub">On other sizes</h3>
      <div className="rule-pick" role="radiogroup" aria-label="Sizing rule">
        <button type="button" role="radio" aria-checked={layer.sizing === "stretch"} className={layer.sizing === "stretch" ? "on" : ""} onClick={() => ed.update({ sizing: "stretch" })}>
          <strong>Stretch with the panel</strong>
          <span>Follows the panel's width and height, like Photoshop.</span>
        </button>
        <button type="button" role="radio" aria-checked={layer.sizing === "keep"} className={layer.sizing === "keep" ? "on" : ""} onClick={() => ed.update({ sizing: "keep" })}>
          <strong>Keep proportions</strong>
          <span>Grows evenly, so logos and numbers never squash.</span>
        </button>
      </div>
      {optionFields.length ? (
        <>
          <h3 className="cv-sub">Show only when</h3>
          <div className="cv-num-grid">
            <select
              className="input"
              aria-label="Field"
              value={layer.visibleWhen?.key ?? ""}
              onChange={(e) => {
                const f = optionFields.find((x) => x.key === e.target.value);
                ed.update({ visibleWhen: f ? { key: f.key, equals: f.options[0] ?? "" } : undefined });
              }}
            >
              <option value="">Always</option>
              {optionFields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
            {visibleField ? (
              <select className="input" aria-label="Value" value={layer.visibleWhen?.equals ?? ""} onChange={(e) => ed.update({ visibleWhen: { key: visibleField.key, equals: e.target.value } })}>
                {visibleField.options.map((o) => (
                  <option key={o} value={o}>
                    is {o}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}

/* ---------------- Colour ---------------- */

function currentColor(ed: Editor): string | null {
  const l = ed.layer;
  switch (ed.colorTarget) {
    case "background":
      return ed.part?.background ?? null;
    case "text":
      return l?.kind === "text" ? (l as TextLayer).color : null;
    case "fill":
      return l?.kind === "shape" ? (l as ShapeLayer).fill : null;
    case "fill2":
      return l?.kind === "shape" || l?.kind === "text" || l?.kind === "vector" ? ((l as ShapeLayer | TextLayer | VectorLayer).fill2 ?? "#ffffff") : null;
    case "background2":
      return ed.part?.backgroundPattern?.fill2 ?? "#ffffff";
    case "stroke":
      return l?.kind === "shape" ? (l as ShapeLayer).strokeColor : l?.kind === "text" ? (l as TextLayer).strokeColor : null;
    case "shadow":
      return l?.shadow?.color ?? null;
    default:
      if (l?.kind !== "vector") return null;
      // "All colours" shows the colour most of the art is in.
      if (ed.colorTarget === "vecAll") return [...colourSwatches(l.groups)].sort((a, b) => b.share - a.share)[0]?.color ?? null;
      return l.groups[Number(ed.colorTarget.slice(3))]?.color ?? null;
  }
}

function ColorTab({ ed }: { ed: Editor }) {
  const target = ed.colorTarget;
  const current = currentColor(ed);
  const solid = current && current.length >= 7 ? current.slice(0, 7).toLowerCase() : null;
  const docColors = documentColors(ed.design);
  const colorFields = ed.fields.filter((f) => f.type === "color");
  const set = (c: string, mode: "commit" | "live" = "commit") => {
    switch (target) {
      case "background":
        ed.setPart({ background: c }, mode);
        break;
      case "text":
        ed.update({ color: c } as Partial<TextLayer>, mode);
        break;
      case "fill":
        ed.update({ fill: c } as Partial<ShapeLayer>, mode);
        break;
      case "fill2":
        ed.update({ fill2: c } as Partial<ShapeLayer>, mode);
        break;
      case "background2":
        ed.setPart({ backgroundPattern: { ...(ed.part?.backgroundPattern ?? {}), fill2: c } }, mode);
        break;
      case "stroke":
        ed.update({ strokeColor: c, ...(ed.layer && (ed.layer as ShapeLayer).strokeWidth === 0 ? { strokeWidth: 0.03 } : {}) } as Partial<ShapeLayer>, mode);
        break;
      case "shadow":
        if (ed.layer?.shadow) ed.update({ shadow: { ...ed.layer.shadow, color: `${c}${ed.layer.shadow.color.slice(7) || "80"}` } }, mode);
        break;
      default:
        if (ed.layer?.kind === "vector") {
          // One colour pick: "All" recolours the whole art keeping its light and dark steps; a swatch changes every
          // piece in that colour.
          const groups = target === "vecAll" ? tintAll(ed.layer.groups, c) : recolourLike(ed.layer.groups, Number(target.slice(3)), c);
          ed.update({ groups } as Partial<DesignLayer>, mode);
        }
    }
  };
  const vecIndex = target.startsWith("vec") && target !== "vecAll" ? Number(target.slice(3)) : null;
  const boundKey = target === "background" ? ed.part?.backgroundKey : target === "text" || target === "fill" ? (ed.layer as TextLayer | ShapeLayer | null)?.colorKey : undefined;
  const bindable = colorFields.length > 0 && (target === "background" || target === "text" || target === "fill");

  const Chip = ({ c }: { c: string }) => (
    <button type="button" className={solid === c.toLowerCase() ? "color-chip on" : "color-chip"} style={{ background: c }} aria-label={`Colour ${c}`} title={c} onClick={() => set(c)} />
  );
  return (
    <>
      <h3 className="cv-sub">Document colours</h3>
      <div className="color-grid">
        <label className="color-chip add" title="Pick any colour">
          <input type="color" aria-label="Pick any colour" value={solid ?? "#000000"} onChange={(e) => set(e.target.value, "live")} onBlur={ed.settle} />
          <span aria-hidden="true">+</span>
        </label>
        {docColors.map((c) => (
          <Chip key={c} c={c} />
        ))}
      </div>
      {target === "background" ? (
        <button type="button" className={ed.part?.background === null ? "cv-row-btn on" : "cv-row-btn"} onClick={() => ed.setPart({ background: null })}>
          <span className="color-chip none" aria-hidden="true" /> No colour (show the preset)
        </button>
      ) : null}
      {target === "vecAll" && ed.layer?.kind === "vector" && colourSwatches(ed.layer.groups).length > 1 ? (
        <>
          <p className="cv-hint">One colour for the whole element: its light and dark steps are kept, so fades stay fades.</p>
          <details className="cv-details">
            <summary>Change one colour only</summary>
            <div className="color-grid">
              {colourSwatches(ed.layer.groups).map((s, i) => (
                <button key={s.color} type="button" className="color-chip" style={{ background: s.color }} aria-label={`Colour ${i + 1}: ${s.color}`} title={s.color} onClick={() => ed.openPanel("color", `vec${s.indices[0]}`)} />
              ))}
            </div>
          </details>
        </>
      ) : null}
      {vecIndex !== null && ed.layer?.kind === "vector" ? (
        <button type="button" className="cv-row-btn" onClick={() => ed.openPanel("color", "vecAll")}>
          <span className="color-chip" style={{ background: "conic-gradient(#e11d48, #f59e0b, #22c55e, #3b82f6, #a855f7, #e11d48)" }} aria-hidden="true" /> Back to one colour for the whole element
        </button>
      ) : null}
      {vecIndex !== null && ed.layer?.kind === "vector" && colourSwatches(ed.layer.groups).length > 1 ? (
        <button
          type="button"
          className="cv-row-btn"
          title="For leftover white spots or a background you don't want"
          onClick={() => {
            const v = ed.layer as VectorLayer;
            // Every piece in this colour goes.
            const key = v.groups[vecIndex]?.color.slice(0, 7).toLowerCase();
            const left = v.groups.filter((g) => g.color.slice(0, 7).toLowerCase() !== key);
            ed.update({ groups: left } as Partial<VectorLayer>);
            ed.openPanel("color", left.length ? "vec0" : "fill");
          }}
        >
          <span className="color-chip none" aria-hidden="true" /> Remove this colour from the art
        </button>
      ) : null}
      {target === "fill" ? (
        <button type="button" className="cv-row-btn" onClick={() => set("#00000000")}>
          <span className="color-chip none" aria-hidden="true" /> No fill
        </button>
      ) : null}
      <h3 className="cv-sub">Default colours</h3>
      <div className="color-grid">
        {DEFAULT_COLORS.map((c) => (
          <Chip key={c} c={c} />
        ))}
      </div>
      {bindable ? (
        <>
          <h3 className="cv-sub">Team colour from the order</h3>
          <p className="cv-hint">Use the colour typed in each order row instead, so one design fits every team.</p>
          <select
            className="input"
            value={boundKey ?? ""}
            onChange={(e) => {
              const key = e.target.value || undefined;
              if (target === "background") ed.setPart({ backgroundKey: key });
              else ed.update({ colorKey: key } as Partial<TextLayer>);
            }}
          >
            <option value="">Always this colour</option>
            {colorFields.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </>
      ) : null}
    </>
  );
}

/* ---------------- Font ---------------- */

function FontTab({ ed }: { ed: Editor }) {
  const [q, setQ] = useState("");
  const t = ed.layer?.kind === "text" ? (ed.layer as TextLayer) : null;
  if (!t) return <p className="cv-hint">Select some text to change its font.</p>;
  const fonts = DESIGN_FONTS.filter((f) => f.label.toLowerCase().includes(q.trim().toLowerCase()));
  const weights = DESIGN_FONTS.find((f) => f.id === t.font)!.weights;
  const weightName = (w: number) => ({ 300: "Light", 400: "Regular", 500: "Medium", 600: "Semi bold", 700: "Bold", 800: "Extra bold", 900: "Black" })[w] ?? String(w);
  return (
    <>
      <label className="cv-search">
        <Search aria-hidden="true" />
        <input className="input" placeholder="Search fonts" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search fonts" />
      </label>
      <ul className="font-list" role="listbox" aria-label="Fonts">
        {fonts.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              role="option"
              aria-selected={t.font === f.id}
              className={t.font === f.id ? "on" : ""}
              style={{ fontFamily: `"${fontFamily(f.id)}"`, fontWeight: f.weights.includes(700) ? 700 : f.weights[0] }}
              onClick={() => ed.update({ font: f.id, weight: fontWeight(f.id, t.weight) } as Partial<TextLayer>)}
            >
              {f.label}
            </button>
          </li>
        ))}
      </ul>
      {weights.length > 1 ? (
        <>
          <h3 className="cv-sub">Weight</h3>
          <div className="chip-row">
            {weights.map((w) => (
              <button key={w} type="button" className={fontWeight(t.font, t.weight) === w ? "chip on" : "chip"} style={{ fontWeight: w }} onClick={() => ed.update({ weight: w } as Partial<TextLayer>)}>
                {weightName(w)}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}

/* ---------------- Effects ---------------- */

type EffectId = "none" | "shadow" | "lift" | "hollow" | "outline" | "neon";

function currentEffect(l: DesignLayer): EffectId {
  const stroke = l.kind === "text" ? (l as TextLayer).strokeWidth : l.kind === "shape" ? (l as ShapeLayer).strokeWidth : 0;
  if (l.kind === "vector" || l.kind === "image") return l.shadow ? (l.shadow.x === 0 && l.shadow.y === 0 ? "neon" : l.shadow.blur >= 0.2 ? "lift" : "shadow") : "none";
  const fill = l.kind === "text" ? (l as TextLayer).color : l.kind === "shape" ? (l as ShapeLayer).fill : "";
  if (fill.length === 9 && fill.endsWith("00") && stroke > 0) return "hollow";
  if (l.shadow && l.shadow.x === 0 && l.shadow.y === 0) return "neon";
  if (l.shadow && l.shadow.blur >= 0.2) return "lift";
  if (l.shadow) return "shadow";
  if (stroke > 0) return "outline";
  return "none";
}

function EffectsTab({ ed }: { ed: Editor }) {
  const l = ed.layer;
  if (!l) return <p className="cv-hint">Select something to add an effect.</p>;
  const isText = l.kind === "text";
  const t = l as TextLayer;
  const s = l as ShapeLayer;
  const effect = currentEffect(l);
  // An element's glow takes the colour most of it is in, not whichever piece happens to come first.
  const base = isText ? t.color : l.kind === "shape" ? s.fill : l.kind === "vector" ? ([...colourSwatches(l.groups)].sort((a, b) => b.share - a.share)[0]?.color ?? "#000000") : "#000000";
  const solid = base.length === 9 && base.endsWith("00") ? (isText ? t.strokeColor : s.strokeColor) : base.slice(0, 7);
  const strokable = l.kind === "text" || l.kind === "shape";
  const strokePatch = (w: number, c: string) => (strokable ? { strokeWidth: w, strokeColor: c } : {});
  const fillPatch = (c: string) => (isText ? { color: c } : l.kind === "shape" ? { fill: c } : {});

  const patchFor = (id: EffectId): Partial<DesignLayer> => {
    const reset = { shadow: undefined, ...(effect === "hollow" ? fillPatch(solid) : {}), ...(effect === "outline" || effect === "hollow" ? strokePatch(0, isText ? t.strokeColor : s.strokeColor) : {}) };
    const patches: Record<EffectId, Partial<DesignLayer>> = {
      none: reset,
      shadow: { ...reset, shadow: { color: "#00000080", x: 0.04, y: 0.06, blur: 0.08 } },
      lift: { ...reset, shadow: { color: "#0000004d", x: 0, y: 0.08, blur: 0.3 } },
      hollow: { ...reset, ...fillPatch("#00000000"), ...strokePatch(0.04, solid) },
      outline: { ...reset, ...strokePatch(0.05, solid.toLowerCase() === "#ffffff" ? "#1c1917" : "#ffffff") },
      neon: { ...reset, shadow: { color: `${solid}ff`, x: 0, y: 0, blur: 0.35 } },
    };
    return patches[id];
  };
  const apply = (id: EffectId) => ed.update(patchFor(id));
  const list: [EffectId, string][] = [
    ["none", "None"],
    ["shadow", "Shadow"],
    ["lift", "Lift"],
    ...(strokable ? ([["hollow", "Hollow"], ["outline", "Outline"]] as [EffectId, string][]) : []),
    ["neon", "Neon"],
  ];
  const stroke = isText ? t.strokeWidth : l.kind === "shape" ? s.strokeWidth : 0;
  return (
    <>
      <h3 className="cv-sub">Style</h3>
      <div className="fx-grid">
        {list.map(([id, label]) => (
          <button key={id} type="button" className={effect === id ? "fx-card on" : "fx-card"} aria-pressed={effect === id} onClick={() => apply(id)}>
            {isText ? (
              <span className={`fx-sample fx-${id}`} aria-hidden="true">
                Ag
              </span>
            ) : (
              // Elements and pictures preview as themselves, with the effect, on the part's colour.
              <span className="fx-sample fx-thumb" aria-hidden="true">
                <ElementThumb layer={{ ...l, ...patchFor(id), opacity: 1, hidden: false } as DesignLayer} background={ed.part?.background ?? null} size={72} aspect={ed.refAspect} />
              </span>
            )}
            {label}
          </button>
        ))}
      </div>
      {l.shadow ? (
        <div className="cv-form">
          <SliderField label="Offset" value={Math.round(Math.hypot(l.shadow.x, l.shadow.y) * 100)} min={0} max={50} suffix="%" onChange={(v) => {
            const len = Math.hypot(l.shadow!.x, l.shadow!.y) || 1;
            const dir = len === 1 && l.shadow!.x === 0 && l.shadow!.y === 0 ? { x: 0.55, y: 0.83 } : { x: l.shadow!.x / len, y: l.shadow!.y / len };
            ed.update({ shadow: { ...l.shadow!, x: (dir.x * v) / 100, y: (dir.y * v) / 100 } }, "live");
          }} onCommit={ed.settle} />
          <SliderField label="Blur" value={Math.round(l.shadow.blur * 100)} min={0} max={100} suffix="%" onChange={(v) => ed.update({ shadow: { ...l.shadow!, blur: v / 100 } }, "live")} onCommit={ed.settle} />
          <SliderField
            label="Transparency"
            value={Math.round((parseInt(l.shadow.color.slice(7) || "ff", 16) / 255) * 100)}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => ed.update({ shadow: { ...l.shadow!, color: `${l.shadow!.color.slice(0, 7)}${Math.round((v / 100) * 255).toString(16).padStart(2, "0")}` } }, "live")}
            onCommit={ed.settle}
          />
          <button type="button" className="cv-row-btn" onClick={() => ed.openPanel("color", "shadow")}>
            <span className="color-chip" style={{ background: l.shadow.color }} aria-hidden="true" /> Shadow colour
          </button>
        </div>
      ) : null}
      {stroke > 0 && strokable ? (
        <div className="cv-form">
          <SliderField label="Thickness" value={Math.round(stroke * 100)} min={1} max={30} suffix="%" onChange={(v) => ed.update({ strokeWidth: v / 100 } as Partial<TextLayer>, "live")} onCommit={ed.settle} />
          <button type="button" className="cv-row-btn" onClick={() => ed.openPanel("color", "stroke")}>
            <span className="color-chip" style={{ background: isText ? t.strokeColor : s.strokeColor }} aria-hidden="true" /> Outline colour
          </button>
        </div>
      ) : null}
      {!strokable ? (
        <p className="cv-hint">{l.kind === "vector" ? "Elements take shadow, lift and neon. Neon glows in the element's main colour." : "Pictures take shadow, lift and neon. Transparent PNG logos give the cleanest result."}</p>
      ) : null}
    </>
  );
}

/* ---------------- Pattern ---------------- */

function PatternTab({ ed }: { ed: Editor }) {
  // What gets the pattern: the selected shape, text or element (a background asset too), or with nothing selected, the
  // part's background.
  const layer = ed.layer?.kind === "shape" || ed.layer?.kind === "text" || ed.layer?.kind === "vector" ? (ed.layer as ShapeLayer | TextLayer | VectorLayer) : null;
  const onBackground = !ed.layer && !!ed.part;
  if (!layer && !onBackground) return <p className="cv-hint">Select a shape, text or element to give it a pattern or a fade, or click an empty spot of a part for its background.</p>;
  const l: PatternFill & { fill: string } = layer
    ? { ...layer, fill: layer.kind === "text" ? layer.color : layer.kind === "vector" ? mainColourOf(layer) : layer.fill }
    : { ...(ed.part!.backgroundPattern ?? {}), fill: ed.part!.background ?? "#00000000" };
  const patch = (p: Partial<PatternFill>, mode: "commit" | "live" = "commit") =>
    layer ? ed.update(p as Partial<DesignLayer>, mode) : ed.setPart({ backgroundPattern: { ...(ed.part!.backgroundPattern ?? {}), ...p } }, mode);
  const pick = (def: PatternDef | null) =>
    def
      ? patch({ pattern: def.kind, patternTile: def.tile, patternId: def.id, patternScale: def.scale, patternAngle: def.angle, patternFade: def.fade ? { ...def.fade } : l.patternFade, fill2: fill2Of(def) })
      : layer
        ? patch({ pattern: undefined, patternTile: undefined, patternId: undefined, patternFade: undefined })
        : ed.setPart({ backgroundPattern: undefined });
  // Show the choices on the part's own colour, so a white pattern is visible.
  const thumbBg = ed.part?.background ?? "#44403c";
  // A new pattern starts in a colour that shows on what it covers (white lines in white letters can't be seen).
  const firstFill2 = layer ? patternColourFor(l.fill, ed.part?.background ?? null) : patternColourFor(ed.part?.background ?? null, null);
  const fill2Of = (def: PatternDef) => l.fill2 ?? (def.kind === "gradient" ? "#000000" : firstFill2);
  const sample = (def: PatternDef): ShapeLayer | TextLayer | VectorLayer =>
    layer?.kind === "text"
      ? { ...layer, text: "Ag", uppercase: false, shrinkToFit: true, align: "center", opacity: 1, fill2: fill2Of(def) }
      : layer?.kind === "vector"
        ? // A small element previews as itself; a big one (a whole-part texture) as a square of its main colour, so dozens
          // of thumbnails stay quick.
          vectorWeight(layer) < 40_000
          ? { ...layer, opacity: 1, flipX: false, flipY: false, fill2: fill2Of(def) }
          : backgroundSample(mainColourOf(layer), fill2Of(def))
        : layer
          ? { ...(layer as ShapeLayer), opacity: 1, fill2: fill2Of(def) }
          : backgroundSample(ed.part!.background, fill2Of(def));
  const fillTarget: ColorTarget = layer ? (layer.kind === "text" ? "text" : layer.kind === "vector" ? "vecAll" : "fill") : "background";
  const fill2Target: ColorTarget = layer ? "fill2" : "background2";
  const fillLabel = layer ? (layer.kind === "text" ? "Text colour" : layer.kind === "vector" ? "Element colour" : "Background of the shape") : "Background colour";
  return (
    <>
      {onBackground ? <p className="cv-hint">This pattern covers the whole {ed.sel ? ed.partName(ed.sel.partId) : "part"}, behind your text and elements.</p> : null}
      {l.pattern ? (
        <div className="cv-form">
          <button type="button" className="cv-row-btn" onClick={() => ed.openPanel("color", fill2Target)}>
            <span className="color-chip" style={{ background: l.fill2 ?? "#ffffff" }} aria-hidden="true" /> {l.pattern === "gradient" ? "Fade to colour" : "Pattern colour"}
          </button>
          <button type="button" className="cv-row-btn" onClick={() => ed.openPanel("color", fillTarget)}>
            <span className={/^#[0-9a-f]{6}00$/i.test(l.fill) ? "color-chip none" : "color-chip"} style={/^#[0-9a-f]{6}00$/i.test(l.fill) ? undefined : { background: l.fill }} aria-hidden="true" /> {fillLabel}
          </button>
          {l.pattern !== "gradient" ? (
            <SliderField label={l.pattern === "radial" ? "Glow size" : l.pattern === "metallic" ? "Band width" : "Size"} value={Math.round((l.patternScale ?? 0.12) * 100)} min={2} max={l.pattern === "radial" || l.pattern === "metallic" ? 100 : 60} suffix="%" onChange={(v) => patch({ patternScale: v / 100 }, "live")} onCommit={ed.settle} />
          ) : null}
          {l.pattern !== "radial" ? (
            <SliderField label="Angle" value={Math.round(l.patternAngle ?? 0)} min={0} max={180} suffix="°" onChange={(v) => patch({ patternAngle: v }, "live")} onCommit={ed.settle} />
          ) : null}
          {l.pattern !== "gradient" && l.pattern !== "radial" && l.pattern !== "metallic" ? (
            <>
              <label className="cv-field">
                <span>Fade</span>
                <select
                  value={l.patternFade?.mode ?? "none"}
                  onChange={(e) => {
                    const mode = e.target.value;
                    patch({ patternFade: mode === "none" ? undefined : { mode: mode as "opacity" | "size", angle: l.patternFade?.angle ?? 270 } });
                  }}
                >
                  <option value="none">None</option>
                  <option value="size">Dissolve (pieces shrink away)</option>
                  <option value="opacity">Fade out</option>
                </select>
              </label>
              {l.patternFade ? (
                <SliderField label="Fades towards" value={Math.round(l.patternFade.angle)} min={0} max={359} suffix="°" onChange={(v) => patch({ patternFade: { ...l.patternFade!, angle: v } }, "live")} onCommit={ed.settle} />
              ) : null}
              {l.patternFade ? <p className="cv-hint">0° fades to the right, 90° down, 180° left, 270° up.</p> : null}
            </>
          ) : null}
        </div>
      ) : null}
      <PatternBrowser
        sample={sample}
        background={thumbBg}
        selectedId={l.patternId}
        onPick={pick}
        notify={ed.notify}
        madeFor={ed.madeFor}
        onClearMadeFor={() => ed.setMadeFor(null)}
        lead={
          <button type="button" className={!l.pattern ? "add-shape el on" : "add-shape el"} aria-pressed={!l.pattern} onClick={() => pick(null)}>
            <ElementThumb layer={{ ...sample(PATTERNS[0]), x: 0, y: 0, w: 1, h: 1, rotation: 0, shadow: undefined, opacity: 1, strokeWidth: 0, pattern: undefined } as DesignLayer} background={thumbBg} />
            None
          </button>
        }
      />
    </>
  );
}
/** The colour most of an element is in. */
function mainColourOf(layer: VectorLayer): string {
  const share = new Map<string, number>();
  for (const g of layer.groups) share.set(g.color, (share.get(g.color) ?? 0) + (g.share || 0));
  return [...share.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#000000";
}
/** How much drawing an element has (its outline text), to judge if it is cheap to preview many times. */
const vectorWeight = (layer: VectorLayer) => layer.groups.reduce((n, g) => n + g.d.length, 0);
/** A background pattern's thumbnail: a square of the pattern over the background colour. */
function backgroundSample(background: string | null, fill2: string): ShapeLayer {
  return { id: "background-sample", name: "Background", kind: "shape", shape: "rect", fill: background ?? "#00000000", fill2, radius: 0, strokeWidth: 0, strokeColor: "#000000", x: 0, y: 0, w: 1, h: 1, rotation: 0, opacity: 1, sizing: "stretch" };
}

