import { lazy, type ComponentType } from "react";

const loaders: Array<() => Promise<unknown>> = [];

/**
 * A page whose code is fetched the first time it is shown, so opening the app only loads the page in view.
 * Pages export a named component; `name` picks it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function page<M extends Record<string, any>, K extends keyof M>(load: () => Promise<M>, name: K): ComponentType {
  loaders.push(load);
  return lazy(async () => ({ default: (await load())[name] as ComponentType }));
}

/** Fetch every page's code once the app is idle, so later navigation shows no loading state. */
export function preloadPages() {
  const run = () => loaders.forEach((l) => void l().catch(() => undefined));
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}
