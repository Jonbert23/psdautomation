import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";

export interface CardMenuItem {
  label: string;
  icon: LucideIcon;
  run: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** A rule above this item. */
  split?: boolean;
  title?: string;
}

/** A ⋯ button with a small menu under it. Closes on a pick, a click outside or Esc. */
export function CardMenu({ label, items }: { label: string; items: CardMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) {
        if (e instanceof KeyboardEvent) e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", close, true);
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>(".pj-menu button:not(:disabled)")?.focus());
    return () => {
      document.removeEventListener("pointerdown", close, true);
      document.removeEventListener("keydown", close, true);
    };
  }, [open]);
  return (
    <div className="pj-more" ref={wrap}>
      <button
        type="button"
        className="pj-icon"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <MoreHorizontal aria-hidden="true" />
      </button>
      {open ? (
        <div className="pj-menu" role="menu" onClick={(e) => e.stopPropagation()}>
          {items.map(({ label: l, icon: Icon, run, disabled, danger, split, title }) => (
            <div key={l} role="none">
              {split ? <hr /> : null}
              <button
                type="button"
                role="menuitem"
                className={danger ? "danger" : undefined}
                disabled={disabled}
                title={title}
                onClick={() => {
                  setOpen(false);
                  run();
                }}
              >
                <Icon aria-hidden="true" /> {l}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
