/**
 * Draws expensive thumbnails a few at a time, so a long list never draws everything in one frame.
 *
 * - Jobs run on animation frames within a small time budget (at least one per frame), so scrolling stays smooth.
 * - The job nearest the visible area goes first; a job whose tile scrolled away before its turn can be cancelled.
 * - Nothing draws until the web fonts are ready, so lettering is drawn once in the right font.
 * - Finished drawings are kept (most recent first, capped), so a tile shown again appears at once.
 */

const BUDGET_MS = 8;
/** Drawings handed to background workers and not back yet; more wait their turn, nearest first. */
const MAX_IN_FLIGHT = 4;
const CACHE_MAX = 240;

interface Job {
  el: Element;
  run: () => void | Promise<unknown>;
  done: boolean;
}

let inFlight = 0;

const queue: Job[] = [];
let scheduled = false;
let fontsReady = false;
let waitingForFonts = false;

/** How far a tile is from being seen: tiles on screen first (top to bottom), then by distance from the screen. */
function rank(el: Element): number {
  const r = el.getBoundingClientRect();
  const h = window.innerHeight;
  if (r.bottom >= 0 && r.top <= h) return Math.max(0, r.top);
  return h + (r.top > h ? r.top - h : -r.bottom);
}

function pump(): void {
  scheduled = false;
  const start = performance.now();
  if (queue.length > 1) {
    const ranks = new Map(queue.map((j) => [j, rank(j.el)]));
    queue.sort((a, b) => ranks.get(a)! - ranks.get(b)!);
  }
  let ran = 0;
  while (queue.length && inFlight < MAX_IN_FLIGHT && (ran === 0 || performance.now() - start < BUDGET_MS)) {
    const job = queue.shift()!;
    if (job.done) continue;
    job.done = true;
    ran++;
    try {
      const pending = job.run();
      if (pending) {
        inFlight++;
        pending
          .catch((err) => console.error("thumbnail failed", err))
          .finally(() => {
            inFlight--;
            if (queue.length) schedule();
          });
      }
    } catch (err) {
      console.error("thumbnail failed", err);
    }
  }
  if (queue.length && inFlight < MAX_IN_FLIGHT) schedule();
}

function schedule(): void {
  if (scheduled) return;
  if (!fontsReady) {
    if (waitingForFonts) return;
    waitingForFonts = true;
    const fonts = typeof document !== "undefined" ? document.fonts?.ready : undefined;
    const go = () => {
      fontsReady = true;
      waitingForFonts = false;
      schedule();
    };
    if (fonts) fonts.then(go, go);
    else go();
    return;
  }
  scheduled = true;
  requestAnimationFrame(pump);
}

/** Queues a drawing for a tile. Returns a function that cancels it if it hasn't run yet. */
export function queueThumb(el: Element, run: () => void | Promise<unknown>): () => void {
  const job: Job = { el, run, done: false };
  queue.push(job);
  schedule();
  return () => {
    if (job.done) return;
    job.done = true;
    const i = queue.indexOf(job);
    if (i >= 0) queue.splice(i, 1);
  };
}

/** Finished drawings, keyed by what they show. */
const cache = new Map<unknown, Map<string, HTMLCanvasElement>>();
let cached = 0;

export function cachedThumb(owner: unknown, key: string): HTMLCanvasElement | undefined {
  const byKey = cache.get(owner);
  const hit = byKey?.get(key);
  if (hit && byKey) {
    // Most recently used last, so the oldest is dropped first.
    cache.delete(owner);
    cache.set(owner, byKey);
  }
  return hit;
}

export function keepThumb(owner: unknown, key: string, canvas: HTMLCanvasElement): void {
  let byKey = cache.get(owner);
  if (!byKey) {
    byKey = new Map();
    cache.set(owner, byKey);
  }
  if (!byKey.has(key)) cached++;
  byKey.set(key, canvas);
  while (cached > CACHE_MAX && cache.size > 1) {
    const [oldest, entries] = cache.entries().next().value as [unknown, Map<string, HTMLCanvasElement>];
    cached -= entries.size;
    cache.delete(oldest);
  }
}
