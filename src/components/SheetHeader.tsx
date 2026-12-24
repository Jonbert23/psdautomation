import { useId, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";

/**
 * The top of a page, after Canva's: a soft colour wash, a big centred title and one big search box, with
 * filter pills or tabs under it. Every main page opens the same way, so people always know where to look.
 */
export interface SheetSearch {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Called on Enter (e.g. Home sends the words to Projects). */
  onSubmit?: (value: string) => void;
  label?: string;
}

export function SheetHeader({
  title,
  description,
  search,
  tabs,
  children,
  actions,
  size = "md",
}: {
  title: ReactNode;
  description?: ReactNode;
  search?: SheetSearch;
  /** Pill tabs above the search, e.g. Home / Templates. */
  tabs?: { to: string; label: string; icon?: ReactNode; current: boolean }[];
  /** Under the search: filter pills or category pills. */
  children?: ReactNode;
  /** Buttons under the title when the page has no search (Settings, Account). */
  actions?: ReactNode;
  size?: "lg" | "md" | "sm";
}) {
  const id = useId();
  function submit(event: FormEvent) {
    event.preventDefault();
    search?.onSubmit?.(search.value);
  }
  return (
    <header className={`sheet-head ${size}`} aria-labelledby={id}>
      <h1 id={id} className="sheet-title">
        {title}
      </h1>
      {description ? <p className="sheet-lede">{description}</p> : null}
      {tabs?.length ? (
        <nav className="sheet-tabs" aria-label="Search in">
          {tabs.map((t) => (
            <Link key={t.to} to={t.to} className="sheet-tab" aria-current={t.current ? "page" : undefined}>
              {t.icon}
              {t.label}
            </Link>
          ))}
        </nav>
      ) : null}
      {search ? (
        <form className="sheet-search" role="search" onSubmit={submit}>
          <Search aria-hidden="true" />
          <input
            type="search"
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.placeholder}
            aria-label={search.label ?? search.placeholder}
          />
          {search.value ? (
            <button type="button" className="sheet-search-clear" aria-label="Clear search" onClick={() => search.onChange("")}>
              <X aria-hidden="true" />
            </button>
          ) : null}
        </form>
      ) : null}
      {children ? <div className="sheet-pills">{children}</div> : null}
      {actions ? <div className="sheet-actions">{actions}</div> : null}
    </header>
  );
}

/** A Canva filter pill: a native select dressed as a rounded pill with a ▾, filled when it narrows the list. */
export function FilterPill({
  label,
  value,
  onChange,
  options,
  all,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** The option that means "no filter". */
  all: string;
}) {
  const on = value !== all;
  return (
    <label className={on ? "fpill on" : "fpill"}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.value === all ? label : o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A section heading with an optional "See all" and a fold button, like Canva's Recents / Folders / Designs. */
export function SheetSection({
  title,
  action,
  children,
  id,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  const hid = useId();
  return (
    <section className="sheet-section" aria-labelledby={hid} id={id}>
      <div className="sheet-section-head">
        <h2 id={hid} tabIndex={id ? -1 : undefined}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
