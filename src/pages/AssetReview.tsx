import { madeForLabel } from "@shared/madeFor";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, FileUp, FlipHorizontal2, Grid2x2, Keyboard, Library, MessageSquareText, RotateCcw, ScanLine, Search, Sparkles, X, ZoomIn } from "lucide-react";
import { Banner, Dialog, EmptyState, PageHeader, useFeedback } from "../components/kit";
import { api } from "../lib/api";
import { plural } from "../lib/format";
import { useTemplates } from "../studio/templates";
import { loadImportedLibrary } from "../studio/importedLibrary";
import { SHAPE_GROUPS, BACKGROUND_GROUPS, PATTERN_GROUPS } from "@shared/elements";
import { TEMPLATE_GROUPS, type DesignTemplate } from "@shared/designTemplates";
import { templateFrontSvg } from "@shared/vectorImport/svgOut";
import { batchStage, GENERATED_BATCH_PREFIX, libraryId, tally, toAdditions, type ReviewBatch, type ReviewBatchState, type ReviewItem, type ReviewStatus } from "@shared/review";
import { reviewPreview } from "../lib/reviewPreview";
import { backgroundGroupFor, generatedName, generatedTemplate, guessCategory, isPlaceholderName } from "@shared/generatedTemplate";
import { categoryOf } from "@shared/templateCategories";
import { vectorArtOf } from "@shared/generator";
import { readDesignInBackground } from "../studio/vectorImportClient";

/**
 * Template admin: look over new assets before they join the library: those a batch import pulled out of design
 * files, and those Claude made (scripts/library/review.py sends them). Approve them, reject them (or for Claude's,
 * ask for changes), then add the approved ones to the library. Claude reads the verdicts and notes back.
 */

type Filter = "open" | ReviewStatus | "all";

const VERDICT: Record<ReviewStatus, { label: string; short: string; key: string; tone: string }> = {
  approved: { label: "Approve", short: "Approved", key: "A", tone: "ok" },
  changes: { label: "Ask for changes", short: "Changes", key: "C", tone: "warn" },
  rejected: { label: "Reject", short: "Rejected", key: "R", tone: "bad" },
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: "open", label: "To review" },
  { id: "approved", label: "Approved" },
  { id: "changes", label: "Changes" },
  { id: "rejected", label: "Rejected" },
  { id: "all", label: "All" },
];

/** Ink colours to try the artwork in: its own, then the usual jersey inks. */
const INKS = ["original", "#1c1917", "#ffffff", "#c2410c", "#1d4ed8", "#ca8a04"] as const;
const GROUNDS = [
  { id: "paper", label: "Paper", color: "#fafaf8" },
  { id: "dark", label: "Dark jersey", color: "#1c1917" },
  { id: "navy", label: "Navy jersey", color: "#14213d" },
  { id: "red", label: "Red jersey", color: "#9f1239" },
] as const;

interface ViewOpts {
  ink: (typeof INKS)[number];
  ground: (typeof GROUNDS)[number]["id"];
  outline: boolean;
  mirror: boolean;
  grid: boolean;
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);

/** The artwork as SVG: recoloured, as outlines (to judge line widths), or with its mirror copy beside it. */
function ArtView({ item, opts, className }: { item: ReviewItem; opts: ViewOpts; className?: string }) {
  const pid = useMemo(() => `rv-${Math.random().toString(36).slice(2)}`, []);
  if (item.kind === "template" && item.template) return <TemplateView template={item.template} label={item.label} className={className} />;
  const ink = (c: string) => (opts.ink === "original" ? c : opts.ink);
  const paint = (c: string, even?: boolean) =>
    opts.outline
      ? { fill: "none", stroke: ink(c), strokeWidth: 1.25, vectorEffect: "non-scaling-stroke" as const, fillRule: even ? ("evenodd" as const) : undefined }
      : { fill: ink(c), fillRule: even ? ("evenodd" as const) : undefined };

  if (item.kind === "pattern" && item.tile) {
    const { w, h, d } = item.tile;
    const size = Math.max(w, h) * 4;
    return (
      <svg className={className} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${item.label}, pattern`}>
        <defs>
          <pattern id={pid} width={w} height={h} patternUnits="userSpaceOnUse">
            <path d={d} {...paint(opts.ink === "original" ? "#1c1917" : opts.ink)} />
          </pattern>
        </defs>
        <rect width={size} height={size} fill={`url(#${pid})`} />
      </svg>
    );
  }
  const art = item.art!;
  const gap = art.vw * 0.12;
  const width = opts.mirror ? art.vw * 2 + gap : art.vw;
  const body = art.groups.map((g, i) => <path key={i} d={g.d} {...paint(g.color, g.evenOdd)} opacity={g.opacity} />);
  return (
    <svg className={className} viewBox={`0 0 ${width} ${art.vh}`} role="img" aria-label={opts.mirror ? `${item.label}, with its mirrored copy` : item.label}>
      <g>{body}</g>
      {opts.mirror ? <g transform={`translate(${width} 0) scale(-1 1)`}>{body}</g> : null}
    </svg>
  );
}

/** A template: its front as designed (the vector artwork on its background colour), as an image. */
function TemplateView({ template, label, className }: { template: DesignTemplate; label: string; className?: string }) {
  const url = useMemo(() => {
    const svg = templateFrontSvg(template.snapshot?.front, template.colors[0]);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [template]);
  return <img className={["rv-tpl", className].filter(Boolean).join(" ")} src={url} alt={`${label}, design template`} decoding="async" draggable={false} />;
}

function groundColor(id: ViewOpts["ground"]) {
  return GROUNDS.find((g) => g.id === id)!.color;
}

/** The artwork's colours: from the artwork, or from the list's light copy of the item. */
const colorsOf = (item: ReviewItem): string[] => item.art?.groups.map((g) => g.color) ?? item.colors ?? [];

/** Inks that would vanish on the chosen ground get the paper ground instead, so a thumbnail is never blank. */
function cardOpts(item: ReviewItem): ViewOpts {
  const colors = colorsOf(item);
  return { ink: "original", ground: "paper", outline: false, mirror: false, grid: false, ...(item.kind !== "template" && colors.length && colors.every(isNearWhite) ? { ground: "dark" as const } : {}) };
}

/** Artwork that would vanish on paper: white, cream, pale grey. */
function isNearWhite(c: string): boolean {
  const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return Math.min(...v) > 215;
}

const isDarkInk = (c: string) => {
  const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114 < 110;
};

/** A new background; dark artwork in its own colours switches to white ink on a dark jersey (and back), so it stays visible. */
function pickGround(o: ViewOpts, ground: ViewOpts["ground"], item: ReviewItem): ViewOpts {
  const colors = colorsOf(item);
  const darkArt = item.kind === "pattern" || (item.kind !== "template" && colors.length > 0 && colors.every(isDarkInk));
  if (ground !== "paper" && darkArt && (o.ink === "original" || isDarkInk(o.ink))) return { ...o, ground, ink: "#ffffff" };
  if (ground === "paper" && o.ink === "#ffffff") return { ...o, ground, ink: "original" };
  return { ...o, ground };
}

function StatusPill({ status }: { status?: ReviewStatus }) {
  if (!status) return <span className="badge plain">To review</span>;
  const v = VERDICT[status];
  return <span className={`badge ${v.tone}`}>{v.short}</span>;
}

/** Segmented progress: approved / changes / rejected / still open. */
function ProgressMeter({ state }: { state: ReviewBatchState }) {
  const t = tally(state);
  const part = (n: number) => `${(n / Math.max(1, t.total)) * 100}%`;
  return (
    <div className="rv-meter" role="img" aria-label={`${t.approved} approved, ${t.changes} need changes, ${t.rejected} rejected, ${t.open} to review`}>
      <span className="ok" style={{ width: part(t.approved) }} />
      <span className="warn" style={{ width: part(t.changes) }} />
      <span className="bad" style={{ width: part(t.rejected) }} />
    </div>
  );
}

/** Where a batch came from: a batch import of a design file, or Claude (scripts/library/review.py). */
const fromImport = (b: ReviewBatchState["batch"]) => b.id.startsWith("imp-") || b.id.startsWith(GENERATED_BATCH_PREFIX) || b.items.some((i) => !!i.source);
const fromGenerator = (b: ReviewBatchState["batch"]) => b.id.startsWith(GENERATED_BATCH_PREFIX);

/** True once the element has come near the screen (and stays true). */
function useNear<T extends Element>(): [(el: T | null) => void, boolean] {
  const [el, setEl] = useState<T | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") return setNear(true);
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, near]);
  return [setEl, near];
}

