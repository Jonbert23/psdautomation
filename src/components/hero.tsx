import { useId, type ReactNode } from "react";

/** Artwork arrangement for the banner. Each module gets its own composition of the same four shapes. */
export type HeroArt = "home" | "layouts" | "designs" | "orders" | "runs" | "help" | "settings" | "account";

/**
 * The dark intro banner used at the top of every module (Home pattern):
 * eyebrow, title, one or two sentences, the module's main actions, and abstract garment-piece art.
 */
export function HeroBanner({
  eyebrow,
  title,
  children,
  actions,
  art = "home",
  compact = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  art?: HeroArt;
  compact?: boolean;
}) {
  const id = useId();
  void eyebrow; // Kept in the props for callers; the kit-wall banners no longer show a label above the title.
  return (
    <section className={compact ? "welcome-banner compact" : "welcome-banner"} data-art={art} aria-labelledby={id}>
      <div className="welcome-copy">
        <h2 id={id}>{title}</h2>
        {children ? <p>{children}</p> : null}
        {actions ? <div className="welcome-actions">{actions}</div> : null}
      </div>
      <div className="welcome-art" aria-hidden="true">
        <span className="shape tall" />
        <span className="shape wide" />
        <span className="shape slim" />
        <span className="shape small" />
      </div>
    </section>
  );
}

export function FolderGrid({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="folder-grid" role={label ? "list" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

/**
 * A folder-shaped card: back sheet with a tab, a paper sheet inside, and a front panel that tilts open on hover/focus.
 * When `onOpen` is given, the top of the folder is one button that opens the item; `foot` holds secondary actions.
 */
export function FolderCard({
  label,
  title,
  badge,
  detail,
  meta,
  children,
  thumb,
  foot,
  onOpen,
  listItem = false,
}: {
  label?: ReactNode;
  title: ReactNode;
  badge?: ReactNode;
  detail?: ReactNode;
  /** Quiet line under the detail, e.g. "Edited 2 h ago". */
  meta?: ReactNode;
  children?: ReactNode;
  /** A picture under the text, e.g. the layout's garment parts. */
  thumb?: ReactNode;
  foot?: ReactNode;
  onOpen?: () => void;
  listItem?: boolean;
}) {
  const body = (
    <>
      <span className="folder-top">
        <span className="folder-cat">{label}</span>
        {badge}
      </span>
      <span className="folder-name">{title}</span>
      {detail ? <span className="folder-detail">{detail}</span> : null}
      {meta ? <span className="folder-meta">{meta}</span> : null}
      {thumb}
      {children}
    </>
  );
  return (
    <article className="folder-card" role={listItem ? "listitem" : undefined}>
      <span className="folder-back" aria-hidden="true" />
      <span className="folder-paper" aria-hidden="true" />
      <div className="folder-face">
        {onOpen ? (
          <button type="button" className="folder-open" onClick={onOpen}>
            {body}
          </button>
        ) : (
          <div className="folder-open">{body}</div>
        )}
        {foot ? <div className="folder-foot">{foot}</div> : null}
      </div>
    </article>
  );
}

export function FolderSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="folder-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="folder-card">
          <span className="folder-back" />
          <div className="folder-face">
            <span className="skeleton" style={{ height: 10, width: "40%" }} />
            <span className="skeleton" style={{ height: 16, width: "75%" }} />
            <span className="skeleton" style={{ height: 10, width: "60%" }} />
            <span className="skeleton" style={{ height: 28, width: 64, marginTop: "auto", alignSelf: "flex-end" }} />
          </div>
        </div>
      ))}
    </div>
  );
}
