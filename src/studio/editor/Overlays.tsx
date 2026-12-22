import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDownToLine,
  ArrowUpToLine,
  BringToFront,
  ChevronRight,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Combine,
  CornerLeftDown,
  Eraser,
  Crop,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Layers,
  Lock,
  SendToBack,
  Trash2,
  Ungroup,
  Unlock,
  X,
} from "lucide-react";
import type { Editor } from "./types";

type Icon = typeof Copy;

/**
 * Right-click menu: every layer action in one place (as in Canva and Photoshop), grouped by what it does, with
 * Arrange and Align as submenus. Arrow keys move, → opens a submenu, Esc closes.
 */
export function ContextMenu({ ed, at, onClose }: { ed: Editor; at: { x: number; y: number }; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);
  const [sub, setSub] = useState<string | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setPos({ x: Math.min(at.x, window.innerWidth - r.width - 8), y: Math.min(at.y, window.innerHeight - r.height - 8) });
      el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    }
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("blur", onClose);
    };
  }, [at, onClose]);

  const l = ed.layer;
  const picked = ed.part ? ed.part.layers.filter((x) => ed.selectedIds.includes(x.id)) : [];
  const many = picked.length > 1;
  const grouped = picked.some((x) => x.groupId);
  const allClipped = picked.length > 0 && picked.every((x) => x.clip);
  const allHidden = picked.length > 0 && picked.every((x) => x.hidden);
  const below = l && ed.part ? ed.part.layers.findIndex((x) => x.id === l.id) > 0 : false;
  const erased = picked.some((x) => x.erase?.length);
  const locked = !!l?.locked;

  const item = (label: string, keys: string, Ico: Icon, run: () => void, disabled = false, danger = false) => (
    <button
      type="button"
      role="menuitem"
      className={danger ? "cv-menu-item danger" : "cv-menu-item"}
      disabled={disabled}
      onMouseEnter={() => setSub(null)}
      onClick={() => {
        run();
        onClose();
      }}
    >
      <Ico aria-hidden="true" />
      <span>{label}</span>
      <kbd>{keys}</kbd>
    </button>
  );
  const submenu = (id: string, label: string, Ico: Icon, disabled: boolean, children: ReactNode) => (
    <div className="cv-menu-sub" onMouseEnter={() => !disabled && setSub(id)}>
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={sub === id}
        className={sub === id ? "cv-menu-item open" : "cv-menu-item"}
        disabled={disabled}
        onClick={() => setSub(sub === id ? null : id)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            setSub(id);
            requestAnimationFrame(() => ref.current?.querySelector<HTMLButtonElement>(`[data-sub="${id}"] button:not(:disabled)`)?.focus());
          }
        }}
      >
        <Ico aria-hidden="true" />
        <span>{label}</span>
        <ChevronRight aria-hidden="true" className="cv-menu-caret" />
      </button>
      {sub === id ? (
        <div className={pos.x + 2 * 240 > window.innerWidth ? "cv-menu cv-menu-flyout left" : "cv-menu cv-menu-flyout"} role="menu" data-sub={id} aria-label={label}>
          {children}
        </div>
      ) : null}
    </div>
  );
  /** Up and down move between items; Esc closes the submenu first, then the menu. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (sub) {
        setSub(null);
        ref.current?.querySelector<HTMLButtonElement>(".cv-menu-item.open")?.focus();
      } else onClose();
      return;
    }
    if (e.key === "ArrowLeft" && sub) {
      e.preventDefault();
      setSub(null);
      ref.current?.querySelector<HTMLButtonElement>(".cv-menu-item.open")?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const scope = (document.activeElement?.closest("[role=menu]") as HTMLElement | null) ?? ref.current;
    const items = [...(scope?.querySelectorAll<HTMLButtonElement>(":scope > button:not(:disabled), :scope > .cv-menu-sub > button:not(:disabled)") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };

  return (
    <div ref={ref} className="cv-menu" role="menu" aria-label="Layer actions" style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()} onKeyDown={onKeyDown}>
      {item("Copy", "Ctrl+C", Copy, ed.copy, !l)}
      {item("Paste", "Ctrl+V", ClipboardPaste, ed.paste, !ed.canPaste || !ed.sel)}
      {item("Duplicate", "Ctrl+D", CopyPlus, ed.duplicate, !l)}
      {item("Delete", "Del", Trash2, ed.remove, !l, true)}
      <hr />
      {item("Group", "Ctrl+G", Group, ed.group, !many)}
      {item("Ungroup", "Ctrl+Shift+G", Ungroup, ed.ungroup, !grouped)}
      {item(allClipped ? "Release clipping mask" : "Create clipping mask", "Ctrl+Alt+G", CornerLeftDown, ed.toggleClip, !l)}
      {item(many ? "Merge layers" : "Merge down", "Ctrl+E", Combine, ed.merge, !l || (!many && !below))}
      {erased ? item("Clear eraser marks", "", Eraser, ed.clearErase) : null}
      <hr />
      {submenu(
        "arrange",
        "Arrange",
        Layers,
        !l,
        <>
          {item("Bring forward", "Ctrl+]", BringToFront, () => ed.arrange("forward"))}
          {item("Bring to front", "Ctrl+Alt+]", ArrowUpToLine, () => ed.arrange("front"))}
          {item("Send backward", "Ctrl+[", SendToBack, () => ed.arrange("backward"))}
          {item("Send to back", "Ctrl+Alt+[", ArrowDownToLine, () => ed.arrange("back"))}
        </>,
      )}
      {submenu(
        "align",
        many ? "Align each to part" : "Align to part",
        AlignCenterVertical,
        !l || locked,
        <>
          {item("Left", "", AlignStartVertical, () => ed.align("left"))}
          {item("Centre", "", AlignCenterVertical, () => ed.align("center"))}
          {item("Right", "", AlignEndVertical, () => ed.align("right"))}
          <hr />
          {item("Top", "", AlignStartHorizontal, () => ed.align("top"))}
          {item("Middle", "", AlignCenterHorizontal, () => ed.align("middle"))}
          {item("Bottom", "", AlignEndHorizontal, () => ed.align("bottom"))}
        </>,
      )}
      {item("Flip horizontal", "Shift+H", FlipHorizontal2, () => ed.flip("x"), !l || locked)}
      {item("Flip vertical", "Shift+V", FlipVertical2, () => ed.flip("y"), !l || locked)}
      {/* Pictures and elements can be cropped (the same as the Crop button, or a double-click). */}
      {item("Crop", "Double-click", Crop, ed.startCrop, !l || locked || many || (l.kind !== "image" && l.kind !== "vector" && l.kind !== "shape"))}
      <hr />
      {item(locked ? "Unlock" : "Lock", "", locked ? Unlock : Lock, ed.toggleLock, !l)}
      {item(allHidden ? "Show" : "Hide", "", allHidden ? Eye : EyeOff, ed.toggleHidden, !l)}
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Undo / Redo", "Ctrl+Z / Ctrl+Shift+Z"],
  ["Copy, paste, cut", "Ctrl+C, Ctrl+V, Ctrl+X"],
  ["Duplicate", "Ctrl+D"],
  ["Delete", "Delete or Backspace"],
  ["Edit text", "Double-click or Enter"],
  ["Nudge", "Arrow keys (Shift = 10 px)"],
  ["Bring forward / send backward", "Ctrl+] / Ctrl+["],
  ["Flip horizontal / vertical", "Shift+H / Shift+V"],
  ["Select the layer underneath", "Alt+click"],
  ["Select several layers", "Shift+click or Ctrl+click"],
  ["Select every layer on the part", "Ctrl+A"],
  ["Group / ungroup", "Ctrl+G / Ctrl+Shift+G"],
  ["Pick one layer inside a group", "Click it again"],
  ["Clipping mask (show inside the layer below)", "Ctrl+Alt+G"],
  ["Merge layers (one selected: merge down)", "Ctrl+E"],
  ["Eraser: erase the selected layer", "E"],
  ["Eraser: brush size / hardness / opacity", "[ ] / Shift+[ ] / 1–0"],
  ["Eraser: erase in a straight line", "Shift+click"],
  ["Keep proportions while resizing", "Hold Shift"],
  ["Rotate in 15° steps", "Hold Shift"],
  ["Move without snapping", "Hold Alt"],
  ["Zoom in / out / fit", "Ctrl+= / Ctrl+- / Ctrl+0"],
  ["Select tool / Pen / Edit points", "V / P / A"],
  ["Next pen: Pen, Curvature Pen, Freeform Pen", "Shift+P"],
  ["Curvature Pen: corner point / smooth again", "Double-click a point"],
  ["Move a whole path (Path Selection)", "Ctrl+Alt+drag"],
  ["Precise crosshair cursor", "Caps Lock"],
  ["Pen: corner point / curve", "Click / drag"],
  ["Pen: close the path / finish an open one", "Click the first point / Enter"],
  ["Pen: take back the last point", "Backspace"],
  ["Pen: sharp turn while curving · move the point", "Hold Alt · hold Space"],
  ["Pen: add / delete a point on a selected path", "Click a segment / a point"],
  ["Convert a point (corner ↔ curve)", "Alt+click / Alt+drag a point"],
  ["Edit points for a moment (with the Pen)", "Hold Ctrl"],
  ["Deselect", "Esc"],
  ["Show this list", "?"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="cv-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="cv-dialog" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <header>
          <h2>Keyboard shortcuts</h2>
          <button type="button" className="cv-tool" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        <dl className="kbd-list">
          {SHORTCUTS.map(([what, keys]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>
                <kbd>{keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
        <p className="cv-hint">On a Mac, use ⌘ Cmd in place of Ctrl.</p>
      </div>
    </div>
  );
}

const TIPS = [
  { title: "Add from the left", body: "Templates, elements, text and your logos are under Add in the left panel. Click to add, or drag straight onto a part." },
  { title: "Click to select, right-click for more", body: "The toolbar above the canvas changes with what you select. Right-click anything, or use ⋯ in Layers on the right, to group, clip and arrange." },
  { title: "Names fill in by themselves", body: "{name} and {number} are filled from each order row. Open Player fields to try the design with other names." },
];
const TIP_KEY = "shuzee.studio.tips.v1";

/** Three short tips for a first visit; never shown again once closed. */
export function FirstTips() {
  const [step, setStep] = useState(() => (localStorage.getItem(TIP_KEY) ? -1 : 0));
  if (step < 0) return null;
  const done = () => {
    localStorage.setItem(TIP_KEY, "1");
    setStep(-1);
  };
  const tip = TIPS[step];
  return (
    <div className="cv-tip" role="status" aria-live="polite">
      <span className="cv-tip-step">
        {step + 1} of {TIPS.length}
      </span>
      <strong>{tip.title}</strong>
      <p>{tip.body}</p>
      <div className="cv-tip-actions">
        <button type="button" className="btn sm ghost" onClick={done}>
          Skip
        </button>
        <button type="button" className="btn sm primary" onClick={() => (step + 1 < TIPS.length ? setStep(step + 1) : done())}>
          {step + 1 < TIPS.length ? "Next" : "Got it"}
        </button>
      </div>
    </div>
  );
}