/**
 * A card's picture: the item's small saved preview. Missing, it is drawn once from the whole item (when the batch
 * has loaded and the card is near the screen) and kept. Dark artwork on a dark ground shows in white, as the
 * inspector does.
 */
function CardPicture({ item, full, preview, opts, cacheKey, onMade }: { item: ReviewItem; full?: ReviewItem; preview?: string; opts: ViewOpts; cacheKey?: string; onMade?: (id: string, url: string) => void }) {
  const [ref, near] = useNear<HTMLSpanElement>();
  useEffect(() => {
    if (preview || !full || !near || !onMade || !cacheKey) return;
    let alive = true;
    void reviewPreview(cacheKey, full).then((url) => alive && url && onMade(item.id, url));
    return () => {
      alive = false;
    };
  }, [preview, full, near, item.id, cacheKey, onMade]);
  if (!preview) return <span ref={ref} className="rv-pic-wait" aria-hidden="true" />;
  const white = item.kind !== "template" && opts.ink === "#ffffff";
  return <img className={white ? "rv-pic white" : "rv-pic"} src={preview} alt={item.kind === "template" ? `${item.label}, design template` : item.label} decoding="async" draggable={false} />;
}

type RailFilter = "waiting" | "to-add" | "done" | "all";
const RAIL_FILTERS: { id: RailFilter; label: string }[] = [
  { id: "waiting", label: "Waiting" },
  { id: "to-add", label: "Ready to add" },
  { id: "done", label: "Done" },
  { id: "all", label: "All" },
];
type Density = "s" | "m" | "l";
const KIND_LABEL: Record<ReviewItem["kind"], string> = { template: "Template", element: "Element", background: "Background", pattern: "Pattern" };

/** A card's view on the chosen ground, keeping the artwork visible (white art on paper gets the dark ground). */
function viewOn(item: ReviewItem, ground: ViewOpts["ground"]): ViewOpts {
  const base = cardOpts(item);
  return ground === "paper" ? base : pickGround(base, ground, item);
}

