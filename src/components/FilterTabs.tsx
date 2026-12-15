import { useRef, type KeyboardEvent } from "react";

/** Single-select filter pills with roving arrow-key focus. */
export function FilterTabs({
  value,
  onChange,
  items,
  label = "Categories",
}: {
  value: string;
  onChange: (id: string) => void;
  items: { id: string; label: string; count?: number }[];
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const index = items.findIndex((i) => i.id === value);
    const next = items[(index + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
    if (!next) return;
    onChange(next.id);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
    event.preventDefault();
  }

  return (
    <div ref={ref} className="filter-tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="tab"
            onClick={() => onChange(item.id)}
          >
            {item.label}
            {item.count !== undefined ? <span className="num">{item.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
