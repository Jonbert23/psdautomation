import { useEffect, useState, type KeyboardEvent } from "react";
import { BrandMark } from "../../components/BrandMark";
import { ArrowLeft, Grid3x3, Keyboard, LayoutTemplate, Move, Plus, Shapes, Type, Upload, UserRound, Wallpaper, WandSparkles, X } from "lucide-react";
import { GeneratePanel } from "./GeneratePanel";
import { SidePanel } from "./SidePanel";
import type { Editor, PanelTab } from "./types";

/** The left menu, top to bottom, as the Studio has always had it. */
export const RAIL: { tab: PanelTab; label: string; Icon: typeof Plus }[] = [
  { tab: "design", label: "Design", Icon: LayoutTemplate },
  { tab: "generate", label: "Generate", Icon: WandSparkles },
  { tab: "elements", label: "Elements", Icon: Shapes },
  { tab: "backgrounds", label: "Backgrounds", Icon: Wallpaper },
  { tab: "patterns", label: "Patterns", Icon: Grid3x3 },
  { tab: "text", label: "Text", Icon: Type },
  { tab: "uploads", label: "Uploads", Icon: Upload },
  { tab: "fields", label: "Fields", Icon: UserRound },
  { tab: "position", label: "Position", Icon: Move },
];
/** Panels the toolbar above the canvas opens (colour, font, pattern, effects): no menu item of their own. */
export const PROPERTY_TABS: PanelTab[] = ["properties", "color", "font", "effects", "pattern"];

const TITLES: Partial<Record<PanelTab, string>> = {
  design: "Templates",
  generate: "Generate",
  elements: "Elements",
  backgrounds: "Backgrounds",
  patterns: "Patterns",
  text: "Text",
  uploads: "Uploads",
  fields: "Player fields",
  position: "Position",
};

/** Up and down move along the menu, as a vertical tablist should. */
function railKeys(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const tabs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const next = tabs[(i + (e.key === "ArrowDown" ? 1 : tabs.length - 1)) % tabs.length];
  next.focus();
  next.click();
}

/**
 * The left card: the Studio's menu down the left edge and the open panel beside it. Clicking the open item folds
 * the panel away (and clicking any item opens it again), so the canvas can take the room.
 */
export function Inspector({
  ed,
  tab,
  ping = 0,
  setTab,
  onShortcuts,
  back,
}: {
  ed: Editor;
  tab: PanelTab;
  /** Changes on every press of a property button (Effects, Position, a colour…), even the same one again. */
  ping?: number;
  setTab: (t: PanelTab) => void;
  onShortcuts: () => void;
  back: { label: string; run: () => void };
}) {
  const [open, setOpen] = useState(true);
  const current = tab;
  // The toolbar above the canvas opens colour, font… here: show the panel when it does, every time (a press on the
  // canvas folds the panel away, and pressing the same button again must bring it back).
  useEffect(() => setOpen(true), [tab, ping]);
  // A press on the canvas closes the floating panel, so it's out of the way while you work there.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.(".cv-stage")) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);
  return (
    <aside className={open ? "cv-card cv-inspector" : "cv-card cv-inspector folded"} aria-label="Studio panels">
      <nav className="insp-vrail" aria-label="Studio panels">
        {/* The SHUZEE mark doubles as the way back. */}
        <button type="button" className="insp-back" onClick={back.run} title={back.label} aria-label={back.label}>
          <span className="insp-back-mark">
            <BrandMark />
          </span>
          <ArrowLeft aria-hidden="true" className="insp-back-arrow" />
        </button>
        <div role="tablist" aria-orientation="vertical" aria-label="Panels" onKeyDown={railKeys}>
          {RAIL.map(({ tab: t, label, Icon }) => {
            const on = open && current === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={on}
                tabIndex={current === t ? 0 : -1}
                className={on ? "on" : ""}
                title={on ? `Hide ${label}` : label}
                onClick={() => {
                  if (on) setOpen(false);
                  else {
                    setOpen(true);
                    setTab(t);
                  }
                }}
              >
                <span className="cv-rail-icon">
                  <Icon aria-hidden="true" />
                </span>
                {label}
              </button>
            );
          })}
        </div>
        <button type="button" className="insp-vrail-foot" onClick={onShortcuts} title="Keyboard shortcuts (?)">
          <span className="cv-rail-icon">
            <Keyboard aria-hidden="true" />
          </span>
          Shortcuts
        </button>
      </nav>

      {open ? (
        <div className="insp-main">
          {PROPERTY_TABS.includes(current) ? (
            <SidePanel ed={ed} tab={current} embedded onClose={() => setOpen(false)} />
          ) : (
            <>
              <header className="cv-panel-head insp-head">
                <h2>{TITLES[current]}</h2>
                <button type="button" className="cv-tool" aria-label="Hide panel" title="Hide panel" onClick={() => setOpen(false)}>
                  <X aria-hidden="true" />
                </button>
              </header>
              {current === "generate" ? <GeneratePanel ed={ed} /> : <SidePanel ed={ed} tab={current} embedded />}
            </>
          )}
        </div>
      ) : null}
    </aside>
  );
}