function BatchRow({ state, on, onPick, pic }: { state: ReviewBatchState; on: boolean; onPick: () => void; pic: (it: ReviewItem) => string | undefined }) {
  const t = tally(state);
  const st = batchStage(t);
  const imp = fromImport(state.batch);
  const source = fromGenerator(state.batch) ? "Design generator" : imp ? (state.batch.items.find((i) => i.source)?.source ?? "Imported file") : "Made by Claude";
  return (
    <li>
      <button type="button" className={on ? "rv-row on" : "rv-row"} aria-current={on ? "true" : undefined} onClick={onPick}>
        <span className={`rv-row-strip n${Math.min(3, state.batch.items.length)}`} aria-hidden="true">
          {state.batch.items.slice(0, 3).map((it) => {
            const o = viewOn(it, "paper");
            return (
              <span key={it.id} style={{ background: groundColor(o.ground) }}>
                <CardPicture item={it} preview={pic(it)} opts={o} />
              </span>
            );
          })}
        </span>
        <span className="rv-row-text">
          <span className="rv-row-title">{state.batch.title}</span>
          <span className="rv-row-meta">
            {imp && !fromGenerator(state.batch) ? <FileUp aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
            <span className="rv-row-source">{source}</span>
          </span>
        </span>
        <span className={`rv-row-count ${st}`} title={st === "waiting" ? `${t.open} to review` : st === "to-add" ? `${t.toAdd} approved, not in the library yet` : "Done"}>
          {st === "done" ? <Check aria-hidden="true" /> : st === "waiting" ? t.open : t.toAdd}
          <span className="sr-only">{st === "waiting" ? " to review" : st === "to-add" ? " to add" : " done"}</span>
        </span>
      </button>
    </li>
  );
}

export function AssetReviewPage() {
  const { canManage, list: templateList } = useTemplates();
  // Names already used by templates, so generated designs get names of their own.
  const templateNames = useRef(new Set<string>());
  templateNames.current = new Set(templateList.map((t) => t.name));
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const [batches, setBatches] = useState<ReviewBatchState[] | null>(null);
  const [skipped, setSkipped] = useState<{ folder: string; reason: string }[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("open");
  const [rail, setRail] = useState<RailFilter>("waiting");
  const [search, setSearch] = useState("");
  const [ground, setGround] = useState<ViewOpts["ground"]>("paper");
  const [density, setDensity] = useState<Density>("m");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  /** The open batch in full (artwork included), loaded after the list; cards show previews until then. */
  const [full, setFull] = useState<ReviewBatch | null>(null);
  /** Previews drawn on this visit ("batch/item"), on top of the saved ones. */
  const [made, setMade] = useState<Record<string, string>>({});
  const turning = useRef(false);

  /** Designs the generator kept since the last visit become one review batch of backgrounds. */
  const takeGenerated = useCallback(async (): Promise<boolean> => {
    if (turning.current) return false;
    turning.current = true;
    try {
      // The whole queue, a few designs at a time (each comes with its SVG).
      // Designs other accounts generated arrive from the website first.
      await api().review.pullShared().catch(() => 0);
      const queued: Awaited<ReturnType<ReturnType<typeof api>["review"]["takeGenerated"]>> = [];
      for (let round = 0; round < 50; round++) {
        const seen = new Set(queued.map((q) => q.id));
        const more = (await api().review.takeGenerated()).filter((q) => !seen.has(q.id));
        if (!more.length) break;
        queued.push(...more);
        // Take the next few: the ones read so far stay queued until the batch is made.
        await api().review.clearGenerated(more.map((q) => q.id));
      }
      if (!queued.length) return false;
      const items: ReviewItem[] = [];
      for (const [i, q] of queued.entries()) {
        try {
          const ex = await readDesignInBackground(new File([q.svg], `${q.id}.svg`, { type: "image/svg+xml" }));
          // The same reading Studio gives a generated design.
          const art = vectorArtOf({ ...ex.design, groups: ex.design.groups.filter((g) => /^#[0-9a-f]{6}$/i.test(g.color) && g.d.trim()) });
          if (!art.groups.length) continue;
          const words = (q.prompt ?? "").replace(/\s+/g, " ").trim();
          // Its template category, by look (the background group follows from it when it is added), and a name
          // in the templates' own style; the prompt, when there was one, goes in the note.
          const group = guessCategory(art);
          const label = generatedName(art, group, new Set([...templateNames.current, ...items.map((x) => x.label)]), q.id);
          items.push({
            id: `g${i + 1}`,
            kind: "background",
            label,
            group,
            art,
            source: "Design generator",
            note: `${q.by ? `Generated by ${q.by}. ` : ""}${words ? `Prompt: "${words.slice(0, 200)}". ` : ""}Made with the design generator${q.mode === "extract" ? " from a photo" : ""} on ${new Date(q.at).toLocaleString()}.`,
          });
        } catch {
          // A design that can't be read is left out.
        }
      }
      if (items.length) {
        const at = new Date();
        const p = (v: number) => String(v).padStart(2, "0");
        const id = `${GENERATED_BATCH_PREFIX}${at.getFullYear()}${p(at.getMonth() + 1)}${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}`;
        await api().review.create({ id, title: `Generated designs, ${at.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`, createdAt: at.toISOString(), summary: "Designs made with the design generator. Approve the ones to reuse; they join the library as backgrounds.", items });
      }
      await api().review.clearGenerated(queued.map((q) => q.id));
      return items.length > 0;
    } catch {
      return false;
    } finally {
      turning.current = false;
    }
  }, []);

  const load = useCallback(async () => {
    setError("");
    try {
      if (await takeGenerated().catch(() => false)) toast("New designs from the generator are waiting for review.");
      const r = await api().review.list();
      setBatches(r.batches);
      setSkipped(r.skipped);
      setCurrent((c) => (c && r.batches.some((b) => b.batch.id === c) ? c : (r.batches[0]?.batch.id ?? null)));
    } catch (e) {
      setError((e as Error).message);
      setBatches([]);
    }
  }, [takeGenerated]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (canManage) void load();
  }, [canManage, load]);
  // New batches (from the terminal or a batch import) show up when you come back to the window.
  useEffect(() => {
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);
  // A new batch or filter starts with nothing selected.
  useEffect(() => {
    setSelected(new Set());
    setAnchor(null);
  }, [current, filter]);

  const state = batches?.find((b) => b.batch.id === current) ?? null;
  // The open batch's saved previews first (small); the whole batch (artwork, can be 100 MB) only when a card still
  // needs drawing or the inspector opens.
  const [saved, setSaved] = useState<{ id: string; previews: Record<string, string> } | null>(null);
  useEffect(() => {
    setFull(null);
    setSaved(null);
    if (!current) return;
    let alive = true;
    api()
      .review.previews(current)
      .then((p) => alive && setSaved({ id: current, previews: p }))
      .catch(() => alive && setSaved({ id: current, previews: {} }));
    return () => {
      alive = false;
    };
  }, [current]);
  const needFull = !!state && saved?.id === state.batch.id && (!!open || state.batch.items.some((it) => !made[`${state.batch.id}/${it.id}`] && !saved.previews[it.id]));
  useEffect(() => {
    if (!current || !needFull || (full && full.id === current)) return;
    let alive = true;
    api()
      .review.batch(current)
      .then((s) => alive && setFull(s.batch))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [current, needFull, full]);
  const fullItems = useMemo(() => new Map((full && full.id === current ? full.items : []).map((i) => [i.id, i])), [full, current]);
  const previewOf = (batchId: string, it: ReviewItem) => made[`${batchId}/${it.id}`] ?? (saved?.id === batchId ? saved.previews[it.id] : undefined) ?? it.preview ?? fullItems.get(it.id)?.preview;
  const onMade = useCallback(
    (itemId: string, url: string) => {
      if (!current) return;
      setMade((m) => ({ ...m, [`${current}/${itemId}`]: url }));
      void api().review.setPreview(current, itemId, url).catch(() => undefined);
    },
    [current],
  );
  const items = useMemo(() => {
    if (!state) return [];
    return state.batch.items.filter((it) => {
      const d = state.decisions[it.id];
      return filter === "all" || (filter === "open" ? !d : d?.status === filter);
    });
  }, [state, filter]);
  const counts = state ? tally(state) : null;
  const imported = state ? fromImport(state.batch) : false;

  const railCounts = useMemo(() => {
    const c = { waiting: 0, "to-add": 0, done: 0, all: batches?.length ?? 0 };
    for (const b of batches ?? []) c[batchStage(tally(b))]++;
    return c;
  }, [batches]);
  const shownBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (batches ?? []).filter(
      (b) =>
        (rail === "all" || batchStage(tally(b)) === rail) &&
        (!q || b.batch.title.toLowerCase().includes(q) || b.batch.items.some((i) => i.source?.toLowerCase().includes(q) || i.label.toLowerCase().includes(q))),
    );
  }, [batches, rail, search]);
  // Approved assets waiting in more than one batch: one button adds them all (one batch: its own button does).
  const ready = useMemo(() => (batches ?? []).filter((b) => tally(b).toAdd), [batches]);
  const toAddAll = ready.length > 1 ? ready.reduce((n, b) => n + tally(b).toAdd, 0) : 0;

  // Verdicts come back without artwork or previews: only the decisions are taken.
  const replace = (next: ReviewBatchState) => setBatches((list) => (list ?? []).map((b) => (b.batch.id === next.batch.id ? { ...b, decisions: next.decisions } : b)));
  // Generated templates added before they had layers (one art layer): rebuilt once with a layer per colour.
  const relayered = useRef(false);
  useEffect(() => {
    if (!batches || relayered.current) return;
    relayered.current = true;
    void (async () => {
      const lib = await api().imports.library();
      const flat = (t: DesignTemplate) => (t.snapshot?.front.layers.filter((l) => l.kind === "vector").length ?? 0) === 1;
      const old = lib.templates.filter((t) => t.id.startsWith(`itpl_${GENERATED_BATCH_PREFIX}`) && (flat(t) || categoryOf(t.group, "Geometric") !== t.group || isPlaceholderName(t.name)));
      if (!old.length) return;
      const rebuilt: DesignTemplate[] = [];
      const renamed: { batchId: string; itemId: string; label: string }[] = [];
      const taken = new Set([...templateNames.current].filter((n) => !isPlaceholderName(n)));
      for (const b of batches.filter((x) => fromGenerator(x.batch))) {
        const mine = old.filter((t) => t.id.startsWith(`itpl_${b.batch.id}_`));
        if (!mine.length) continue;
        const whole = (await api().review.batch(b.batch.id)).batch;
        for (const t of mine) {
          const it = whole.items.find((i) => t.id === libraryId("template", whole.id, i.id));
          if (!it) continue;
          const group = b.decisions[it.id]?.group ?? it.group;
          // A placeholder name ("Generated design 2") becomes a proper one, in the templates' own style.
          let name = t.name;
          if (isPlaceholderName(name)) {
            name = generatedName(it.art!, categoryOf(group, guessCategory(it.art!)), taken, `${whole.id}/${it.id}`);
            renamed.push({ batchId: whole.id, itemId: it.id, label: name });
          }
          taken.add(name);
          const next = generatedTemplate(it, { id: t.id, name, group });
          if (next && (next.group !== t.group || next.name !== t.name || !flat(next))) rebuilt.push({ ...next, ...(t.madeFor ? { madeFor: t.madeFor } : {}) });
        }
      }
      if (!rebuilt.length) return;
      // Their backgrounds move to the matching library group too.
      const backgrounds = (lib.backgrounds ?? []).flatMap((bg) => {
        const t = rebuilt.find((r) => r.id === bg.id.replace(/^ibg_/, "itpl_"));
        return t ? [{ ...bg, group: backgroundGroupFor(t.group), label: t.name }] : [];
      });
      await api().imports.add({ shapes: [], patterns: [], backgrounds, templates: rebuilt });
      await loadImportedLibrary(true);
      // The review keeps the new names too.
      for (const r of renamed) {
        const d = batches.find((x) => x.batch.id === r.batchId)?.decisions[r.itemId];
        if (d?.status) await api().review.decide(r.batchId, [{ itemId: r.itemId, status: d.status, label: r.label }]).then(replace).catch(() => undefined);
      }
      toast(renamed.length ? `${plural(renamed.length, "generated design")} named, filed by style, with a layer per colour.` : `${plural(rebuilt.length, "generated template")} filed by style, with a layer per colour.`);
    })().catch(() => undefined);
  }, [batches]); // eslint-disable-line react-hooks/exhaustive-deps
  // Approved generated designs join the library (and Templates) at once, without "Add to library".
  const autoAdding = useRef(false);
  useEffect(() => {
    if (!batches || adding || autoAdding.current) return;
    const pending = batches.filter((b) => fromGenerator(b.batch) && b.batch.items.some((it) => b.decisions[it.id]?.status === "approved" && !b.decisions[it.id]?.added));
    if (!pending.length) return;
    autoAdding.current = true;
    void addToLibrary(pending, true).finally(() => (autoAdding.current = false));
  }, [batches, adding]); // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(itemId: string, status: ReviewStatus | null, extra: { note?: string; label?: string; group?: string } = {}, quiet = false) {
    if (!state) return;
    const before = state.decisions[itemId];
    try {
      replace(await api().review.decide(state.batch.id, [{ itemId, status, ...extra }]));
      const item = state.batch.items.find((i) => i.id === itemId)!;
      if (quiet) toast("Saved.");
      // Approved generated designs go straight into the library and Templates (see the effect below): no Undo.
      else if (status === "approved" && fromGenerator(state.batch)) toast(`${item.label}: approved. Adding it to Templates…`);
      else if (status)
        toast(`${item.label}: ${VERDICT[status].short.toLowerCase()}.`, {
          label: "Undo",
          run: () =>
            void api()
              .review.decide(state.batch.id, [{ itemId, status: before?.status ?? null, note: before?.note ?? "", label: before?.label ?? "", group: before?.group ?? "" }])
              .then(replace),
        });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** One verdict for many items (not those already in the library), with one Undo. */
  async function decideMany(ids: string[], status: ReviewStatus) {
    if (!state) return;
    const todo = ids.filter((id) => !state.decisions[id]?.added);
    if (!todo.length) return;
    const before = todo.map((id) => ({ itemId: id, d: state.decisions[id] }));
    try {
      replace(await api().review.decide(state.batch.id, todo.map((itemId) => ({ itemId, status }))));
      setSelected(new Set());
      toast(`${plural(todo.length, "asset")} ${VERDICT[status].short.toLowerCase()}.`, {
        label: "Undo",
        run: () =>
          void api()
            .review.decide(state.batch.id, before.map(({ itemId, d }) => ({ itemId, status: d?.status ?? null, note: d?.note ?? "", label: d?.label ?? "", group: d?.group ?? "" })))
            .then(replace),
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Approved items into the library: this batch, or every batch with some waiting. */
  async function addToLibrary(which: ReviewBatchState[], auto = false) {
    let n = 0;
    setAdding(true);
    setError("");
    try {
      for (const s of which) {
        // The artwork comes from the whole batch.
        const whole = full && full.id === s.batch.id ? full : (await api().review.batch(s.batch.id)).batch;
        const { additions, ids } = toAdditions({ batch: whole, decisions: s.decisions });
        if (!Object.keys(ids).length) continue;
        // Generated designs also become design templates (same name), so they show in Templates.
        if (fromGenerator(whole)) {
          const made = whole.items.flatMap((it) => {
            if (!ids[it.id]) return [];
            const given = s.decisions[it.id]?.label ?? it.label;
            const group = s.decisions[it.id]?.group ?? it.group;
            const name = isPlaceholderName(given) ? generatedName(it.art!, categoryOf(group, guessCategory(it.art!)), templateNames.current, `${whole.id}/${it.id}`) : given;
            templateNames.current.add(name);
            const t = generatedTemplate(it, { id: libraryId("template", whole.id, it.id), name, group });
            return t ? [t] : [];
          });
          if (made.length) additions.templates = [...(additions.templates ?? []), ...made];
          // The background goes in the library group that matches the design's template category.
          for (const bg of additions.backgrounds ?? []) {
            const t = made.find((m) => m.id === bg.id.replace(/^ibg_/, "itpl_"));
            if (t) {
              bg.group = backgroundGroupFor(t.group);
              bg.label = t.name;
            }
          }
        }
        await api().imports.add(additions);
        replace(await api().review.markAdded(s.batch.id, ids));
        n += Object.keys(ids).length;
      }
      await loadImportedLibrary(true);
      if (n && auto) toast(`${plural(n, "generated design")} added to Templates, under Generated designs, and to the library as backgrounds.`, { label: "Open Templates", run: () => navigate("/templates") });
      else if (n) toast(`${plural(n, "asset")} added to the library${which.some((w) => fromGenerator(w.batch)) ? " (generated designs also as design templates)" : ""}. They are on this computer; publish them to put them online.`, { label: "Open Library", run: () => navigate("/publish") });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(false);
    }
  }

  function toggleSelect(id: string, range: boolean) {
    setSelected((old) => {
      const next = new Set(old);
      if (range && anchor) {
        const ids = items.map((i) => i.id);
        const [a, b] = [ids.indexOf(anchor), ids.indexOf(id)].sort((x, y) => x - y);
        if (a >= 0) for (const x of ids.slice(a, b + 1)) next.add(x);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setAnchor(id);
  }

  /** Arrow keys move between cards; A, C and R decide the focused one; X selects it; Enter opens it. */
  function onGridKey(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const cards = [...(gridRef.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])];
    const at = cards.findIndex((c) => c.contains(document.activeElement));
    if (at < 0) return;
    const id = cards[at].dataset.card!;
    const cols = Math.max(1, Math.round(gridRef.current!.clientWidth / cards[0].offsetWidth));
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (move) {
      e.preventDefault();
      cards[Math.min(cards.length - 1, Math.max(0, at + move))]?.querySelector<HTMLElement>(".rv-card-open")?.focus();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "a") void decide(id, "approved");
    else if (k === "r") void decide(id, "rejected");
    else if (k === "c" && !imported) setOpen(id);
    else if (k === "u") void decide(id, null);
    else if (k === "x") toggleSelect(id, e.shiftKey);
    else return;
    e.preventDefault();
  }

  if (!canManage) {
    return (
      <>
        <PageHeader title="Review" />
        <EmptyState icon={ClipboardCheck} title="Only the template admin reviews assets">
          Sign in with the template admin account to review new assets.
        </EmptyState>
      </>
    );
  }

  const stage = counts ? batchStage(counts) : null;
  const decided = counts ? counts.total - counts.open : 0;
  const filters = FILTERS.filter((f) => !(imported && f.id === "changes" && !counts?.changes));
  const sourceFile = state?.batch.items.find((i) => i.source)?.source;
  // The kind tag only helps when a batch mixes elements, backgrounds and patterns.
  const mixed = state ? new Set(state.batch.items.map((i) => i.kind)).size > 1 : false;

  return (
    <>
      <PageHeader
        title="Review"
        description="Nothing joins the library until you approve it here: assets pulled out by batch imports, and the ones Claude makes."
        actions={
          toAddAll ? (
            <button type="button" className="btn primary" onClick={() => void addToLibrary(ready)} disabled={adding}>
              <Library aria-hidden="true" />
              {adding ? "Adding…" : `Add ${plural(toAddAll, "approved asset")} from ${ready.length} batches`}
            </button>
          ) : null
        }
      />
      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {skipped.length ? (
        <Banner tone="warn" title={`${plural(skipped.length, "batch", "batches")} couldn't be read`}>
          {skipped.map((s) => `${s.folder}: ${s.reason}`).join(" ")}
        </Banner>
      ) : null}

      {!batches ? (
        <div className="rv-desk" aria-busy="true">
          <div className="rv-rail skeleton" style={{ height: 360 }} />
          <div className="skeleton" style={{ height: 360 }} />
        </div>
      ) : !batches.length ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Nothing to review"
          actions={
            <button type="button" className="btn" onClick={() => navigate("/import")}>
              <FileUp aria-hidden="true" /> Batch import files
            </button>
          }
        >
          Batch import your EPS and SVG designs, or ask Claude for new assets. Each batch waits here for your approval.
        </EmptyState>
      ) : (
        <div className="rv-desk">
          <nav className="rv-rail" aria-label="Review batches">
            <div className="rv-rail-tabs" role="group" aria-label="Show batches">
              {RAIL_FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={rail === f.id} className={rail === f.id ? "on" : undefined} onClick={() => setRail(f.id)}>
                  {f.label}
                  <span>{railCounts[f.id]}</span>
                </button>
              ))}
            </div>
            {batches.length > 6 ? (
              <label className="rv-rail-search">
                <Search aria-hidden="true" />
                <span className="sr-only">Find a batch</span>
                <input type="search" placeholder="Find a batch, file or asset" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
            ) : null}
            {shownBatches.length ? (
              <ul>
                {shownBatches.map((b) => (
                  <BatchRow key={b.batch.id} state={b} on={b.batch.id === current} onPick={() => setCurrent(b.batch.id)} pic={(it) => made[`${b.batch.id}/${it.id}`] ?? it.preview} />
                ))}
              </ul>
            ) : (
              <p className="rv-rail-empty">{search ? "No batch matches." : rail === "waiting" ? "Nothing is waiting. Well done." : "None here."}</p>
            )}
          </nav>

          {state && counts ? (
            <section className="rv-work" aria-labelledby="rv-title">
              <header className="rv-head">
                <div className="rv-head-text">
                  <p className="rv-origin">
                    {imported && !fromGenerator(state.batch) ? <FileUp aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
                    {fromGenerator(state.batch) ? "Made with the design generator" : imported ? <>Imported from <strong>{sourceFile ?? "a design file"}</strong></> : "Made by Claude"}
                    <span aria-hidden="true">·</span>
                    {new Date(state.batch.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                  <h2 id="rv-title">{state.batch.title}</h2>
                  {state.batch.summary && (!imported || fromGenerator(state.batch)) ? <p className="rv-summary">{state.batch.summary}</p> : null}
                </div>
                <div className="rv-head-actions">
                  {counts.open ? (
                    <button type="button" className="btn ghost" onClick={() => void decideMany(state.batch.items.filter((i) => !state.decisions[i.id]).map((i) => i.id), "approved")}>
                      <CheckCheck aria-hidden="true" /> Approve the rest
                    </button>
                  ) : null}
                  {counts.toAdd ? (
                    <button type="button" className="btn primary" onClick={() => void addToLibrary([state])} disabled={adding}>
                      <Library aria-hidden="true" />
                      {adding ? "Adding…" : `Add ${counts.toAdd} to library`}
                    </button>
                  ) : null}
                </div>
              </header>

              <div className="rv-progress">
                <ProgressMeter state={state} />
                <p>
                  <strong>
                    {decided} of {counts.total}
                  </strong>{" "}
                  decided
                  {counts.approved ? <span className="ok">{counts.approved} approved</span> : null}
                  {counts.changes ? <span className="warn">{counts.changes} to change</span> : null}
                  {counts.rejected ? <span className="bad">{counts.rejected} rejected</span> : null}
                  {counts.added ? <span>{counts.added} in the library</span> : null}
                </p>
              </div>

              {stage === "to-add" ? (
                <Banner tone="ok" title="Every asset has a verdict">
                  {imported ? "Add the approved ones to the library, then publish them from the Library page." : "Add the approved ones to the library, then publish them from the Library page. Tell Claude “check the review” to rework the ones you sent back."}
                </Banner>
              ) : null}

              <div className="rv-toolbar">
                <div className="seg" role="group" aria-label="Show">
                  {filters.map((f) => {
                    const n = f.id === "all" ? counts.total : f.id === "open" ? counts.open : counts[f.id];
                    return (
                      <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? "on" : undefined} onClick={() => setFilter(f.id)}>
                        {f.label} <span className="seg-count">{n}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="rv-view" role="group" aria-label="Preview">
                  <span className="rv-view-label">Preview on</span>
                  {GROUNDS.map((g) => (
                    <button key={g.id} type="button" className={ground === g.id ? "rv-ground on" : "rv-ground"} aria-pressed={ground === g.id} onClick={() => setGround(g.id)} title={g.label}>
                      <span style={{ background: g.color }} aria-hidden="true" />
                      <span className="sr-only">{g.label}</span>
                    </button>
                  ))}
                  <span className="rv-view-sep" aria-hidden="true" />
                  <div className="seg small" role="group" aria-label="Card size">
                    {(["s", "m", "l"] as const).map((s) => (
                      <button key={s} type="button" aria-pressed={density === s} className={density === s ? "on" : undefined} onClick={() => setDensity(s)} title={{ s: "Small cards", m: "Medium cards", l: "Large cards" }[s]}>
                        {s.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <button type="button" className={showKeys ? "btn sm icon-btn on" : "btn sm icon-btn ghost"} aria-pressed={showKeys} aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setShowKeys((s) => !s)}>
                    <Keyboard aria-hidden="true" />
                  </button>
                </div>
              </div>
              {showKeys ? (
                <dl className="rv-keys-panel">
                  {[
                    ["← → ↑ ↓", "Move between cards"],
                    ["A", "Approve"],
                    ["R", "Reject"],
                    ...(imported ? [] : [["C", "Ask for changes"]]),
                    ["U", "Undo the verdict"],
                    ["X", "Select (Shift: a range)"],
                    ["↵", "Inspect"],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>
                        <span className="kbd">{k}</span>
                      </dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {!items.length ? (
                <EmptyState icon={Check} title={filter === "open" ? "All reviewed" : "Nothing here"} compact>
                  {filter === "open" ? "Every asset in this batch has a verdict." : "Try another filter."}
                </EmptyState>
              ) : (
                <div className={`rv-grid d-${density}${selected.size ? " selecting" : ""}`} ref={gridRef} onKeyDown={onGridKey}>
                  {items.map((it) => {
                    const d = state.decisions[it.id];
                    const opts = viewOn(it, ground);
                    const name = d?.label ?? it.label;
                    const isSel = selected.has(it.id);
                    return (
                      <article key={it.id} className={["rv-card", d ? d.status : "open", d?.added ? "added" : "", isSel ? "sel" : ""].filter(Boolean).join(" ")} data-card={it.id}>
                        <div className="rv-card-stage" style={{ background: groundColor(opts.ground) }}>
                          <button type="button" className="rv-card-open" onClick={() => setOpen(it.id)} aria-label={`Inspect ${name}`}>
                            <CardPicture item={it} full={fullItems.get(it.id)} preview={previewOf(state.batch.id, it)} opts={opts} cacheKey={`${state.batch.id}/${it.id}`} onMade={onMade} />
                          </button>
                          {mixed ? <span className="rv-kind">{KIND_LABEL[it.kind]}</span> : null}
                          {d?.added ? null : (
                            <label className="rv-select" title="Select (X)">
                              <input type="checkbox" checked={isSel} onChange={() => undefined} onClick={(e) => toggleSelect(it.id, e.shiftKey)} aria-label={`Select ${name}`} />
                            </label>
                          )}
                          {d ? (
                            <span className={`rv-band ${d.added ? "lib" : d.status}`}>
                              {d.added ? <Library aria-hidden="true" /> : d.status === "approved" ? <Check aria-hidden="true" /> : d.status === "rejected" ? <X aria-hidden="true" /> : <MessageSquareText aria-hidden="true" />}
                              {d.added ? "In the library" : VERDICT[d.status].short}
                            </span>
                          ) : null}
                        </div>
                        <div className="rv-card-body">
                          <h3 title={name}>{name}</h3>
                          <p className="rv-card-group">{d?.group ?? it.group}</p>
                          {d?.note ? (
                            <p className="rv-card-note">
                              <MessageSquareText aria-hidden="true" /> {d.note}
                            </p>
                          ) : null}
                          {d?.added ? null : (
                            <div className="rv-card-actions" role="group" aria-label={`Verdict for ${name}`}>
                              <button type="button" className={d?.status === "approved" ? "rv-v ok on" : "rv-v ok"} aria-pressed={d?.status === "approved"} onClick={() => void decide(it.id, d?.status === "approved" ? null : "approved")} title="Approve (A)">
                                <Check aria-hidden="true" /> Approve
                              </button>
                              <button type="button" className={d?.status === "rejected" ? "rv-v bad on" : "rv-v bad"} aria-pressed={d?.status === "rejected"} onClick={() => void decide(it.id, d?.status === "rejected" ? null : "rejected")} title="Reject (R)">
                                <X aria-hidden="true" /> Reject
                              </button>
                              {imported ? null : (
                                <button type="button" className={d?.status === "changes" ? "rv-v warn icon on" : "rv-v warn icon"} aria-pressed={d?.status === "changes"} onClick={() => setOpen(it.id)} aria-label="Ask for changes" title="Ask for changes (C)">
                                  <MessageSquareText aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {selected.size ? (
                <div className="rv-bulk" role="region" aria-label="Selected assets">
                  <p>
                    <strong>{plural(selected.size, "asset")}</strong> selected
                  </p>
                  <button type="button" className="link-btn" onClick={() => setSelected(new Set(items.filter((i) => !state.decisions[i.id]?.added).map((i) => i.id)))}>
                    Select all {items.length}
                  </button>
                  <span className="rv-bulk-gap" />
                  <button type="button" className="btn sm rv-bulk-ok" onClick={() => void decideMany([...selected], "approved")}>
                    <Check aria-hidden="true" /> Approve
                  </button>
                  <button type="button" className="btn sm rv-bulk-bad" onClick={() => void decideMany([...selected], "rejected")}>
                    <X aria-hidden="true" /> Reject
                  </button>
                  <button type="button" className="btn sm icon-btn ghost" onClick={() => setSelected(new Set())} aria-label="Clear the selection" title="Clear the selection">
                    <X aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      )}

      {state && open && full && full.id === state.batch.id ? (
        <Inspector
          state={{ batch: full, decisions: state.decisions }}
          itemId={open}
          imported={imported}
          order={items.length ? items.map((i) => i.id) : state.batch.items.map((i) => i.id)}
          onGo={setOpen}
          onClose={() => setOpen(null)}
          onSave={(id, status, extra) => decide(id, status, extra, true)}
          onDecide={async (id, status, extra) => {
            await decide(id, status, extra);
            // Next one still to review, so a batch can be done from the keyboard.
            const rest = state.batch.items.filter((i) => i.id !== id && !state.decisions[i.id]);
            setOpen(rest[0]?.id ?? null);
          }}
        />
      ) : null}
    </>
  );
}

function Inspector({
  state,
  itemId,
  imported,
  order,
  onGo,
  onClose,
  onDecide,
  onSave,
}: {
  state: ReviewBatchState;
  itemId: string;
  /** From a batch import: nobody reworks it, so there is no "ask for changes". */
  imported: boolean;
  order: string[];
  onGo: (id: string) => void;
  onClose: () => void;
  onDecide: (id: string, status: ReviewStatus, extra: { note?: string; label?: string; group?: string }) => Promise<void>;
  /** Keep the verdict, change the name, category or note. */
  onSave: (id: string, status: ReviewStatus, extra: { note?: string; label?: string; group?: string }) => Promise<void>;
}) {
  const item = state.batch.items.find((i) => i.id === itemId)!;
  const d = state.decisions[itemId];
  const [label, setLabel] = useState(d?.label ?? item.label);
  const [group, setGroup] = useState(d?.group ?? item.group);
  const [note, setNote] = useState(d?.note ?? "");
  const [opts, setOpts] = useState<ViewOpts>(() => ({ ...cardOpts(item), grid: true }));
  const [zoom, setZoom] = useState(1);
  const [compare, setCompare] = useState(false);
  const [noteError, setNoteError] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const added = !!d?.added;

  // A new item: its own fields, the same view settings.
  useEffect(() => {
    setLabel(d?.label ?? item.label);
    setGroup(d?.group ?? item.group);
    setNote(d?.note ?? "");
    setNoteError(false);
    setZoom(1);
  }, [itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = order.indexOf(itemId);
  const prev = order[(at - 1 + order.length) % order.length];
  const next = order[(at + 1) % order.length];
  const groups = item.kind === "template" || (item.source === "Design generator" && item.kind === "background") ? TEMPLATE_GROUPS : item.kind === "pattern" ? PATTERN_GROUPS : item.kind === "background" ? BACKGROUND_GROUPS : SHAPE_GROUPS;

  async function verdict(status: ReviewStatus) {
    if (added) return;
    if (status === "changes" && !note.trim()) {
      setNoteError(true);
      noteRef.current?.focus();
      return;
    }
    await onDecide(itemId, status, fields());
  }

  /** Name and category only when they differ from Claude's, so a later rename by Claude still shows. */
  const fields = () => ({ note, label: label.trim() === item.label ? "" : label, group: group.trim() === item.group ? "" : group });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === "ArrowLeft") onGo(prev);
      else if (e.key === "ArrowRight") onGo(next);
      else if (k === "a") void verdict("approved");
      else if (k === "r") void verdict("rejected");
      else if (k === "c" && !imported) {
        e.preventDefault();
        noteRef.current?.focus();
      } else if (k === "o") setOpts((o) => ({ ...o, outline: !o.outline }));
      else if (k === "m") setOpts((o) => ({ ...o, mirror: !o.mirror }));
      else if (k === "z") setZoom((z) => (z >= 4 ? 1 : z * 2));
      else if (k === "s" && item.sketch) setCompare((c) => !c);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggle = (k: "outline" | "mirror" | "grid") => setOpts((o) => ({ ...o, [k]: !o[k] }));

  return (
    <Dialog
      size="wide"
      title={
        <span className="rv-insp-title">
          {label || item.label} <StatusPill status={d?.status} />
        </span>
      }
      onClose={onClose}
      initialFocus=".rv-insp-nav button:last-child"
    >
      <div className="rv-insp">
        <div className="rv-insp-view">
          <div className="rv-tools" role="toolbar" aria-label="View">
            <div className="seg small" role="group" aria-label="Background">
              {GROUNDS.map((g) => (
                <button key={g.id} type="button" className={opts.ground === g.id ? "on" : undefined} aria-pressed={opts.ground === g.id} onClick={() => setOpts((o) => pickGround(o, g.id, item))} title={g.label}>
                  <span className="rv-dot" style={{ background: g.color }} aria-hidden="true" />
                  <span className="sr-only">{g.label}</span>
                </button>
              ))}
            </div>
            {item.kind === "template" ? null : (
            <div className="rv-inks" role="group" aria-label="Ink colour">
              {INKS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={opts.ink === c ? "rv-ink on" : "rv-ink"}
                  aria-pressed={opts.ink === c}
                  aria-label={c === "original" ? "Its own colours" : `Ink ${c}`}
                  title={c === "original" ? "Its own colours" : c}
                  style={c === "original" ? undefined : { background: c }}
                  onClick={() => setOpts((o) => ({ ...o, ink: c }))}
                >
                  {c === "original" ? "Aa" : null}
                </button>
              ))}
            </div>
            )}
            <span className="rv-tools-gap" />
            {item.kind === "template" ? null : (
              <button type="button" className={opts.outline ? "btn sm on" : "btn sm ghost"} aria-pressed={opts.outline} onClick={() => toggle("outline")} title="Outlines only, to check that lines are smooth and even (O)">
                <ScanLine aria-hidden="true" /> Outlines
              </button>
            )}
            {item.kind !== "pattern" && item.kind !== "template" ? (
              <button type="button" className={opts.mirror ? "btn sm on" : "btn sm ghost"} aria-pressed={opts.mirror} onClick={() => toggle("mirror")} title="Show the mirrored copy, as on the other side of a jersey (M)">
                <FlipHorizontal2 aria-hidden="true" /> Mirror
              </button>
            ) : null}
            <button type="button" className={opts.grid ? "btn sm on" : "btn sm ghost"} aria-pressed={opts.grid} onClick={() => toggle("grid")} title="Measuring grid">
              <Grid2x2 aria-hidden="true" /> Grid
            </button>
            <button type="button" className="btn sm ghost" onClick={() => setZoom((z) => (z >= 4 ? 1 : z * 2))} title="Zoom in to check edges (Z)">
              <ZoomIn aria-hidden="true" /> {zoom}×
            </button>
            {item.sketch ? (
              <button type="button" className={compare ? "btn sm on" : "btn sm ghost"} aria-pressed={compare} onClick={() => setCompare((c) => !c)} title="Next to the AI sketch it came from (S)">
                Sketch
              </button>
            ) : null}
          </div>
          <div className={compare ? "rv-stage-row compare" : "rv-stage-row"}>
            {compare && item.sketch ? (
              <figure className="rv-sketch">
                <img src={item.sketch} alt={`AI sketch for ${item.label}`} />
                <figcaption>AI sketch</figcaption>
              </figure>
            ) : null}
            <div className={opts.grid ? "rv-stage grid" : "rv-stage"} style={{ backgroundColor: groundColor(opts.ground) }} data-dark={opts.ground !== "paper" || undefined}>
              <div className="rv-stage-inner" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
                <ArtView item={item} opts={opts} className="rv-stage-art" />
              </div>
            </div>
          </div>
        </div>

        <aside className="rv-insp-side">
          <div className="rv-insp-nav">
            <span className="mono">
              {at + 1} of {order.length}
            </span>
            <button type="button" className="btn sm icon-btn ghost" onClick={() => onGo(prev)} aria-label="Previous asset">
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="btn sm icon-btn ghost" onClick={() => onGo(next)} aria-label="Next asset">
              <ChevronRight aria-hidden="true" />
            </button>
          </div>

          <div className="field">
            <label htmlFor="rv-name">Name</label>
            <input id="rv-name" className="input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} disabled={added} />
          </div>
          <div className="field">
            <label htmlFor="rv-group">Category</label>
            <input id="rv-group" className="input" list="rv-groups" value={group} onChange={(e) => setGroup(e.target.value)} maxLength={60} disabled={added} />
            <datalist id="rv-groups">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>

          {item.note ? (
            <div className="rv-claude">
              <p className="eyebrow">{imported ? "Where it came from" : "From Claude"}</p>
              <p>{item.note}</p>
            </div>
          ) : null}
          <p className="cv-hint">
            {KIND_LABEL[item.kind]} · Made for: {item.madeFor?.length ? item.madeFor.map(madeForLabel).join(", ") : imported ? "every kind of jersey" : madeForLabel("esports")}
          </p>
          {item.checks?.length ? (
            <ul className="rv-checks" aria-label="Claude's checks">
              {item.checks.map((c) => (
                <li key={c.label} className={c.ok ? "ok" : "bad"}>
                  {c.ok ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
                  <span>
                    {c.label}
                    {c.detail ? <span className="rv-check-detail"> {c.detail}</span> : null}
                  </span>
                  <span className="sr-only">{c.ok ? "passed" : "failed"}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="field">
            <label htmlFor="rv-note">{imported ? "Note" : "Note for Claude"}</label>
            <textarea
              id="rv-note"
              ref={noteRef}
              className={noteError ? "input invalid" : "input"}
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (e.target.value.trim()) setNoteError(false);
              }}
              placeholder={imported ? "Anything to remember about it (optional)" : "What should change? e.g. make the teeth sharper, thinner lines"}
              aria-describedby={noteError ? "rv-note-error" : undefined}
              aria-invalid={noteError || undefined}
              disabled={added}
            />
            {noteError ? (
              <p className="field-error" id="rv-note-error">
                Say what to change, so Claude can fix it.
              </p>
            ) : null}
          </div>

          {added ? (
            <p className="rv-card-added">In the library. Remove it there to change the verdict.</p>
          ) : (
            <div className="rv-verdicts">
              <button type="button" className="btn rv-big ok" onClick={() => void verdict("approved")}>
                <Check aria-hidden="true" /> Approve <span className="kbd">A</span>
              </button>
              {imported ? null : (
                <button type="button" className="btn rv-big warn" onClick={() => void verdict("changes")}>
                  <MessageSquareText aria-hidden="true" /> Ask for changes <span className="kbd">C</span>
                </button>
              )}
              <button type="button" className="btn rv-big bad" onClick={() => void verdict("rejected")}>
                <X aria-hidden="true" /> Reject <span className="kbd">R</span>
              </button>
              {d ? (
                <button type="button" className="link-btn" onClick={() => void onSave(itemId, d.status, fields())}>
                  <RotateCcw aria-hidden="true" /> Save name, category and note only
                </button>
              ) : null}
            </div>
          )}
          <p className="rv-keys small" aria-hidden="true">
            {item.kind === "template" ? null : <><span className="kbd">O</span> outlines · {item.kind === "pattern" ? null : <><span className="kbd">M</span> mirror · </>}</>}<span className="kbd">Z</span> zoom{item.sketch ? <> · <span className="kbd">S</span> sketch</> : null} · <span className="kbd">←</span>
            <span className="kbd">→</span> browse
          </p>
        </aside>
      </div>
    </Dialog>
  );
}
