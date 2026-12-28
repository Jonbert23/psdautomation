import { Fragment, useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCheck, Combine, Grid3x3, Copy, EyeOff, Files, Frame, Maximize2, MousePointerClick, Split, Type, FileUp, Image as ImageIcon, Layers, LayoutTemplate, Lock, RotateCcw, Shapes, Trash2, Undo2, Unlink, Wallpaper, X } from "lucide-react";
import { BACKGROUNDS, BACKGROUND_GROUPS, PATTERNS, PATTERN_GROUPS, SHAPES, SHAPE_GROUPS, type BackgroundDef, type PatternDef, type ShapeDef } from "@shared/elements";
import { TEMPLATE_GROUPS, type DesignTemplate } from "@shared/designTemplates";
import { createId } from "@shared/ids";
import { IMPORTED_BACKGROUND_GROUP, IMPORTED_PATTERN_GROUP, IMPORTED_SHAPE_GROUP, IMPORTED_TEMPLATE_GROUP } from "@shared/importedLibrary";
import { colourKey, combineElements, type ElementCard, elementCards, placed } from "@shared/vectorImport/combine";
import { type ElementCandidate, type Extraction, MERGE_ABOVE, type PatternCandidate } from "@shared/vectorImport/extract";
import { artToSvg, templateFrontSvg, tileToSvg } from "@shared/vectorImport/svgOut";
import { findElementInLibrary, findPatternInLibrary, type LibraryMatch } from "@shared/vectorImport/duplicates";
import { ELEMENT_FAMILIES, PATTERN_FAMILIES, TEMPLATE_FAMILIES, artOf, elementFamily, patternFamily, templateFamily } from "@shared/vectorImport/categorize";
import { colourName, pieceNames, styleName, uniqueName } from "@shared/vectorImport/styleName";
import { designToTemplate, elementToBackground, elementToShape, patternToDef, planTemplateLayers, type TemplateLayerPlan } from "@shared/vectorImport/toLibrary";
import { HeroBanner } from "../components/hero";
import { Banner, Dialog, EmptyState, PageHeader, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { plural } from "../lib/format";
import { importActions, importedLibrary, loadImportedLibrary, useLibraryVersion } from "../studio/importedLibrary";
import { useTemplates } from "../studio/templates";
import { readDesignInBackground } from "../studio/vectorImportClient";
import { api } from "../lib/api";
import { importBatchId, toAdditions, type ReviewBatch, type ReviewBatchState, type ReviewItem, type ReviewKind } from "@shared/review";

/**
 * Template admin only: read an EPS or SVG design, show every element and pattern found in it, and save the ones
 * the admin ticks (elements as elements or backgrounds, plus the whole design as a template) to this computer's
 * library.
 */

const ACCEPT = ".eps,.ai,.svg";

/** An SVG string as an image URL (a data URL: the app's content policy allows those for images, not blob URLs). */
function useSvgUrl(svg: string | null): string | null {
  return useMemo(() => (svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null), [svg]);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Light artwork sits on dark stone, everything else on the panel colour, so every piece can be seen. */
const stageFor = (colors: string[]) => (colors.length && colors.every((c) => luminance(c) > 0.72) ? "dark" : "light");

function elementSvg(el: ElementCandidate): string {
  if (el.path) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" width="${el.art.vw}" height="${el.art.vh}"><path d="${el.path}" fill="${el.colors[0]}"/></svg>`;
  }
  return artToSvg(el.art);
}

function shapeSvg(s: ShapeDef): string {
  if (s.art) return artToSvg(s.art);
  const w = s.box ? s.box.w * 100 : 100;
  const h = s.box ? s.box.h * 100 : 100;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" width="${w}" height="${h}"><path d="${s.path}" fill="${s.color ?? "#57534e"}"/></svg>`;
}

/**
 * A preview drawn only once it scrolls near the screen: until then it is a light placeholder, and the SVG markup
 * (which can be large for a whole design) is not even built. Pass `svg` as a function to defer building it too.
 */
function Thumb({ svg, stage, label }: { svg: string | (() => string); stage: "light" | "dark"; label?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  const markup = useMemo(() => (seen ? (typeof svg === "function" ? svg() : svg) : null), [seen, svg]);
  const url = useSvgUrl(markup);
  return (
    <span ref={ref} className={`imp-thumb ${stage}${url ? "" : " waiting"}`}>
      {url ? <img src={url} alt={label ?? ""} decoding="async" draggable={false} /> : null}
    </span>
  );
}

interface Pick {
  on: boolean;
  name: string;
  /** Its category in the library, picked from what it is; the admin can change it or type a new one. */
  group?: string;
}

/** What a piece of the design is saved as. */
type Kind = "element" | "background";

type ElementPick = Pick & { as: Kind };

interface Review {
  file: string;
  ms: number;
  ex: Extraction;
  /** Choices per card (an element's id, or a combination's id), once the admin changes something on it. */
  elements: Record<string, Partial<ElementPick>>;
  /** Each element's starting name. */
  names: Record<string, string>;
  /** Starting names of combinations, by colour key ("… group 1"). */
  groupNames: Record<string, string>;
  /** Same-coloured elements shown as one card. */
  combine: boolean;
  /** Elements taken out of their colour's combination. */
  apart: string[];
  /** Pieces unticked inside a combination: left out of the combined element (the template still keeps them). */
  left: string[];
  /** Logos and lettering (by element id): never saved, and taken off the template, which gets its own lettering. */
  marked: string[];
  /** Pieces the admin merged into one new element on the canvas, in the order they were made. */
  merges: { id: string; name: string; members: string[] }[];
  /** Patterns already in the library (by pattern id), found when the file was read. */
  patternsInLibrary: Record<string, LibraryMatch>;
  patterns: Record<string, Pick>;
  /** `layered`: one layer per card in the template, instead of the whole design as one layer. */
  template: { on: boolean; name: string; group: string; lettering: boolean; layered: boolean };
}

/** The pieces a card saves: a combination's ticked pieces (never none: the last one can't be unticked). */
function keptMembers(card: ElementCard, left: readonly string[]): ElementCandidate[] {
  if (card.members.length === 1) return card.members;
  const kept = card.members.filter((m) => !left.includes(m.id));
  return kept.length ? kept : card.members;
}

/** The element a card stands for: one piece, or its ticked pieces combined (made once per set of pieces). */
const combined = new WeakMap<Extraction, Map<string, ElementCandidate>>();
function cardElement(card: ElementCard, ex: Extraction, name: string, left: readonly string[] = []): ElementCandidate {
  const members = keptMembers(card, left);
  if (members.length === 1) return members[0];
  const cache = combined.get(ex) ?? new Map<string, ElementCandidate>();
  combined.set(ex, cache);
  const key = card.id + ":" + members.map((m) => m.id).join(",");
  let el = cache.get(key);
  if (!el) {
    el = combineElements(members, ex, card.id, name);
    cache.set(key, el);
  }
  return el;
}

/** The library element or background a card already is (combinations are checked as the piece they make). */
function inLibrary(review: Review, card: ElementCard): LibraryMatch | null {
  return findElementInLibrary(cardElement(card, review.ex, cardName(review, card), review.left), SHAPES, BACKGROUNDS);
}

/** A card's choices: what the admin set, else everything ticked except what was hidden or already in the library. */
function cardPick(review: Review, card: ElementCard): ElementPick {
  const el = cardElement(card, review.ex, cardName(review, card), review.left);
  const set = review.elements[card.id] ?? {};
  return {
    on: set.on ?? (!el.hidden && !inLibrary(review, card)),
    as: set.as ?? (el.suggest === "background" ? "background" : "element"),
    name: set.name ?? cardName(review, card),
    group: set.group ?? cardFamily(card, review.left),
  };
}

/** An element's or background's category, measured once per piece. */
const families = new WeakMap<ElementCandidate, string>();
function familyOf(el: ElementCandidate): string {
  let f = families.get(el);
  if (!f) {
    f = elementFamily(el);
    families.set(el, f);
  }
  return f;
}

/** A card's category: its piece's, or for a combination the one most of its ticked pieces share, by size. */
function cardFamily(card: ElementCard, left: readonly string[]): string {
  const members = keptMembers(card, left);
  if (members.length === 1) return familyOf(members[0]);
  const weight = new Map<string, number>();
  for (const m of members) weight.set(familyOf(m), (weight.get(familyOf(m)) ?? 0) + m.box.w * m.box.h * m.copies);
  return [...weight.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** Categories offered for each kind: the importer's families first, then the library's own (and new ones made). */
const ELEMENT_CATEGORIES = () => [...new Set([...ELEMENT_FAMILIES, ...SHAPE_GROUPS])];
const BACKGROUND_CATEGORIES = () => [...new Set([...ELEMENT_FAMILIES, ...BACKGROUND_GROUPS])];
const PATTERN_CATEGORIES = () => [...new Set([...PATTERN_FAMILIES, ...PATTERN_GROUPS])];
const TEMPLATE_CATEGORIES = () => [...new Set([...TEMPLATE_FAMILIES, ...TEMPLATE_GROUPS])];

/** "Name group 1", "Name group 2"… for each colour that has more than one piece, in the order they appear. */
function groupNamesFor(ex: Extraction): Record<string, string> {
  const count = new Map<string, number>();
  for (const e of ex.elements) count.set(colourKey(e), (count.get(colourKey(e)) ?? 0) + 1);
  const names: Record<string, string> = {};
  const used: string[] = [];
  for (const e of ex.elements) {
    const key = colourKey(e);
    if ((count.get(key) ?? 0) > 1 && !names[key]) {
      // "Orange pieces": all the pieces in one colour, named by the colour so each layer is told apart at a glance.
      names[key] = uniqueName(`${colourName(e.colors[0] ?? "#000000")} pieces`, used);
      used.push(names[key]);
    }
  }
  return names;
}

/**
 * Each element named by what it is ("Orange splash", "Black shards"), not the design's name and a number, so the
 * template's layers read apart in the Layers panel. Names given in the source file are kept.
 */
function elementNames(ex: Extraction): Record<string, string> {
  const generic = (n: string) => !n.trim() || /^(Shape|Group|Object|Path|Layer|Compound)\b/i.test(n);
  // Flat pieces keep only their outline: name them from it, not from their (empty) artwork.
  const named = pieceNames(ex.elements.map(artOf), ex.elements.map((e) => e.box));
  return Object.fromEntries(ex.elements.map((e, i) => [e.id, generic(e.name) ? named[i] : e.name]));
}

/** A card's starting name: its element's, or its colour group's when combined. */
const cardName = (review: Review, card: ElementCard) =>
  card.id.startsWith("merge:")
    ? (review.merges.find((m) => m.id === card.id)?.name ?? "Merged piece")
    : card.members.length > 1
      ? review.groupNames[card.key]
      : review.names[card.members[0].id];

/**
 * The template's layers: one per card, named as the card is (ticked or not: the template keeps the whole design),
 * and one for what belongs to no card ("Other details"). Stacked as in the file.
 */
function templateLayers(review: Review): TemplateLayerPlan[] {
  const byElement = new Map<string, { key: string; name: string }>();
  for (const card of cardsOf(review)) {
    const name = cardPick(review, card).name.trim() || cardName(review, card);
    for (const m of card.members) byElement.set(m.id, { key: card.id, name });
  }
  const other = { key: "", name: "Other details" };
  return planTemplateLayers(templateDesign(review).parts, (owner) => (owner ? byElement.get(owner) ?? other : other));
}

/** The elements that are art: everything but the logos and lettering left out. */
const artElements = (review: Review) => review.ex.elements.filter((e) => !review.marked.includes(e.id));

/** The cards: the admin's merged pieces first, then the rest (each colour combined, or each piece alone). */
function buildCards(review: Review, art: ElementCandidate[]): ElementCard[] {
  const byId = new Map(art.map((e) => [e.id, e]));
  const merged = new Set(review.merges.flatMap((m) => m.members));
  const mergeCards = review.merges
    .map((m) => ({ id: m.id, key: `merge|${m.id}`, members: m.members.map((id) => byId.get(id)).filter((e): e is ElementCandidate => !!e) }))
    .filter((c) => c.members.length);
  return [...mergeCards, ...elementCards(art.filter((e) => !merged.has(e.id)), review.combine, new Set(review.apart))];
}

const cardsOf = (review: Review) => buildCards(review, artElements(review));

/** The design without its logos and lettering: what the template is made from and what the preview shows. */
const stripped = new WeakMap<Extraction, Map<string, Extraction>>();
function templateDesign(review: Review): Extraction {
  const { ex } = review;
  if (!review.marked.length) return ex;
  const cache = stripped.get(ex) ?? new Map<string, Extraction>();
  stripped.set(ex, cache);
  const key = [...review.marked].sort().join(",");
  let out = cache.get(key);
  if (!out) {
    const gone = new Set(review.marked);
    const parts = ex.parts.filter((p) => !p.owner || !gone.has(p.owner));
    out = { ...ex, parts, design: { ...ex.design, groups: parts.flatMap((p) => p.groups) } };
    cache.set(key, out);
  }
  return out;
}

const baseName = (file: string) => file.replace(/\.[^.]+$/, "").trim() || "Imported design";

/** The design's style name, or nothing when the artwork can't be measured (the file name is used then). */
function styleNameOf(ex: Extraction): string | null {
  try {
    return ex.design.groups.length ? styleName(ex.design) : null;
  } catch {
    return null;
  }
}
const formatLabel = (ex: Extraction) => (ex.format === "illustrator-eps" ? "Illustrator EPS" : ex.format === "corel-eps" ? "CorelDRAW EPS" : "SVG");

function startReview(file: string, ms: number, ex: Extraction, taken: string[] = []): Review {
  // Every upload is named after its style ("Charcoal and Yellow Grunge Shards"), not its file; the admin can rename it.
  const name = uniqueName(styleNameOf(ex) ?? baseName(file), taken);
  return {
    file,
    ms,
    ex,
    elements: {},
    names: elementNames(ex),
    groupNames: groupNamesFor(ex),
    // Files with many pieces start with each colour combined; the admin can turn that off or take pieces out.
    combine: ex.elements.length > MERGE_ABOVE,
    apart: [],
    left: [],
    marked: ex.elements.filter((e) => e.marking).map((e) => e.id),
    merges: [],
    patternsInLibrary: Object.fromEntries(ex.patterns.flatMap((p) => {
      const m = findPatternInLibrary(p, PATTERNS);
      return m ? [[p.id, m]] : [];
    })),
    patterns: Object.fromEntries(ex.patterns.map((p) => [p.id, { on: !findPatternInLibrary(p, PATTERNS), name: p.source === "swatch" ? p.name : `${name} ${p.name.toLowerCase()}`, group: patternFamily(p) }])),
    template: { on: true, name, group: templateFamily(ex, new Set(ex.elements.filter((e) => e.marking).map((e) => e.id))), lettering: true, layered: true },
  };
}

export function ImportDesignsPage() {
  const navigate = useNavigate();
  const { confirm, toast } = useFeedback();
  const { canManage } = useTemplates();
  useLibraryVersion();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ file: string; elements: number; patterns: number; backgrounds: number; template: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Batch import open, with the files it starts with. */
  const [batch, setBatch] = useState<File[] | null>(null);

  async function open(file: File) {
    if (!/\.(eps|ai|svg)$/i.test(file.name)) {
      setError(`“${file.name}” is not an EPS or SVG file.`);
      return;
    }
    setError("");
    setSaved(null);
    setReview(null);
    setReading(file.name);
    const t0 = performance.now();
    try {
      const ex = await readDesignInBackground(file);
      setReview(startReview(file.name, performance.now() - t0, ex, importedLibrary().templates.map((t) => t.name)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(null);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const list = [...e.dataTransfer.files];
    if (list.length > 1) setBatch(list);
    else if (list[0]) void open(list[0]);
  }

  async function save() {
    if (!review) return;
    const { ex } = review;
    const picked = cardsOf(review).map((card) => ({ pick: cardPick(review, card), el: cardElement(card, ex, cardName(review, card), review.left) }));
    const ticked = (kind: Kind) => picked.filter((x) => x.pick.on && x.pick.as === kind);
    const shapes = ticked("element").map(({ el, pick }) => elementToShape(el, { id: createId("ielm"), label: pick.name.trim() || el.name, group: pick.group?.trim() || IMPORTED_SHAPE_GROUP }));
    const backgrounds = ticked("background").map(({ el, pick }) =>
      elementToBackground(el, { id: createId("ibkg"), label: pick.name.trim() || el.name, group: pick.group?.trim() || IMPORTED_BACKGROUND_GROUP }, ex),
    );
    const patterns = ex.patterns
      .filter((p) => review.patterns[p.id]?.on)
      .map((p) => patternToDef(p, { id: createId("ipat"), label: review.patterns[p.id].name.trim() || p.name, category: review.patterns[p.id].group?.trim() || patternFamily(p) || IMPORTED_PATTERN_GROUP }, ex));
    const t = review.template;
    const templates = t.on
      ? [
          designToTemplate(templateDesign(review), {
            id: createId("itpl"),
            name: t.name.trim() || baseName(review.file),
            group: t.group.trim() || IMPORTED_TEMPLATE_GROUP,
            lettering: t.lettering,
            ...(t.layered ? { layers: templateLayers(review) } : {}),
          }),
        ]
      : [];
    setSaving(true);
    try {
      await importActions.add({ shapes, patterns, templates, backgrounds });
      setSaved({ file: review.file, elements: shapes.length, patterns: patterns.length, backgrounds: backgrounds.length, template: templates.length > 0 });
      setReview(null);
      toast(`Saved ${[templates.length ? "1 template" : "", shapes.length ? plural(shapes.length, "element") : "", backgrounds.length ? plural(backgrounds.length, "background") : "", patterns.length ? plural(patterns.length, "pattern") : ""].filter(Boolean).join(", ")}.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function discard() {
    if (!review) return;
    const ok = await confirm({ title: `Discard “${review.file}”?`, body: <>Nothing from this file has been saved yet.</>, confirmLabel: "Discard", danger: true });
    if (ok) setReview(null);
  }

  if (!canManage) {
    return (
      <>
        <PageHeader title="Imports" />
        <EmptyState icon={Lock} title="Only the template admin can import designs">
          Sign in with the template admin account to turn EPS and SVG files into templates, elements, backgrounds and patterns.
        </EmptyState>
      </>
    );
  }

  const chooser = (
    <input
      ref={input}
      type="file"
      accept={ACCEPT}
      hidden
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) void open(f);
      }}
    />
  );

  return (
    <>
      <PageHeader title="Imports" />
      <HeroBanner
        compact
        art="designs"
        eyebrow="Template admin"
        title="Turn your own EPS and SVG designs into templates"
        actions={
          <>
            <button className="btn lg accent" type="button" onClick={() => input.current?.click()} disabled={!!reading || saving || !!batch}>
              <FileUp aria-hidden="true" /> Choose a file
            </button>
            <button className="btn lg on-dark" type="button" onClick={() => setBatch([])} disabled={!!reading || saving || !!batch || !!review}>
              <Files aria-hidden="true" /> Batch import
            </button>
          </>
        }
      >
        Each file is read layer by layer. Pick the elements, backgrounds and patterns worth keeping; they join the Studio library on this computer.
      </HeroBanner>
      {chooser}
      {error ? (
        <Banner tone="error" title="The file could not be imported" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {saved ? (
        <Banner
          tone="ok"
          title={`Saved from “${saved.file}”`}
          onClose={() => setSaved(null)}
          actions={
            <>
              <button type="button" className="btn sm" onClick={() => navigate("/designs")}>
                Open Projects
              </button>
              <button type="button" className="btn sm ghost" onClick={() => input.current?.click()}>
                Import another file
              </button>
            </>
          }
        >
          {[saved.template ? "The template is in Templates" : "", saved.elements ? `${plural(saved.elements, "element")} in Elements` : "", saved.backgrounds ? `${plural(saved.backgrounds, "background")} in Elements › Backgrounds` : "", saved.patterns ? `${plural(saved.patterns, "pattern")} in Patterns` : ""].filter(Boolean).join(" · ")}.
        </Banner>
      ) : null}

      {batch ? (
        <BatchImport initial={batch} onClose={() => setBatch(null)} />
      ) : reading ? (
        <div className="imp-reading" role="status" aria-live="polite">
          <span className="imp-spinner" aria-hidden="true" />
          <div>
            <strong>Reading {reading}</strong>
            <p className="hint">Opening every layer and looking for repeated motifs. Big files take a few seconds.</p>
          </div>
        </div>
      ) : review ? (
        <ReviewView review={review} setReview={setReview} onSave={save} onDiscard={discard} saving={saving} />
      ) : (
        <div
          className={dragging ? "imp-drop over" : "imp-drop"}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <FileUp aria-hidden="true" strokeWidth={1.5} />
          <strong>Drop an EPS or SVG file here</strong>
          <p className="hint">Illustrator and CorelDRAW EPS, or SVG from any app. One flat panel design per file works best. Drop several files to batch import them.</p>
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => input.current?.click()}>
              Choose a file
            </button>
            <button type="button" className="btn ghost" onClick={() => setBatch([])}>
              <Files aria-hidden="true" /> Batch import
            </button>
          </div>
        </div>
      )}

      {!review && !reading && !batch ? <Library /> : null}
    </>
  );
}

/* ---------------- review ---------------- */

function ReviewView({
  review,
  setReview,
  onSave,
  onDiscard,
  saving,
}: {
  review: Review;
  setReview: (r: Review) => void;
  onSave: () => void;
  onDiscard: () => void;
  saving: boolean;
}) {
  const { ex } = review;
  const shown = templateDesign(review);
  const design = useMemo(() => artToSvg(shown.design, ex.colors[0]), [shown, ex]);
  const designUrl = useSvgUrl(design);
  const [open, setOpen] = useState<string | null>(null);
  // How many layers the template gets (recounted as cards are combined, taken out or renamed).
  const layerCount = useMemo(() => (review.template.layered ? templateLayers(review).length : 1), [review]);
  const marked = useMemo(() => ex.elements.filter((e) => review.marked.includes(e.id)), [ex, review.marked]);
  const art = useMemo(() => ex.elements.filter((e) => !review.marked.includes(e.id)), [ex, review.marked]);
  const cards = useMemo(() => buildCards(review, art), [art, review.combine, review.apart, review.merges]); // eslint-disable-line react-hooks/exhaustive-deps
  // Left out as a logo or lettering, or kept as art again.
  const mark = (ids: string[]) => {
    if (cards.find((c) => c.id === open)?.members.every((m) => ids.includes(m.id))) setOpen(null);
    setReview({ ...review, marked: [...new Set([...review.marked, ...ids])], left: review.left.filter((x) => !ids.includes(x)) });
  };
  const keepAsArt = (id: string) => setReview({ ...review, marked: review.marked.filter((x) => x !== id) });
  const picks = cards.map((c) => cardPick(review, c));
  const elOn = picks.filter((p) => p.on && p.as === "element").length;
  const bgOn = picks.filter((p) => p.on && p.as === "background").length;
  const patOn = ex.patterns.filter((p) => review.patterns[p.id]?.on).length;
  const nothing = !elOn && !bgOn && !patOn && !review.template.on;
  const apart = new Set(review.apart);
  // Colours with more than one piece: only those can be combined.
  const shared = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of art) n.set(colourKey(e), (n.get(colourKey(e)) ?? 0) + 1);
    return n;
  }, [art]);
  const canCombine = [...shared.values()].some((n) => n > 1);
  // A piece taken out becomes its own card, ticked again.
  const takeOut = (ids: string[]) => setReview({ ...review, apart: [...new Set([...review.apart, ...ids])], left: review.left.filter((x) => !ids.includes(x)) });
  const putBack = (id: string) => setReview({ ...review, apart: review.apart.filter((x) => x !== id) });
  const openCard = open === "all" ? null : cards.find((c) => c.id === open && c.members.length > 1);
  const cardOfPiece = (id: string) => cards.find((c) => c.members.some((m) => m.id === id));
  // Whether a piece will be saved: its card is ticked, and within a combination the piece is too.
  const pieceIncluded = (id: string) => {
    const card = cardOfPiece(id);
    if (!card || !picks[cards.indexOf(card)]?.on) return false;
    return card.members.length === 1 || keptMembers(card, review.left).some((m) => m.id === id);
  };
  const setPiecesIncluded = (ids: string[], on: boolean) => {
    const elements = { ...review.elements };
    let left = new Set(review.left);
    for (const card of new Set(ids.map(cardOfPiece).filter((c): c is ElementCard => !!c))) {
      const mine = card.members.filter((m) => ids.includes(m.id)).map((m) => m.id);
      const cardOn = picks[cards.indexOf(card)]?.on;
      if (card.members.length === 1) elements[card.id] = { ...elements[card.id], on };
      else if (on) {
        // Ticking a piece of an unticked combination brings back that piece alone.
        if (!cardOn) left = new Set([...left, ...card.members.map((m) => m.id)]);
        for (const id of mine) left.delete(id);
        elements[card.id] = { ...elements[card.id], on: true };
      } else {
        const kept = keptMembers(card, [...left]).filter((m) => !mine.includes(m.id));
        // Leaving out every piece unticks the card instead (a combination always keeps at least one piece).
        if (!kept.length) elements[card.id] = { ...elements[card.id], on: false };
        else for (const id of mine) left.add(id);
      }
    }
    setReview({ ...review, elements, left: [...left] });
  };
  // Several pieces as one new element, wherever they came from; it starts ticked, named by what it is.
  const mergePieces = (ids: string[]) => {
    if (ids.length < 2) return;
    const id = `merge:${Date.now().toString(36)}`;
    const members = art.filter((e) => ids.includes(e.id));
    const whole = combineElements(members, ex, id, "");
    const used = [...review.merges.map((m) => m.name), ...Object.values(review.names)];
    const name = uniqueName(pieceNames([whole.path ? { vw: 100, vh: 100, groups: [{ color: whole.colors[0], d: whole.path }] } : whole.art], [whole.box])[0], used);
    setReview({
      ...review,
      merges: [...review.merges.map((m) => ({ ...m, members: m.members.filter((x) => !ids.includes(x)) })).filter((m) => m.members.length), { id, name, members: ids }],
      apart: review.apart.filter((x) => !ids.includes(x)),
      left: review.left.filter((x) => !ids.includes(x)),
      elements: { ...review.elements, [id]: { on: true } },
    });
    return id;
  };
  const unmerge = (id: string) => {
    if (open === id) setOpen(null);
    setReview({ ...review, merges: review.merges.filter((m) => m.id !== id) });
  };
  // Where each element sat in the file, shown only when they came from different places.
  const oneSource = new Set(ex.elements.map((e) => e.source)).size <= 1;
  const setEl = (id: string, p: Partial<Pick & { as: Kind }>) => setReview({ ...review, elements: { ...review.elements, [id]: { ...review.elements[id], ...p } } });
  const setPat = (id: string, p: Partial<Pick>) => setReview({ ...review, patterns: { ...review.patterns, [id]: { ...review.patterns[id], ...p } } });
  // One tab per kind of asset, so each is reviewed on its own.
  const [tab, setTab] = useState<Tab>(() => (picks.some((p) => p.as === "element") ? "element" : picks.length ? "background" : ex.patterns.length ? "pattern" : "element"));
  const other: Kind = tab === "background" ? "element" : "background";
  // Every ticked card on this tab moved to the other kind at once.
  const moveTicked = () =>
    setReview({ ...review, elements: { ...review.elements, ...Object.fromEntries(cards.filter((_, i) => picks[i].on && picks[i].as === tab).map((c) => [c.id, { ...review.elements[c.id], as: other }])) } });
  const elCount = picks.filter((p) => p.as === "element").length;
  const dupCards = cards.filter((c, i) => picks[i].as === tab && inLibrary(review, c)).length;
  const tabCards = picks.filter((p) => p.as === tab).length;
  // A file can split into hundreds of pieces: draw this tab's cards a page at a time as they scroll into view.
  const pagedMarks = usePagedList(marked, 48, []);
  const pagedPatterns = usePagedList(ex.patterns, 48, []);
  const paged = usePagedList(cards.map((_, i) => i).filter((i) => picks[i].as === tab), 48, [tab]);
  const dupPatterns = Object.keys(review.patternsInLibrary).length;
  const bgCount = picks.length - elCount;
  const all = (kind: "elements" | "patterns", on: boolean) =>
    kind === "elements"
      ? setReview({ ...review, elements: { ...review.elements, ...Object.fromEntries(cards.filter((_, i) => picks[i].as === tab).map((c) => [c.id, { ...review.elements[c.id], on }])) } })
      : setReview({ ...review, patterns: Object.fromEntries(Object.entries(review.patterns).map(([k, v]) => [k, { ...v, on }])) });

  return (
    <div className="imp-review">
      <aside className="imp-side" aria-label="The design">
        <figure className="imp-design">
          {designUrl ? (
            <img
              src={designUrl}
              alt={marked.length ? `The design from ${review.file}, without its logos and lettering` : `The whole design from ${review.file}`}
              style={{ aspectRatio: `${ex.width} / ${ex.height}` }}
            />
          ) : null}
          {marked.length ? <figcaption className="imp-design-note">Shown without its logos and lettering, as the template will be.</figcaption> : null}
        </figure>
        <section className="imp-template" aria-label="Template">
          <label className="imp-check">
            <input type="checkbox" checked={review.template.on} onChange={(e) => setReview({ ...review, template: { ...review.template, on: e.target.checked } })} />
            <span>
              <strong>Save the whole design as a template</strong>
              <small>On the front and sleeves as drawn, mirrored on the back.</small>
            </span>
          </label>
          <fieldset disabled={!review.template.on}>
            <div className="field">
              <label htmlFor="imp-tpl-name">Template name</label>
              <input id="imp-tpl-name" className="input" value={review.template.name} onChange={(e) => setReview({ ...review, template: { ...review.template, name: e.target.value } })} />
            </div>
            <div className="field">
              <label htmlFor="imp-tpl-group">Category in Templates</label>
              <input id="imp-tpl-group" className="input" list="imp-tpl-groups" value={review.template.group} onChange={(e) => setReview({ ...review, template: { ...review.template, group: e.target.value } })} />
              <datalist id="imp-tpl-groups">
                {TEMPLATE_CATEGORIES().map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <label className="imp-check small">
              <input type="checkbox" checked={review.template.lettering} onChange={(e) => setReview({ ...review, template: { ...review.template, lettering: e.target.checked } })} />
              <span>Add the team name, player name and number</span>
            </label>
            <label className="imp-check small">
              <input type="checkbox" checked={review.template.layered} onChange={(e) => setReview({ ...review, template: { ...review.template, layered: e.target.checked } })} />
              <span>
                Keep the design's layers
                <small>{review.template.layered ? `${plural(layerCount, "layer")}, one per card below, named like the cards.` : "The whole design as one layer."}</small>
              </span>
            </label>
          </fieldset>
        </section>
        <dl className="imp-facts">
          <div>
            <dt>File</dt>
            <dd title={review.file}>{review.file}</dd>
          </div>
          <div>
            <dt>Made in</dt>
            <dd>{ex.creator ? `${formatLabel(ex)} · ${ex.creator.replace(/\(R\)/g, "").replace(/\s*\(64-Bit\)/i, "")}` : formatLabel(ex)}</dd>
          </div>
          <div>
            <dt>Artboard</dt>
            <dd className="mono">
              {Math.round(ex.width)} × {Math.round(ex.height)} pt
            </dd>
          </div>
          <div>
            <dt>{ex.layers.length === 1 ? "Layer" : "Layers"}</dt>
            <dd>
              {ex.layers.map((l) => (
                <span key={l.name} className="imp-layer">
                  {l.name} <span className="mono">{l.paths.toLocaleString()} paths</span>
                  {l.hidden ? <span className="mono"> · {l.hidden.toLocaleString()} hidden</span> : null}
                </span>
              ))}
            </dd>
          </div>
        </dl>
        {ex.notes.length ? (
          <ul className="imp-notes">
            {ex.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}

      </aside>

      <div className="imp-main">
        <div
          className="imp-tabs"
          role="tablist"
          aria-label="What was found"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const order = TABS.map((t) => t[0]);
            const next = order[(order.indexOf(tab) + (e.key === "ArrowRight" ? 1 : order.length - 1)) % order.length];
            setTab(next);
            (e.currentTarget.querySelector(`#imp-tab-${next}`) as HTMLElement | null)?.focus();
          }}
        >
          {TABS.map(([k, label, Icon]) => {
            const n = k === "element" ? elCount : k === "background" ? bgCount : k === "pattern" ? ex.patterns.length : marked.length;
            return (
              <button
                key={k}
                id={`imp-tab-${k}`}
                type="button"
                role="tab"
                aria-selected={tab === k}
                aria-controls="imp-tab-panel"
                tabIndex={tab === k ? 0 : -1}
                className={tab === k ? "on" : ""}
                onClick={() => setTab(k)}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
                <span className="imp-count">{n}</span>
              </button>
            );
          })}
        </div>
        <div id="imp-tab-panel" role="tabpanel" aria-labelledby={`imp-tab-${tab}`} className="imp-tab-panel">
        {tab === "element" || tab === "background" ? (
        <section className="imp-section" aria-labelledby="imp-el-title">
          <header className="imp-section-head">
            <div>
              <h2 id="imp-el-title">
                {tab === "element" ? "Elements" : "Backgrounds"} <span className="imp-count">{tabCards}</span>
              </h2>
              <p className="hint">
                {tab === "element" ? (
                  <>
                    An <strong>element</strong> is placed and moved like a shape. Tick what to keep; unticked pieces are left out.
                  </>
                ) : (
                  <>
                    A <strong>background</strong> covers a whole part, behind everything else. Tick what to keep; unticked pieces are left out.
                  </>
                )}
              </p>
            </div>
            {art.length ? (
              <div className="btn-row">
                <button type="button" className="btn sm ghost" onClick={() => setOpen("all")} aria-haspopup="dialog">
                  <Frame aria-hidden="true" /> Open on canvas
                </button>
                <button type="button" className="btn sm ghost" onClick={() => all("elements", true)}>
                  <CheckCheck aria-hidden="true" /> Tick all
                </button>
                <button type="button" className="btn sm ghost" onClick={() => all("elements", false)}>
                  <X aria-hidden="true" /> Untick all
                </button>
              </div>
            ) : null}
          </header>
          {dupCards ? (
            <p className="imp-dup-sum" role="status">
              <Copy aria-hidden="true" /> {dupCards === cards.length ? "All of these are" : `${plural(dupCards, "piece")} ${dupCards === 1 ? "is" : "are"}`} already in the library, so{" "}
              {dupCards === 1 ? "it starts" : "they start"} unticked.
            </p>
          ) : null}
          <datalist id="imp-cat-element">
            {ELEMENT_CATEGORIES().map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <datalist id="imp-cat-background">
            {BACKGROUND_CATEGORIES().map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          {canCombine ? (
            <label className="imp-check imp-combine">
              <input
                type="checkbox"
                checked={review.combine}
                onChange={(e) => {
                  setOpen(null);
                  setReview({ ...review, combine: e.target.checked });
                }}
              />
              <span>
                <strong>Combine pieces of the same colour</strong>
                <small>
                  {review.combine
                    ? `${art.length} pieces shown as ${cards.length}. Open a combined card to see its pieces and take any out.`
                    : `All ${art.length} pieces are shown on their own.`}
                </small>
              </span>
            </label>
          ) : null}
          {tabCards ? (
            <div className="imp-kind-bar">
              <p className="hint">Use the switch on a card to move it to {other === "element" ? "Elements" : "Backgrounds"}.</p>
              <button type="button" className="btn sm ghost" onClick={moveTicked} disabled={!picks.some((p) => p.on && p.as === tab)}>
                {other === "element" ? <Shapes aria-hidden="true" /> : <Wallpaper aria-hidden="true" />} Move ticked to {other === "element" ? "Elements" : "Backgrounds"}
              </button>
            </div>
          ) : null}
          {art.length ? (
            <>
              <ul className="imp-grid">
                {paged.visible.map((i) => {
                  const card = cards[i];
                  const el = cardElement(card, ex, cardName(review, card), review.left);
                  const pick = picks[i];
                  const kept = keptMembers(card, review.left).length;
                  const many = card.members.length > 1;
                  const lone = review.combine && apart.has(card.id) && (shared.get(card.key) ?? 0) > 1;
                  return (
                    <Fragment key={card.id}>
                      <PickCard
                        pick={pick}
                        svg={() => elementSvg(el)}
                        stage={stageFor(el.colors)}
                        onToggle={(on) => setEl(card.id, { on })}
                        onRename={(name) => setEl(card.id, { name })}
                        colors={el.colors}
                        tags={[el.copies > 1 ? `${el.copies} copies` : "", el.colors.length > 1 ? `${el.colors.length} colours` : ""].filter(Boolean)}
                        hidden={el.hidden}
                        source={oneSource ? undefined : el.source}
                        kind={pick.as}
                        onKind={(as) => setEl(card.id, { as })}
                        categories={pick.as === "background" ? "imp-cat-background" : "imp-cat-element"}
                        onGroup={(group) => setEl(card.id, { group })}
                        suggested={el.suggest === "background" ? "background" : "element"}
                        onMark={() => mark(card.members.map((m) => m.id))}
                        inLibrary={inLibrary(review, card)}
                        action={
                          many ? (
                            <button type="button" className="imp-link" aria-haspopup="dialog" onClick={() => setOpen(card.id)}>
                              <Layers aria-hidden="true" /> {kept < card.members.length ? `${kept} of ${card.members.length} pieces` : `${card.members.length} pieces`}
                            </button>
                          ) : lone ? (
                            <button type="button" className="imp-link" onClick={() => putBack(card.id)} title="Put it back with the other pieces of its colour">
                              <Undo2 aria-hidden="true" /> Put back
                            </button>
                          ) : null
                        }
                      />
                    </Fragment>
                  );
                })}
              </ul>
              {paged.more}
            </>
          ) : (
            <p className="imp-empty">{ex.elements.length ? "Every piece is left out as a logo or text." : "No separate elements were found in this file."}</p>
          )}
          {art.length && !tabCards ? (
            <p className="imp-empty">
              Nothing is set as {tab === "element" ? "an element" : "a background"}.{" "}
              {picks.length ? (
                <button type="button" className="imp-link" onClick={() => setTab(other)}>
                  See the {other === "element" ? "elements" : "backgrounds"}
                </button>
              ) : null}
            </p>
          ) : null}
          {openCard || open === "all" ? (
            <PiecesCanvas
              title={openCard ? `Pieces in “${picks[cards.indexOf(openCard)]?.name ?? cardName(review, openCard)}”` : "All pieces on the design"}
              members={openCard ? openCard.members : art}
              ex={ex}
              designUrl={designUrl}
              names={review.names}
              stage={stageFor(openCard ? openCard.members.flatMap((m) => m.colors) : ex.colors)}
              included={pieceIncluded}
              onInclude={setPiecesIncluded}
              onMerge={(ids) => {
                const id = mergePieces(ids);
                // Merging the whole of a card's pieces leaves nothing behind it: show the new card instead.
                if (id && openCard && openCard.members.every((m) => ids.includes(m.id))) setOpen(id);
              }}
              onMark={(ids) => mark(ids)}
              onTakeOut={openCard && !openCard.id.startsWith("merge:") ? (ids) => takeOut(ids) : undefined}
              onSeparate={openCard ? () => (openCard.id.startsWith("merge:") ? unmerge(openCard.id) : takeOut(openCard.members.map((m) => m.id))) : undefined}
              separateLabel={openCard?.id.startsWith("merge:") ? "Unmerge" : "Separate all"}
              onClose={() => setOpen(null)}
            />
          ) : null}
        </section>
        ) : null}

        {tab === "marks" ? (
        <section className="imp-section imp-marks" aria-labelledby="imp-marks-title">
          <header className="imp-section-head">
            <div>
              <h2 id="imp-marks-title">
                Logos and text <span className="imp-count">{marked.length}</span>
              </h2>
              <p className="hint">
                Left out of everything: not saved as elements or backgrounds, and taken off the template.
                {review.template.lettering ? " The template gets its own team name, player name and number instead." : ""}
              </p>
            </div>
          </header>
          {marked.length ? (
            <>
            <ul className="imp-marks-grid">
              {pagedMarks.visible.map((m) => (
                <li key={m.id}>
                  <Thumb svg={() => elementSvg(m)} stage={stageFor(m.colors)} label={review.names[m.id]} />
                  <span className="imp-piece-name" title={review.names[m.id]}>
                    {review.names[m.id]}
                  </span>
                  <span className="imp-mark-kind">{m.marking === "logo" ? "Logo" : m.marking === "text" ? "Text" : "Left out by you"}</span>
                  <button type="button" className="btn sm ghost" onClick={() => keepAsArt(m.id)} aria-label={`Keep ${review.names[m.id]} as art`}>
                    <Undo2 aria-hidden="true" /> Keep as art
                  </button>
                </li>
              ))}
            </ul>
            {pagedMarks.more}
            </>
          ) : (
            <p className="imp-empty">No logos or text were found. If a card is one, choose “Logo or text? Leave it out” on it.</p>
          )}
        </section>
        ) : null}

        {tab === "pattern" ? (
        <section className="imp-section" aria-labelledby="imp-pat-title">
          <header className="imp-section-head">
            <div>
              <h2 id="imp-pat-title">
                Patterns <span className="imp-count">{ex.patterns.length}</span>
              </h2>
              <p className="hint">Swatches saved in the file, and motifs repeated on a grid. They become recolourable textures.</p>
            </div>
            {ex.patterns.length > 1 ? (
              <div className="btn-row">
                <button type="button" className="btn sm ghost" onClick={() => all("patterns", true)}>
                  <CheckCheck aria-hidden="true" /> Tick all
                </button>
                <button type="button" className="btn sm ghost" onClick={() => all("patterns", false)}>
                  <X aria-hidden="true" /> Untick all
                </button>
              </div>
            ) : null}
          </header>
          {ex.patterns.length ? (
            <>
              {dupPatterns ? (
                <p className="imp-dup-sum" role="status">
                  <Copy aria-hidden="true" /> {dupPatterns === ex.patterns.length ? "All of these are" : `${plural(dupPatterns, "pattern")} ${dupPatterns === 1 ? "is" : "are"}`} already in the library, so{" "}
                  {dupPatterns === 1 ? "it starts" : "they start"} unticked.
                </p>
              ) : null}
              <datalist id="imp-cat-pattern">
                {PATTERN_CATEGORIES().map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <ul className="imp-grid">
                {pagedPatterns.visible.map((p) => (
                  <PickCard
                    key={p.id}
                    pick={review.patterns[p.id]}
                    svg={() => patternSvg(p)}
                    stage={luminance(p.color) > 0.72 ? "dark" : "light"}
                    onToggle={(on) => setPat(p.id, { on })}
                    onRename={(name) => setPat(p.id, { name })}
                    categories="imp-cat-pattern"
                    inLibrary={review.patternsInLibrary[p.id]}
                    onGroup={(group) => setPat(p.id, { group })}
                    colors={[p.color]}
                    tags={[p.source === "swatch" ? "Swatch in the file" : `Repeats ${p.repeats.toLocaleString()} times`]}
                    fill
                  />
                ))}
              </ul>
              {pagedPatterns.more}
            </>
          ) : (
            <p className="imp-empty">No pattern swatches or regular repeats were found. Repeating textures can still be saved as elements.</p>
          )}
        </section>
        ) : null}
        </div>
      </div>

      <div className="imp-bar" role="region" aria-label="Save">
        <p aria-live="polite">
          {nothing ? (
            "Nothing ticked yet."
          ) : (
            <>
              <strong>Saving</strong> {[review.template.on ? "1 template" : "", elOn ? plural(elOn, "element") : "", bgOn ? plural(bgOn, "background") : "", patOn ? plural(patOn, "pattern") : ""].filter(Boolean).join(", ")}
            </>
          )}
        </p>
        <div className="btn-row">
          <button type="button" className="btn ghost" onClick={onDiscard} disabled={saving}>
            <RotateCcw aria-hidden="true" /> Start over
          </button>
          <button type="button" className="btn primary" onClick={onSave} disabled={saving || nothing}>
            {saving ? "Saving…" : "Save to library"}
          </button>
        </div>
      </div>
    </div>
  );
}

function patternSvg(p: PatternCandidate): string {
  const ink = p.color;
  const bg = luminance(ink) > 0.72 ? "#44403c" : "#f3f2ef";
  return tileToSvg(p.tile, ink, 240, 240, bg, p.angle);
}

function PickCard({
  pick,
  svg,
  stage,
  onToggle,
  onRename,
  colors,
  tags,
  hidden,
  source,
  fill = false,
  kind,
  onKind,
  action,
  open,
  suggested,
  onMark,
  categories,
  onGroup,
  inLibrary,
}: {
  pick: Pick;
  svg: string | (() => string);
  stage: "light" | "dark";
  onToggle: (on: boolean) => void;
  onRename: (name: string) => void;
  colors: string[];
  tags: string[];
  hidden?: boolean;
  source?: string;
  fill?: boolean;
  /** Elements only: saved as an element or a background. */
  kind?: Kind;
  onKind?: (kind: Kind) => void;
  /** What the importer would pick for this piece (big one-colour textures: background). */
  suggested?: Kind;
  /** A button under the colours (see the pieces, put back). */
  action?: ReactNode;
  /** Its pieces are showing below. */
  open?: boolean;
  /** Leave it out as a logo or lettering. */
  onMark?: () => void;
  /** The id of the list of categories to offer, and what to do when one is chosen or typed. */
  categories?: string;
  onGroup?: (group: string) => void;
  /** The same thing is already in the library: it starts unticked, and says which one. */
  inLibrary?: LibraryMatch | null;
}) {
  const catId = useId();
  return (
    <li className={[pick.on ? "imp-card on" : "imp-card", open ? "open" : ""].filter(Boolean).join(" ")}>
      <label className="imp-pick" title={pick.on ? "Ticked: will be saved" : "Not ticked: will be left out"}>
        <input type="checkbox" checked={pick.on} onChange={(e) => onToggle(e.target.checked)} aria-label={`Save ${pick.name}`} />
        <span className={fill || kind === "background" ? "imp-thumb-wrap fill" : "imp-thumb-wrap"}>
          <Thumb svg={svg} stage={stage} />
        </span>
        {kind ? (
          <span className={`imp-use ${kind}`} aria-hidden="true">
            {kind === "background" ? <Wallpaper /> : <Shapes />}
            {kind === "background" ? "Background" : "Element"}
          </span>
        ) : null}
        {inLibrary ? (
          <span className="imp-flag imp-dup">
            <Copy aria-hidden="true" /> Already in library
          </span>
        ) : null}
        {hidden ? (
          <span className="imp-flag">
            <EyeOff aria-hidden="true" /> Hidden in file
          </span>
        ) : null}
      </label>
      {inLibrary ? (
        <p className="imp-dup-note">
          Same as “{inLibrary.label}” in {LIBRARY_PLACE[inLibrary.kind]} › {inLibrary.group}. Tick it to save another copy.
        </p>
      ) : null}
      {/* A one-line field that wraps long names instead of hiding their end. */}
      <textarea
        className="imp-name"
        rows={1}
        value={pick.name}
        onChange={(e) => onRename(e.target.value.replace(/\n/g, " "))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        aria-label="Name"
        disabled={!pick.on}
        spellCheck={false}
      />
      {kind && onKind ? <KindSwitch name={pick.name} kind={kind} onKind={onKind} disabled={!pick.on} suggested={suggested} /> : null}
      {onGroup ? (
        <div className="imp-cat">
          <label htmlFor={catId}>Category</label>
          <input
            id={catId}
            className="input sm"
            list={categories}
            value={pick.group ?? ""}
            onChange={(e) => onGroup(e.target.value)}
            disabled={!pick.on}
            placeholder="Type or pick one"
            spellCheck={false}
          />
        </div>
      ) : null}
      <div className="imp-meta">
        <span className="imp-swatches" aria-label={`Colours: ${colors.join(", ")}`}>
          {colors.slice(0, 5).map((c) => (
            <span key={c} style={{ background: c }} />
          ))}
        </span>
        {tags.map((t) => (
          <span key={t}>{t}</span>
        ))}
        {action}
      </div>
      {onMark ? (
        <button type="button" className="imp-link imp-mark" onClick={onMark} aria-label={`Leave ${pick.name} out as a logo or text`} title="A logo or text: left out of the library and the template">
          <Type aria-hidden="true" /> Logo or text? Leave it out
        </button>
      ) : null}
      {source ? <p className="imp-source mono">{source}</p> : null}
    </li>
  );
}

/** Where a library match lives, as the panels name it. */
const LIBRARY_PLACE: Record<LibraryMatch["kind"], string> = { element: "Elements", background: "Backgrounds", pattern: "Patterns" };

/** What each use means, shown under the switch for the chosen one. */
const KIND_HELP: Record<Kind, string> = {
  element: "Placed and moved like a shape",
  background: "Covers a whole part, behind everything",
};

/** Element or background: two labelled options (arrow keys move between them, as in any radio group). */
function KindSwitch({ name, kind, onKind, disabled, suggested }: { name: string; kind: Kind; onKind: (k: Kind) => void; disabled: boolean; suggested?: Kind }) {
  const options: { k: Kind; label: string; Icon: typeof Shapes }[] = [
    { k: "element", label: "Element", Icon: Shapes },
    { k: "background", label: "Background", Icon: Wallpaper },
  ];
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next: Kind = kind === "element" ? "background" : "element";
    onKind(next);
    (e.currentTarget.querySelector(`[data-kind="${next}"]`) as HTMLButtonElement | null)?.focus();
  };
  return (
    <div className="imp-use-field">
      <div className="imp-kind" role="radiogroup" aria-label={`Use ${name} as`} onKeyDown={onKey}>
        {options.map(({ k, label, Icon }) => (
          <button
            key={k}
            type="button"
            role="radio"
            data-kind={k}
            aria-checked={kind === k}
            tabIndex={kind === k ? 0 : -1}
            className={kind === k ? "on" : ""}
            disabled={disabled}
            onClick={() => onKind(k)}
            title={KIND_HELP[k]}
          >
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <p className="imp-use-help">
        {KIND_HELP[kind]}
        {suggested === "background" ? <span className="imp-suggest">{kind === "background" ? "Suggested for this texture" : "Looks like a background texture"}</span> : null}
      </p>
    </div>
  );
}

/**
 * The pieces of a combined card, in a window: untick a piece to leave it out of the combined element, or take it
 * out to keep it as its own card.
 */
/**
 * The pieces on the design itself, beside a layers list: click a piece (on the canvas or in the list) to select it,
 * then tick or untick, merge several into one new element, take them out or leave them out as a logo or text.
 * The rest of the design shows faintly behind, so it is clear where each piece sits.
 */
type Tab = Kind | "pattern" | "marks";
const TABS: [Tab, string, typeof Shapes][] = [
  ["element", "Elements", Shapes],
  ["background", "Backgrounds", Wallpaper],
  ["pattern", "Patterns", Grid3x3],
  ["marks", "Logos and text", Type],
];

function PiecesCanvas({
  title,
  members,
  ex,
  designUrl,
  names,
  stage,
  included,
  onInclude,
  onMerge,
  onMark,
  onTakeOut,
  onSeparate,
  separateLabel,
  onClose,
}: {
  title: string;
  members: ElementCandidate[];
  ex: Extraction;
  designUrl: string | null;
  names: Record<string, string>;
  stage: "light" | "dark";
  included: (id: string) => boolean;
  onInclude: (ids: string[], on: boolean) => void;
  onMerge: (ids: string[]) => void;
  onMark: (ids: string[]) => void;
  /** Combinations only: each selected piece becomes its own card. */
  onTakeOut?: (ids: string[]) => void;
  onSeparate?: () => void;
  separateLabel?: string;
  onClose: () => void;
}) {
  const W = ex.width;
  const H = ex.height;
  const [selected, setSelected] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  // Area selection: the box being dragged (design units) and how it changes the selection.
  const [area, setArea] = useState<{ x0: number; y0: number; x1: number; y1: number; mode: "set" | "add" | "remove" } | null>(null);
  const dragged = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<"pieces" | "design">(members.length < ex.elements.length ? "pieces" : "design");
  const ids = members.map((m) => m.id);
  // Selection follows what is still here (merged or taken out pieces leave).
  const sel = selected.filter((id) => ids.includes(id));
  /** Click selects just this piece; with Shift, Cmd or Ctrl it is added to or removed from the selection. */
  const pick = (id: string, add: boolean) =>
    setSelected((cur) => {
      const here = cur.filter((x) => ids.includes(x));
      if (!add) return here.length === 1 && here[0] === id ? [] : [id];
      return here.includes(id) ? here.filter((x) => x !== id) : [...here, id];
    });
  const drawn = useMemo(() => members.map((m) => ({ m, groups: placed(m, W, H) })), [members, W, H]);
  // The view: the pieces' own area with a margin, or the whole artboard.
  const vb = useMemo(() => {
    if (view === "design" || !members.length) return [0, 0, W, H];
    const x0 = Math.min(...members.map((m) => m.box.x)) * W;
    const y0 = Math.min(...members.map((m) => m.box.y)) * H;
    const x1 = Math.max(...members.map((m) => m.box.x + m.box.w)) * W;
    const y1 = Math.max(...members.map((m) => m.box.y + m.box.h)) * H;
    const pad = Math.max(x1 - x0, y1 - y0) * 0.08 + 4;
    return [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2];
  }, [view, members, W, H]);
  const selIncluded = sel.filter(included);
  const toDesign = (e: { clientX: number; clientY: number }): [number, number] => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };
  /** Pieces mostly inside the box: half or more of their own area, so big backdrops aren't caught by every drag. */
  const inArea = (b: { x0: number; y0: number; x1: number; y1: number }) => {
    const [ax0, ax1] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)];
    const [ay0, ay1] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)];
    return members
      .filter((m) => {
        const x0 = m.box.x * W;
        const y0 = m.box.y * H;
        const x1 = x0 + m.box.w * W;
        const y1 = y0 + m.box.h * H;
        const iw = Math.max(0, Math.min(x1, ax1) - Math.max(x0, ax0));
        const ih = Math.max(0, Math.min(y1, ay1) - Math.max(y0, ay0));
        const own = Math.max(1e-9, (x1 - x0) * (y1 - y0));
        return (iw * ih) / own >= 0.5 || (iw > 0 && ih > 0 && x1 - x0 < 1e-6) || (iw > 0 && ih > 0 && y1 - y0 < 1e-6);
      })
      .map((m) => m.id);
  };
  const live = area ? inArea(area) : [];
  // What the selection will be when the drag ends (shown while dragging).
  const pending = !area ? sel : area.mode === "add" ? [...new Set([...sel, ...live])] : area.mode === "remove" ? sel.filter((id) => !live.includes(id)) : live;
  const n = sel.length;
  const allOn = ids.filter(included).length;

  return (
    <Dialog
      title={title}
      onClose={onClose}
      size="wide"
      footer={
        <>
          {onSeparate ? (
            <button type="button" className="btn ghost" onClick={onSeparate}>
              {separateLabel === "Unmerge" ? <Split aria-hidden="true" /> : <Unlink aria-hidden="true" />} {separateLabel}
            </button>
          ) : null}
          <button type="button" className="btn primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="imp-canvas">
        <div className="imp-canvas-main">
          <div className="imp-canvas-bar">
            <div className="imp-filter" role="group" aria-label="View">
              <button type="button" aria-pressed={view === "pieces"} className={view === "pieces" ? "on" : ""} onClick={() => setView("pieces")}>
                <Frame aria-hidden="true" /> Fit pieces
              </button>
              <button type="button" aria-pressed={view === "design"} className={view === "design" ? "on" : ""} onClick={() => setView("design")}>
                <Maximize2 aria-hidden="true" /> Whole design
              </button>
            </div>
            <p className="imp-canvas-hint">
              <MousePointerClick aria-hidden="true" /> Click a piece, Shift-click to add more, or drag a box over several.
            </p>
          </div>
          <svg
            ref={svgRef}
            className={`imp-canvas-svg ${stage}${area ? " dragging" : ""}`}
            viewBox={vb.join(" ")}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={`${members.length} pieces on the design; ${n} selected`}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              const add = e.shiftKey || e.metaKey || e.ctrlKey;
              const mode = e.altKey ? "remove" : add ? "add" : "set";
              const hit = (e.target as Element).closest?.("[data-piece]")?.getAttribute("data-piece") ?? null;
              const [x0, y0] = toDesign(e);
              const sx = e.clientX;
              const sy = e.clientY;
              let box = { x0, y0, x1: x0, y1: y0, mode } as const as { x0: number; y0: number; x1: number; y1: number; mode: "set" | "add" | "remove" };
              dragged.current = false;
              // Followed on the whole window, so letting go outside the canvas still ends the drag.
              const move = (ev: PointerEvent) => {
                if (!dragged.current && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
                dragged.current = true;
                const [x1, y1] = toDesign(ev);
                box = { ...box, x1, y1 };
                setArea(box);
              };
              const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
                window.removeEventListener("pointercancel", up);
                if (dragged.current) {
                  const got = inArea(box);
                  setSelected((cur) => {
                    const here = cur.filter((id) => ids.includes(id));
                    return box.mode === "add" ? [...new Set([...here, ...got])] : box.mode === "remove" ? here.filter((id) => !got.includes(id)) : got;
                  });
                } else if (hit) pick(hit, add || e.altKey);
                else if (!add) setSelected([]);
                dragged.current = false;
                setArea(null);
              };
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", up);
              window.addEventListener("pointercancel", up);
            }}
          >
            {designUrl ? <image href={designUrl} x={0} y={0} width={W} height={H} opacity={0.14} preserveAspectRatio="none" pointerEvents="none" /> : null}
            {drawn.map(({ m, groups }) => {
              const on = included(m.id);
              const isSel = pending.includes(m.id);
              const lit = isSel || (!area && hover === m.id);
              const bx = m.box.x * W;
              const by = m.box.y * H;
              return (
                <g
                  key={m.id}
                  className="imp-canvas-piece"
                  data-piece={m.id}
                  opacity={on ? 1 : 0.25}
                  onMouseEnter={() => setHover(m.id)}
                  onMouseLeave={() => setHover((h) => (h === m.id ? null : h))}
                >
                  {groups.map((g, i) =>
                    g.stroke ? (
                      <path key={i} d={g.d} fill="none" stroke={g.color} strokeWidth={g.stroke} opacity={g.opacity} />
                    ) : (
                      <path key={i} d={g.d} fill={g.color} fillRule={g.evenOdd ? "evenodd" : undefined} opacity={g.opacity} />
                    ),
                  )}
                  {/* A wide invisible edge so thin lines are easy to hit. */}
                  {groups.map((g, i) => (
                    <path key={`hit${i}`} d={g.d} fill="transparent" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" pointerEvents="all" />
                  ))}
                  {lit ? (
                    <rect
                      x={bx}
                      y={by}
                      width={m.box.w * W}
                      height={m.box.h * H}
                      className={isSel ? "imp-canvas-sel" : "imp-canvas-hover"}
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                  ) : null}
                </g>
              );
            })}
            {area ? (
              <rect
                className={`imp-canvas-marquee ${area.mode}`}
                x={Math.min(area.x0, area.x1)}
                y={Math.min(area.y0, area.y1)}
                width={Math.abs(area.x1 - area.x0)}
                height={Math.abs(area.y1 - area.y0)}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ) : null}
          </svg>
        </div>

        <div className="imp-canvas-side">
          <div className="imp-canvas-actions" aria-live="polite">
            <p>
              <strong>{n ? `${n} selected` : "Nothing selected"}</strong>
              <span>
                {allOn} of {members.length} will be saved
              </span>
            </p>
            <div className="imp-canvas-btns">
              <button type="button" className="btn sm primary" disabled={n < 2} onClick={() => (onMerge(sel), setSelected([]))} title="Join the selected pieces into one new element">
                <Combine aria-hidden="true" /> Merge into one
              </button>
              {selIncluded.length ? (
                <button type="button" className="btn sm ghost" onClick={() => onInclude(sel, false)}>
                  <EyeOff aria-hidden="true" /> Leave out
                </button>
              ) : (
                <button type="button" className="btn sm ghost" disabled={!n} onClick={() => onInclude(sel, true)}>
                  <CheckCheck aria-hidden="true" /> Include
                </button>
              )}
              {onTakeOut ? (
                <button type="button" className="btn sm ghost" disabled={!n} onClick={() => (onTakeOut(sel), setSelected([]))} title="Each selected piece becomes its own card">
                  <Unlink aria-hidden="true" /> Take out
                </button>
              ) : null}
              <button type="button" className="btn sm ghost" disabled={!n} onClick={() => (onMark(sel), setSelected([]))} title="A logo or text: left out of the library and the template">
                <Type aria-hidden="true" /> Logo or text
              </button>
            </div>
            <div className="imp-canvas-select">
              <button type="button" className="imp-link" onClick={() => setSelected(ids)}>
                Select all
              </button>
              <button type="button" className="imp-link" disabled={!n} onClick={() => setSelected([])}>
                Clear
              </button>
            </div>
          </div>
          <ul className="imp-layers" aria-label="Layers">
            {members.map((m) => {
              const on = included(m.id);
              const isSel = sel.includes(m.id);
              return (
                <li
                  key={m.id}
                  className={[isSel ? "sel" : "", hover === m.id ? "hover" : "", on ? "" : "off"].filter(Boolean).join(" ")}
                  onMouseEnter={() => setHover(m.id)}
                  onMouseLeave={() => setHover((h) => (h === m.id ? null : h))}
                >
                  <input type="checkbox" checked={on} onChange={(e) => onInclude([m.id], e.target.checked)} aria-label={`Save ${names[m.id]}`} title={on ? "Will be saved" : "Left out"} />
                  <button type="button" className="imp-layer-pick" aria-pressed={isSel} onClick={(e) => pick(m.id, e.shiftKey || e.metaKey || e.ctrlKey)}>
                    <Thumb svg={() => elementSvg(m)} stage={stageFor(m.colors)} label="" />
                    <span title={names[m.id]}>{names[m.id]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------------- what is already imported ---------------- */

function Library() {
  const { confirm, toast } = useFeedback();
  const lib = importedLibrary();
  const [busy, setBusy] = useState(false);
  const total = lib.shapes.length + lib.patterns.length + lib.templates.length + lib.backgrounds.length;
  if (!total) return null;

  async function remove(kind: "shapes" | "patterns" | "templates" | "backgrounds", id: string, name: string, what: string) {
    const ok = await confirm({
      title: `Delete “${name}”?`,
      body: <>The {what} is removed from this computer's library. Projects that already use it keep their copy.</>,
      confirmLabel: `Delete ${what}`,
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await importActions.remove({ [kind]: [id] });
      toast(`Deleted “${name}”.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="imp-library" aria-labelledby="imp-lib-title">
      <h2 id="imp-lib-title">Already imported</h2>
      <p className="hint">Everything here is in the Studio library on this computer. Deleting it doesn't change designs that already use it.</p>
      {lib.templates.length ? <LibraryRow icon={LayoutTemplate} title="Templates" items={lib.templates.map((t) => ({ id: t.id, name: t.name, group: t.group, svg: () => templateSvg(t), stage: "light" as const }))} onDelete={(id, name) => remove("templates", id, name, "template")} busy={busy} /> : null}
      {lib.shapes.length ? <LibraryRow icon={Shapes} title="Elements" items={lib.shapes.map((s) => ({ id: s.id, name: s.label, group: s.group, svg: () => shapeSvg(s), stage: stageFor(s.art ? s.art.groups.map((g) => g.color) : [s.color ?? "#57534e"]) }))} onDelete={(id, name) => remove("shapes", id, name, "element")} busy={busy} /> : null}
      {lib.backgrounds.length ? <LibraryRow icon={ImageIcon} title="Backgrounds" items={lib.backgrounds.map((b) => ({ id: b.id, name: b.label, group: b.group, svg: () => backgroundSvg(b), stage: stageFor(b.art.groups.map((g) => g.color)) }))} onDelete={(id, name) => remove("backgrounds", id, name, "background")} busy={busy} /> : null}
      {lib.patterns.length ? <LibraryRow icon={Shapes} title="Patterns" items={lib.patterns.map((p) => ({ id: p.id, name: p.label, group: p.category, svg: () => libraryPatternSvg(p), stage: "light" as const }))} onDelete={(id, name) => remove("patterns", id, name, "pattern")} busy={busy} /> : null}
    </section>
  );
}

function templateSvg(t: DesignTemplate): string {
  return templateFrontSvg(t.snapshot?.front, t.colors[0]);
}

const backgroundSvg = (b: BackgroundDef): string => artToSvg(b.art);

function libraryPatternSvg(p: PatternDef): string {
  return p.tile ? tileToSvg(p.tile, "#57534e", 240, 240, "#f3f2ef", p.angle) : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>`;
}

function LibraryRow({
  icon: Icon,
  title,
  items,
  onDelete,
  busy,
}: {
  icon: typeof Shapes;
  title: string;
  items: { id: string; name: string; group: string; svg: () => string; stage: "light" | "dark" }[];
  onDelete: (id: string, name: string) => void;
  busy: boolean;
}) {
  // A library row can hold hundreds of items: draw them a page at a time, building each preview only when shown.
  const paged = usePagedList(items, 30, []);
  return (
    <div className="imp-lib-row">
      <h3>
        <Icon aria-hidden="true" /> {title} <span className="imp-count">{items.length}</span>
      </h3>
      <ul className="imp-lib-list">
        {paged.visible.map((it) => (
          <li key={it.id}>
            <Thumb svg={it.svg} stage={it.stage} />
            <span className="imp-lib-text">
              <strong>{it.name}</strong>
              <small>{it.group}</small>
            </span>
            <button type="button" className="btn icon-btn sm ghost" aria-label={`Delete ${it.name}`} title="Delete" onClick={() => onDelete(it.id, it.name)} disabled={busy}>
              <Trash2 aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {paged.more}
    </div>
  );
}

/* ---------------- batch import: many files, everything they hold sent to Review ---------------- */

type BatchStatus = "waiting" | "reading" | "sent" | "empty" | "failed";
interface BatchFile {
  key: string;
  file: File;
  status: BatchStatus;
  /** Sent: how many of each kind went to Review. */
  counts?: Record<ReviewKind, number>;
  /** Sent: what happened to them (waiting in Review, approved there, or already in the library). */
  outcome?: AfterImport;
  error?: string;
}

/** What a batch import does with what it pulls out. */
type AfterImport = "review" | "approve" | "library";
const AFTER_OPTIONS: { id: AfterImport; label: string; hint: string }[] = [
  { id: "review", label: "Wait for my approval", hint: "Each asset waits in Review until you approve it." },
  { id: "approve", label: "Approve automatically", hint: "Approved in Review; add them to the library with one click, after a look." },
  { id: "library", label: "Approve and add to the library", hint: "Straight into the library. Review keeps a record of each file." },
];
const AFTER_KEY = "shuzee-batch-import-after";
const savedAfter = (): AfterImport => {
  try {
    const v = localStorage.getItem(AFTER_KEY);
    return v === "approve" || v === "library" ? v : "review";
  } catch {
    return "review";
  }
};

const KIND_OPTIONS: { kind: ReviewKind; label: string; hint: string; Icon: typeof Shapes }[] = [
  { kind: "template", label: "Design template", hint: "The whole design, layered, with team name and number", Icon: LayoutTemplate },
  { kind: "element", label: "Elements", hint: "Shapes, swooshes and accents", Icon: Shapes },
  { kind: "background", label: "Backgrounds", hint: "Big textures across the panel", Icon: Wallpaper },
  { kind: "pattern", label: "Patterns", hint: "Swatches and repeated motifs", Icon: Grid3x3 },
];

/** What is already known (library, imports, and items waiting in Review), so a run never sends the same thing twice. */
interface Known {
  shapes: ShapeDef[];
  backgrounds: BackgroundDef[];
  patterns: PatternDef[];
  /** Fingerprints of templates' artwork (see `templatePrint`). */
  templates: Set<string>;
}

/** A template's artwork as a short fingerprint: the same design imported twice gives the same one. */
function templatePrint(t: DesignTemplate): string {
  const text = JSON.stringify(t.snapshot?.front.layers.map((l) => (l.kind === "vector" ? l.groups.map((g) => g.d + g.color) : l.kind)) ?? t.layers);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${text.length}:${(h >>> 0).toString(36)}`;
}

const KIND_WORDS: Record<ReviewKind, string> = { template: "template", element: "element", background: "background", pattern: "pattern" };
const countKinds = (items: readonly ReviewItem[]): Record<ReviewKind, number> => {
  const c = { template: 0, element: 0, background: 0, pattern: 0 };
  for (const it of items) c[it.kind]++;
  return c;
};
const kindsText = (c: Partial<Record<ReviewKind, number>>, sep: string) =>
  (Object.keys(KIND_WORDS) as ReviewKind[]).filter((k) => c[k]).map((k) => plural(c[k]!, KIND_WORDS[k])).join(sep);

function knownAssets(batches: ReviewBatchState[]): Known {
  const lib = importedLibrary();
  const known: Known = { shapes: [...SHAPES, ...lib.shapes], backgrounds: [...BACKGROUNDS, ...lib.backgrounds], patterns: [...PATTERNS, ...lib.patterns], templates: new Set(lib.templates.map(templatePrint)) };
  for (const { batch, decisions } of batches)
    for (const it of batch.items) {
      const d = decisions[it.id];
      if (d?.status === "rejected" || d?.added) continue;
      const id = `${batch.id}:${it.id}`;
      if (it.kind === "template" && it.template) known.templates.add(templatePrint(it.template));
      else if (it.kind === "pattern" && it.tile) known.patterns.push({ id, label: it.label, category: it.group, kind: "tile", tile: it.tile, tags: "", scale: 1, angle: 0 });
      else if (it.kind === "background" && it.art) known.backgrounds.push({ id, label: it.label, group: it.group, art: it.art });
      else if (it.art) known.shapes.push({ id, label: it.label, group: it.group, path: "", square: true, art: it.art });
    }
  return known;
}

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

/**
 * One file's assets as a Review batch: the same cards and defaults a single import starts with (logos, lettering
 * and hidden pieces left out), only the kinds asked for, and nothing already known when `skipKnown`.
 */
function batchFromDesign(file: string, ex: Extraction, opts: { kinds: ReadonlySet<ReviewKind>; skipKnown: boolean; known: Known; id: string; taken: string[] }): ReviewBatch | null {
  const review = startReview(file, 0, ex, opts.taken);
  const items: ReviewItem[] = [];
  const n = { template: 0, element: 0, background: 0, pattern: 0 };
  const add = (kind: ReviewKind, it: Omit<ReviewItem, "id" | "kind">) => items.push({ id: `${kind[0]}${++n[kind]}`, kind, ...it, label: clip(it.label, 80), group: clip(it.group, 60), source: clip(file, 200) });
  const { known } = opts;
  if (opts.kinds.has("template")) {
    // The whole design, as a single import makes it with its defaults: one layer per piece, lettering added.
    const t = review.template;
    const template = designToTemplate(templateDesign(review), { id: "pending", name: t.name, group: t.group || IMPORTED_TEMPLATE_GROUP, lettering: t.lettering, ...(t.layered ? { layers: templateLayers(review) } : {}) });
    const print = templatePrint(template);
    if (!(opts.skipKnown && known.templates.has(print))) {
      known.templates.add(print);
      add("template", { label: t.name, group: template.group, template, note: `The whole design of “${file}”, ${review.template.layered ? "one layer per piece" : "as one layer"}, with its own team name, player name and number.` });
    }
  }
  for (const card of cardsOf(review)) {
    const name = cardName(review, card);
    const el = cardElement(card, ex, name, review.left);
    if (el.hidden) continue;
    const pick = cardPick(review, card);
    if (!opts.kinds.has(pick.as)) continue;
    if (opts.skipKnown && findElementInLibrary(el, known.shapes, known.backgrounds)) continue;
    const label = pick.name.trim() || el.name || "Imported piece";
    if (pick.as === "background") {
      const bg = elementToBackground(el, { id: "pending", label, group: pick.group || IMPORTED_BACKGROUND_GROUP }, ex);
      known.backgrounds.push(bg);
      add("background", { label, group: bg.group, art: bg.art, note: `From “${file}”${el.source ? `, ${el.source}` : ""}.` });
    } else {
      const art = artOf(el);
      known.shapes.push(elementToShape(el, { id: "pending", label, group: pick.group || IMPORTED_SHAPE_GROUP }));
      add("element", { label, group: pick.group || IMPORTED_SHAPE_GROUP, art: { vw: art.vw, vh: art.vh, groups: art.groups.map((g) => ({ ...g, original: g.color, share: 0 })) }, note: `From “${file}”${el.source ? `, ${el.source}` : ""}.` });
    }
  }
  if (opts.kinds.has("pattern"))
    for (const p of ex.patterns) {
      if (opts.skipKnown && findPatternInLibrary(p, known.patterns)) continue;
      const pick = review.patterns[p.id];
      const def = patternToDef(p, { id: "pending", label: pick.name.trim() || p.name, category: pick.group || patternFamily(p) || IMPORTED_PATTERN_GROUP }, ex);
      known.patterns.push(def);
      add("pattern", { label: def.label, group: def.category, tile: def.tile, scale: def.scale, angle: def.angle, note: p.source === "swatch" ? `A swatch saved in “${file}”.` : `Repeats ${p.repeats.toLocaleString()} times in “${file}”.` });
    }
  if (!items.length) return null;
  opts.taken.push(review.template.name);
  const said = kindsText(n, ", ");
  return {
    id: opts.id,
    title: clip(review.template.name, 120),
    createdAt: new Date().toISOString(),
    summary: `Batch import of “${file}” (${formatLabel(ex)}): ${said}.`,
    items,
  };
}

function BatchImport({ initial, onClose }: { initial: File[]; onClose: () => void }) {
  const navigate = useNavigate();
  const picker = useRef<HTMLInputElement>(null);
  const stop = useRef(false);
  const [files, setFiles] = useState<BatchFile[]>(() => toBatchFiles(initial));
  const [kinds, setKinds] = useState<Set<ReviewKind>>(() => new Set<ReviewKind>(["template", "element", "background", "pattern"]));
  const [skipKnown, setSkipKnown] = useState(true);
  const [after, setAfterState] = useState<AfterImport>(savedAfter);
  const setAfter = (v: AfterImport) => {
    setAfterState(v);
    try {
      localStorage.setItem(AFTER_KEY, v);
    } catch {
      /* not remembered: fine */
    }
  };
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState(false);
  const [notice, setNotice] = useState("");

  function toBatchFiles(list: File[]): BatchFile[] {
    return list.filter((f) => /\.(eps|ai|svg)$/i.test(f.name)).map((file) => ({ key: `${file.name}|${file.size}|${file.lastModified}`, file, status: "waiting" as const }));
  }
  function addFiles(list: File[]) {
    const fresh = toBatchFiles(list);
    const skipped = list.length - fresh.length;
    setNotice(skipped ? `${plural(skipped, "file")} skipped: only EPS and SVG files can be imported.` : "");
    setFiles((old) => [...old, ...fresh.filter((f) => !old.some((o) => o.key === f.key))]);
  }
  const patch = (key: string, p: Partial<BatchFile>) => setFiles((old) => old.map((f) => (f.key === key ? { ...f, ...p } : f)));

  async function run() {
    stop.current = false;
    setRunning(true);
    setNotice("");
    try {
      const known = knownAssets(await api().review.listFull().catch(() => []));
      const taken = importedLibrary().templates.map((t) => t.name);
      const at = new Date();
      const todo = files.filter((f) => f.status === "waiting" || f.status === "failed");
      let addedAny = false;
      for (const [i, f] of todo.entries()) {
        if (stop.current) break;
        patch(f.key, { status: "reading", error: undefined });
        try {
          const ex = await readDesignInBackground(f.file);
          const batch = batchFromDesign(f.file.name, ex, { kinds, skipKnown, known, taken, id: importBatchId(at, i + 1) });
          if (!batch) {
            patch(f.key, { status: "empty" });
            continue;
          }
          let state = await api().review.create(batch);
          if (after !== "review") {
            // Auto-approve: the same verdict the admin would give in Review, so the record there is complete.
            state = await api().review.decide(batch.id, batch.items.map((it) => ({ itemId: it.id, status: "approved" as const })));
            if (after === "library") {
              // Review answers without artwork; the artwork is the batch made here.
              const { additions, ids } = toAdditions({ batch, decisions: state.decisions });
              await api().imports.add(additions);
              await api().review.markAdded(batch.id, ids);
              addedAny = true;
            }
          }
          patch(f.key, { status: "sent", counts: countKinds(batch.items), outcome: after });
        } catch (e) {
          patch(f.key, { status: "failed", error: (e as Error).message });
        }
      }
      if (addedAny) await loadImportedLibrary(true);
    } finally {
      setRunning(false);
    }
  }

  const waiting = files.filter((f) => f.status === "waiting" || f.status === "failed").length;
  const sent = files.filter((f) => f.status === "sent");
  const sentItems = sent.reduce((n, f) => n + (f.counts ? f.counts.template + f.counts.element + f.counts.background + f.counts.pattern : 0), 0);
  const templatesIn = sent.some((f) => f.outcome === "library" && f.counts?.template);
  const current = files.findIndex((f) => f.status === "reading");

  return (
    <section className="imp-batch" aria-labelledby="imp-batch-title">
      <header className="imp-batch-head">
        <div>
          <h2 id="imp-batch-title">Batch import</h2>
          <p className="hint">
            Each file is read in turn, and what you choose below is pulled out of every file.{" "}
            {after === "review" ? "It waits in Review, one batch per file, until you approve it." : after === "approve" ? "It is approved for you in Review, one batch per file, ready to add to the library." : "It goes straight into the library; Review keeps a record, one batch per file."}
          </p>
        </div>
        <button type="button" className="btn ghost" onClick={onClose} disabled={running}>
          <X aria-hidden="true" /> Close
        </button>
      </header>

      <div className="imp-batch-body">
        <div className="imp-batch-files">
          <div
            className={over ? "imp-batch-drop over" : "imp-batch-drop"}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              if (!running) addFiles([...e.dataTransfer.files]);
            }}
          >
            <FileUp aria-hidden="true" strokeWidth={1.5} />
            <span>
              <strong>Drop EPS or SVG files</strong> or{" "}
              <button type="button" className="link-btn" onClick={() => picker.current?.click()} disabled={running}>
                choose files
              </button>
            </span>
            <input
              ref={picker}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              onChange={(e) => {
                const list = [...(e.target.files ?? [])];
                e.target.value = "";
                addFiles(list);
              }}
            />
          </div>
          {notice ? <p className="imp-batch-notice" role="status">{notice}</p> : null}
          {files.length ? (
            <ol className="imp-batch-list" aria-label="Files">
              {files.map((f) => (
                <li key={f.key} className={`is-${f.status}`}>
                  <span className="imp-batch-dot" aria-hidden="true" />
                  <span className="imp-batch-name" title={f.file.name}>
                    {f.file.name}
                    <small>{f.file.size < 1024 * 1024 ? `${Math.max(1, Math.round(f.file.size / 1024))} KB` : `${(f.file.size / 1024 / 1024).toFixed(f.file.size > 10 * 1024 * 1024 ? 0 : 1)} MB`}</small>
                  </span>
                  <span className="imp-batch-status">
                    {f.status === "waiting"
                      ? "Waiting"
                      : f.status === "reading"
                        ? "Reading…"
                        : f.status === "empty"
                          ? "Nothing new"
                          : f.status === "failed"
                            ? <span title={f.error}>Could not be read</span>
                            : `${kindsText(f.counts ?? {}, " · ")}${f.outcome === "library" ? " added" : f.outcome === "approve" ? " approved" : ""}`}
                  </span>
                  {f.status === "waiting" || f.status === "failed" ? (
                    <button type="button" className="btn icon-btn sm ghost" aria-label={`Remove ${f.file.name}`} title="Remove" onClick={() => setFiles((old) => old.filter((o) => o.key !== f.key))} disabled={running}>
                      <X aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="imp-batch-gap" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ol>
          ) : null}
        </div>

        <aside className="imp-batch-options">
          <fieldset>
            <legend>Pull out of every file</legend>
            {KIND_OPTIONS.map(({ kind, label, hint, Icon }) => (
              <label key={kind} className={kinds.has(kind) ? "imp-kind on" : "imp-kind"}>
                <input
                  type="checkbox"
                  checked={kinds.has(kind)}
                  disabled={running || (kinds.size === 1 && kinds.has(kind))}
                  onChange={(e) =>
                    setKinds((old) => {
                      const next = new Set(old);
                      if (e.target.checked) next.add(kind);
                      else next.delete(kind);
                      return next;
                    })
                  }
                />
                <Icon aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="imp-batch-skip">
            <input type="checkbox" checked={skipKnown} onChange={(e) => setSkipKnown(e.target.checked)} disabled={running} />
            <span>
              Skip what's already in the library or waiting in Review
              <small>Repeats between the files in this batch are skipped too.</small>
            </span>
          </label>
          <fieldset className="imp-after">
            <legend>After import</legend>
            {AFTER_OPTIONS.map((o) => (
              <label key={o.id} className={after === o.id ? "imp-after-opt on" : "imp-after-opt"}>
                <input type="radio" name="imp-after" value={o.id} checked={after === o.id} onChange={() => setAfter(o.id)} disabled={running} />
                <span>
                  <strong>{o.label}</strong>
                  <small>{o.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="hint">Logos, lettering and hidden pieces are always left out.</p>
        </aside>
      </div>

      <footer className="imp-batch-bar">
        <p aria-live="polite">
          {running ? (
            <>
              <span className="imp-spinner sm" aria-hidden="true" /> Reading file {Math.max(1, current + 1)} of {files.length}
            </>
          ) : sent.length ? (
            <>
              <strong>{plural(sentItems, "asset")}</strong> from {plural(sent.length, "file")}{" "}
              {sent.every((f) => f.outcome === "library")
                ? `${sentItems === 1 ? "is" : "are"} in the library.`
                : sent.every((f) => f.outcome === "approve")
                  ? `${sentItems === 1 ? "is" : "are"} approved and ready to add in Review.`
                  : sent.every((f) => f.outcome === "review")
                    ? `${sentItems === 1 ? "is" : "are"} waiting in Review.`
                    : "imported. Open Review to see where each one is."}
            </>
          ) : files.length ? (
            `${plural(files.length, "file")} ready.`
          ) : (
            "Add the files to import."
          )}
        </p>
        <div className="btn-row">
          {running ? (
            <button type="button" className="btn ghost" onClick={() => (stop.current = true)}>
              Stop after this file
            </button>
          ) : sent.length ? (
            sent.every((f) => f.outcome === "library") ? (
              <>
                {templatesIn ? (
                  <button type="button" className="btn" onClick={() => navigate("/designs")}>
                    Open Projects
                  </button>
                ) : null}
                <button type="button" className="btn" onClick={() => navigate("/assets")}>
                  Open Assets
                </button>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => navigate("/review")}>
                Open Review
              </button>
            )
          ) : null}
          {!running && !waiting && sent.length ? null : (
          <button type="button" className="btn primary" onClick={() => void run()} disabled={running || !waiting}>
            {running ? "Importing…" : !waiting ? "Add files to import" : after === "review" ? `Send ${plural(waiting, "file")} to Review` : after === "approve" ? `Import and approve ${plural(waiting, "file")}` : `Import ${plural(waiting, "file")} to the library`}
          </button>
          )}
        </div>
      </footer>
    </section>
  );
}
