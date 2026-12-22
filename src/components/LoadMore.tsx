import { useEffect, useRef, useState, type ReactNode } from "react";

/** How many items of a long list to show; starts over at one page whenever `reset` changes. */
export function usePaged(page: number, reset: readonly unknown[]): [number, (n: number | ((n: number) => number)) => void] {
  const [shown, setShown] = useState(page);
  useEffect(() => setShown(page), reset); // eslint-disable-line react-hooks/exhaustive-deps
  return [shown, setShown];
}

/**
 * Sits at the end of a paged list and adds the next page as it comes near the screen, so a long list arrives as
 * it is scrolled instead of all at once. The button does the same for keyboard users and when observing isn't possible.
 */
export function LoadMore({ hasMore, onMore, label }: { hasMore: boolean; onMore: () => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onMore);
  latest.current = onMore;
  useEffect(() => {
    const el = ref.current;
    if (!el || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) latest.current();
    }, { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  });
  if (!hasMore) return null;
  return (
    <div ref={ref} className="tpl-more-sentinel">
      <button type="button" className="link-btn" onClick={onMore}>
        {label}
      </button>
    </div>
  );
}

/**
 * The first `page` items of a list, growing by a page as the end scrolls into view. Render `more` right after the
 * list. Filters and searches go in `reset`, so a new result starts again at the top.
 */
export function usePagedList<T>(items: readonly T[], page: number, reset: readonly unknown[]): { visible: readonly T[]; more: ReactNode } {
  const [count, setCount] = usePaged(page, reset);
  const hasMore = items.length > count;
  return {
    visible: hasMore ? items.slice(0, count) : items,
    more: <LoadMore hasMore={hasMore} onMore={() => setCount((c) => c + page)} label={`Show ${Math.min(page, items.length - count)} more`} />,
  };
}
