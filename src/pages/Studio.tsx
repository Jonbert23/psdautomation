import { tightenDesign, tightenLayer } from "@shared/vectorImport/tighten";
import { shapeAsVector, vectorCropPatch, vectorCropPicture, vectorCropStart } from "@shared/vectorImport/vectorCrop";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Maximize,
  MousePointer2,
  PanelRightOpen,
  PenTool,
  Signature,
  Spline,
  SplinePointer,
  Minus,
  Plus,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Redo2,
  RotateCw,
  Save,
  Send,
  Trash2,
  Undo2,
  Eraser,
  Rotate3d,
} from "lucide-react";
import { rotationFromPointer, snapBox, snapTargets, type SnapGuide } from "@shared/snap";
import { type Design, type DesignLayer, type EraseStroke, type FieldValues, type PartDesign, type TextLayer, type VectorLayer, fontFamily, fontWeight, imageLayer, layerIsShown, sampleFieldValues, textLayer, validateDesign, vectorLayer } from "@shared/design";
import { applyTemplate, documentColors, mainParts } from "@shared/designTemplates";
import { applyGenerated, applyToParts, generatedLayer, mirroredFor, mirroredParts, paletteOf, type GenTryOn } from "@shared/generator";
import { prepareTemplate, startCloudLibrary } from "../studio/cloudLibrary";
import { templateFromDraft } from "@shared/templateAdmin";
import { templateActions, templateById } from "../studio/templates";
import { backdropIndex, isPartBackground, isPartTexture, libraryPatternFor, PATTERNS } from "@shared/elements";
import { createId } from "@shared/ids";
import { mergeToVector } from "@shared/mergeLayers";
import { clickSelection, groupLayers, groupMembers, isClipped, layerLockedInGroup, layerVisibleInGroup, normalizeGroups, patchGroup, setClip, ungroup } from "@shared/layerOps";
import { documentPlacements, enabledPartsSorted, layoutBounds, layoutPlacements } from "@shared/layout";
import { boxToLayer, garmentDpi, hitLayer, imageEnlargement, imageSource, layerBox, layerFrame, LayerCache, renderArtwork } from "@shared/render";
import { cropFromRect, dragCrop, imagePlacement, isFullCrop, visibleRect, type CropHandle } from "@shared/imageCrop";
import type { Rect } from "@shared/imageMeta";
import type { StudioPanel } from "@shared/studio";
import type { GarmentProfile } from "@shared/types";
import { Banner, PageLoading, useFeedback } from "../components/kit";
import { api } from "../lib/api";
import { loadImage } from "../studio/images";
import { ContextMenu, FirstTips, ShortcutsDialog } from "../studio/editor/Overlays";
import { TemplatePartsDialog } from "../studio/editor/TemplatePartsDialog";
import type { DesignTemplate } from "@shared/designTemplates";
import type { MadeForId } from "@shared/madeFor";
import { Popover } from "../studio/editor/Popover";
import { EraserOverlay, type EraserBrush } from "../studio/editor/EraserOverlay";
import { useHistory } from "../studio/editor/useHistory";
import { Inspector } from "../studio/editor/Inspector";
import { ContextBar } from "../studio/editor/ContextBar";
import { LayersDock } from "../studio/editor/LayersDock";
import { VectorizeDialog } from "../studio/editor/VectorizeDialog";
import { PenOverlay, type PenTool as PenToolKind } from "../studio/editor/PenOverlay";
import { isPathEditable, newPenLayer, pathPatch } from "@shared/penLayer";
import type { PathOp, PenPath } from "@shared/penPath";
import type { ShapeLayer } from "@shared/design";
import { STUDIO_DRAG, takeDragged } from "../studio/editor/dnd";
import type { Arrange, ColorTarget, Editor, PanelTab, Selection, Unit } from "../studio/editor/types";
import "../studio/fonts";
import { meshForPart } from "../studio/mockup3d/models";
// The 3D preview (three.js) loads only when it is first opened.
const Mockup3D = lazy(() => import("../studio/mockup3d/Mockup3D"));

/** Copied layer, shared across designs while the app is open (Ctrl+C / Ctrl+V). */
/** The smallest box holding every pixel that shows (alpha over 2 of 255), or null when nothing does. */
function opaqueBox(ctx: CanvasRenderingContext2D, w: number, h: number): Rect | null {
  const data = ctx.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > 2) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

let studioClipboard: { layer: DesignLayer; partId: string } | null = null;

function designImages(design: Design): string[] {
  const out = new Set<string>();
  for (const part of Object.values(design.parts)) for (const l of part.layers) if (l.kind === "image" && l.src) out.add(l.src);
  return [...out];
}
const toCm = (px: number, dpi: number) => (px / dpi) * 2.54;
/** Screen pixels around a drawn shape that still count as clicking it. */
const HIT_SLACK = 5;
/** Photoshop's path operations, in its order, with the keys held at the first click. */
const PATH_OPS: ["new" | PathOp, string, string][] = [
  ["new", "New layer", ""],
  ["add", "Combine shapes", "Shift"],
  ["subtract", "Subtract front shape", "Alt"],
  ["intersect", "Intersect shape areas", "Shift+Alt"],
  ["exclude", "Exclude overlapping shapes", ""],
];
const PEN_NAMES: Record<PenToolKind, string> = { pen: "Pen", curvature: "Curvature Pen", freeform: "Freeform Pen", direct: "Edit points" };
/** The colour a new Pen path starts in (change it in the bar above the canvas). */
const PEN_INK = "#1c1917";

interface Placed {
  panel: StudioPanel;
  x: number;
  y: number;
}

/** What a traced "From a photo" design is called in its dialog and toast. */
const GEN_DESIGN_NAME = "Generated design";

export function StudioPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { confirm, toast } = useFeedback();
  // The online library: the catalogue as last synced, then what's new (once per app run).
  useEffect(() => {
    void startCloudLibrary();
  }, []);
  const h = useHistory(null);
  /** The design as last written (the Pen tool writes several times between renders). */
  const designRef = useRef<Design | null>(null);
  designRef.current = h.design;
  const design = h.design;
  const [profile, setProfile] = useState<GarmentProfile | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [sizeId, setSizeId] = useState("");
  const [panelsBySize, setPanelsBySize] = useState<Record<string, StudioPanel[]>>({});
  const [sel, setSel] = useState<Selection | null>(null);
  const [unit, setUnit] = useState<Unit>("px");
  const [zoom, setZoom] = useState(1);
  const [values, setValues] = useState<FieldValues>({});
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [imageTick, setImageTick] = useState(0);
  const images = useRef(new Map<string, HTMLImageElement | "loading" | "failed">());
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  /** What the left card shows; it opens on Templates. */
  const [panelTab, setPanelTab] = useState<PanelTab>("design");
  /** Counts property buttons pressed, so pressing the same one again still opens its panel (after it was folded). */
  const [panelPing, setPanelPing] = useState(0);
  /** The Layers panel on the right; stays as the user left it. */
  const [layersOpen, setLayersOpen] = useState(() => localStorage.getItem("studio-layers-open") !== "0");
  const toggleLayers = useCallback(() => {
    setLayersOpen((o) => {
      localStorage.setItem("studio-layers-open", o ? "0" : "1");
      return !o;
    });
  }, []);
  const [colorTarget, setColorTarget] = useState<ColorTarget>("fill");
  const [editingText, setEditingText] = useState(false);
  /**
   * Crop mode on an image layer: `k` is the crop frame and `full` the whole picture, both in the layer box's own
   * pixels as seen (left/top of the box = 0, before the layer's rotation).
   */
  const [cropping, setCropping] = useState<{
    layerId: string;
    partId: string;
    k: Rect;
    full: Rect;
    src: string;
    flipX: boolean;
    flipY: boolean;
    /** A plain shape being cropped: the drawing it becomes when the crop is applied. */
    asVector?: VectorLayer;
  } | null>(null);
  const cropDrag = useRef<{ handle: CropHandle; x: number; y: number; start: Rect } | null>(null);
  const finishCropRef = useRef<() => void>(() => {});
  const [hover, setHover] = useState<Selection | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [dragMode, setDragMode] = useState<"move" | "resize" | "rotate" | null>(null);
  /** The Pen tool or Direct Selection (edit points); null is the normal Select tool. */
  const [penTool, setPenToolRaw] = useState<PenToolKind | null>(null);
  /** The pen in the Pen group last used (P brings it back, Shift+P goes round them, as in Photoshop). */
  const [penKind, setPenKind] = useState<"pen" | "curvature" | "freeform">(() => (localStorage.getItem("studio-pen-kind") as "pen" | "curvature" | "freeform") || "pen");
  const [rubberBand, setRubberBand] = useState(() => localStorage.getItem("studio-pen-rubber") !== "0");
  const [curveFit, setCurveFit] = useState(() => Number(localStorage.getItem("studio-pen-fit")) || 2);
  const [pathOp, setPathOp] = useState<"new" | PathOp>("new");
  const [magnetic, setMagnetic] = useState(false);
  /** The Eraser (E): erases the selected layer, as Photoshop's does. */
  const [erasing, setErasing] = useState(false);
  const [brush, setBrushRaw] = useState<EraserBrush>(() => {
    try {
      const b = JSON.parse(localStorage.getItem("studio-eraser") || "null");
      if (b && b.size > 0) return { size: b.size, hardness: b.hardness ?? 1, opacity: b.opacity ?? 1 };
    } catch {
      /* fall back to the default brush */
    }
    return { size: 40, hardness: 1, opacity: 1 };
  });
  const setBrush = (b: EraserBrush) => {
    setBrushRaw(b);
    localStorage.setItem("studio-eraser", JSON.stringify(b));
  };
  const setPenTool = (t: PenToolKind | null) => {
    setErasing(false);
    if (t && t !== "direct") {
      setPenKind(t);
      localStorage.setItem("studio-pen-kind", t);
    }
    setPenToolRaw(t);
  };
  const [penHint, setPenHint] = useState("");
  const penStart = useRef<Design | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: boolean } | null>(null);
  /** The template waiting for "which parts?", and the parts chosen last time (offered again). */
  const [askTemplate, setAskTemplate] = useState<DesignTemplate | null>(null);
  const lastTemplateParts = useRef<string[]>([]);
  const [madeFor, setMadeFor] = useState<MadeForId | null>(null);
  const [clipboardTick, setClipboardTick] = useState(0);
  const [vectorizing, setVectorizing] = useState<{ src: string; dataUrl: string; replaceId?: string } | null>(null);

  /* ---------- load ---------- */
  useEffect(() => {
    let alive = true;
    (async () => {
      const d = await api().designs.get(id);
      if (!d) throw new Error("This design no longer exists.");
      const p = await api().profiles.get(d.profileId);
      if (!p) throw new Error("This design's garment layout was deleted, so it can't be opened.");
      if (!alive) return;
      h.setInitial(d);
      setProfile(p);
      setSizeId(d.referenceSizeId || p.sizes.find((s) => s.enabled)?.id || "");
      setValues(sampleFieldValues(p));
      const firstPart = Object.keys(d.parts)[0];
      if (firstPart) setSel({ partId: firstPart, layerId: null });
      // Studio always opens on Templates (owner, 2026-12-17), whether the design is empty or not.
      setPanelTab("design");
    })().catch((e: Error) => alive && setLoadError(e.message));
    return () => {
      alive = false;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sizes = useMemo(() => (profile?.sizes ?? []).filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder), [profile]);
  const size = sizes.find((s) => s.id === sizeId);

  useEffect(() => {
    if (!profile || !design || !sizeId || panelsBySize[sizeId]) return;
    let alive = true;
    api()
      .studio.panels(profile, sizeId, design.referenceSizeId)
      .then(async (panels) => {
        await Promise.all(
          panels.map(async (p) => {
            if (!images.current.has(p.imageKey) && p.dataUrl) images.current.set(p.imageKey, await loadImage(p.dataUrl));
          }),
        );
        if (alive) setPanelsBySize((m) => ({ ...m, [sizeId]: panels }));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [profile, design?.referenceSizeId, sizeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const panels = panelsBySize[sizeId];
  const dpi = panels ? garmentDpi(panels) : 72;

  /* ---------- design images ---------- */
  const imageFor = useCallback(
    (src: string): HTMLImageElement | undefined => {
      if (!src) return undefined;
      const hit = images.current.get(src);
      if (hit instanceof HTMLImageElement) return hit;
      if (!hit) {
        images.current.set(src, "loading");
        api()
          .studio.image(src)
          .then(loadImage)
          .then((img) => {
            images.current.set(src, img);
            setImageTick((n) => n + 1);
          })
          .catch(() => {
            images.current.set(src, "failed");
            setImageTick((n) => n + 1);
          });
      }
      return undefined;
    },
    [],
  );

  /* ---------- autosave ---------- */
  const savedJson = useRef("");
  const pending = useRef<Design | null>(null);
  /** Set once a template working copy is saved or dropped, so autosave can't bring it back. */
  const closed = useRef(false);
  const flush = useCallback(async () => {
    const d = pending.current;
    if (!d || closed.current) return;
    pending.current = null;
    setSaveState("saving");
    try {
      await api().designs.save(d);
      savedJson.current = JSON.stringify(d);
      setSaveState(pending.current ? "saving" : "saved");
    } catch (e) {
      setSaveState("error");
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (!design) return;
    const json = JSON.stringify(design);
    if (!savedJson.current) {
      savedJson.current = json;
      return;
    }
    if (json === savedJson.current || closed.current) return;
    pending.current = design;
    setSaveState("saving");
    const t = setTimeout(() => void flush(), 600);
    return () => clearTimeout(t);
  }, [design, flush]);
  useEffect(() => () => void flush(), [flush]);

  /* ---------- geometry ---------- */
  const placed: Placed[] = useMemo(() => {
    if (!profile || !panels) return [];
    const byId = new Map(panels.map((p) => [p.partId, p]));
    return documentPlacements(layoutPlacements(profile.parts, panels.map((p) => ({ partId: p.partId, width: p.width, height: p.height }))))
      .map((pl) => ({ panel: byId.get(pl.partId)!, x: pl.x, y: pl.y }))
      .filter((pl) => pl.panel);
  }, [profile, panels]);
  const docSize = useMemo(() => {
    if (!profile || !panels) return { width: 1, height: 1 };
    return layoutBounds(layoutPlacements(profile.parts, panels.map((p) => ({ partId: p.partId, width: p.width, height: p.height }))));
  }, [profile, panels]);

  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 800, h: 600 });
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [panels === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  const fit = Math.max(0.01, Math.min((stage.w - 150) / docSize.width, (stage.h - 150) / docSize.height));
  const scale = fit * zoom;

  /* ---------- design generator try-on ---------- */
  // A result pointed at (hover) shows over the one kept (pinned); neither changes the design until it is applied.
  const [genHover, setGenHover] = useState<GenTryOn | null>(null);
  const [genPinned, setGenPinned] = useState<GenTryOn | null>(null);
  const genShown = genHover ?? genPinned;
  const genSides = useMemo<{ front?: string; back?: string }>(() => (profile ? mainParts(profile) : {}), [profile]);
  const genPalette = useMemo(() => (design ? paletteOf(documentColors(design)) : []), [design]);
  /** Every part of the garment, in layout order: a traced design is tried on all of them, like a template. */
  const genParts = useMemo(() => (profile ? enabledPartsSorted(profile.parts).map((p) => p.id) : []), [profile]);
  /** The back and the left side get the design mirrored, as templates do. */
  const genMirrored = useMemo(() => (profile ? mirroredParts(profile, genSides.back) : new Set<string>()), [profile, genSides]);
  const genPreview = useMemo(() => {
    if (!genShown || !design) return null;
    if (genShown.everyPart) return applyToParts(design, genParts, genShown.art, GEN_DESIGN_NAME, genMirrored);
    const ids = [genSides.front, genSides.back].filter((x): x is string => !!x);
    return applyGenerated(design, ids, (id) => generatedLayer(genShown.art, `Generated design (${genShown.label})`, genMirrored.has(id)));
  }, [genShown, design, genSides, genParts, genMirrored]);
  /** A traced design waiting for "which parts?" (the template dialog). */
  const [askGen, setAskGen] = useState<GenTryOn | null>(null);
  const genCancel = useCallback(() => {
    setGenHover(null);
    setGenPinned(null);
  }, []);
  useEffect(() => {
    // While "which parts?" is open, Escape closes the dialog and the try-on stays.
    if (!genShown || askGen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      genCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [genShown, genCancel, askGen]);

  /* ---------- drawing ---------- */
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Finished pixels of pattern and vector layers, so dragging one layer doesn't repaint every pattern.
  const layerCache = useRef<LayerCache | null>(null);
  layerCache.current ??= new LayerCache();
  useEffect(() => () => layerCache.current?.clear(), []);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !design || !placed.length) return;
    let frame = requestAnimationFrame(() => {
      const dpr = window.devicePixelRatio || 1;
      const k = scale * dpr;
      canvas.width = Math.max(1, Math.round(docSize.width * k));
      canvas.height = Math.max(1, Math.round(docSize.height * k));
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const { panel, x, y } of placed) {
        const img = images.current.get(panel.imageKey);
        if (!(img instanceof HTMLImageElement)) continue;
        const b = panel.bounds;
        ctx.save();
        ctx.scale(k, k);
        ctx.drawImage(img, x - b.x, y - b.y);
        ctx.restore();
        const part = profile!.parts.find((p) => p.id === panel.partId);
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.ceil(b.w * k));
        off.height = Math.max(1, Math.ceil(b.h * k));
        const octx = off.getContext("2d")!;
        octx.scale(k, k);
        let partArt = (genPreview ?? design).parts[panel.partId];
        // While typing on the canvas the text box shows the words, so leave them out of the drawing.
        // While cropping, the crop frame shows the picture (whole and cropped), so leave the layer out too.
        const hideId = editingText && sel?.layerId && sel.partId === panel.partId ? sel.layerId : cropping?.partId === panel.partId ? cropping.layerId : null;
        if (hideId && partArt) partArt = { ...partArt, layers: partArt.layers.filter((l) => l.id !== hideId) };
        renderArtwork(octx, partArt, { w: b.w, h: b.h }, { w: panel.refBounds.w, h: panel.refBounds.h }, values, imageFor, layerCache.current!);
        if (part?.clippingMask) {
          octx.globalCompositeOperation = "destination-in";
          octx.drawImage(img, -b.x, -b.y);
        }
        ctx.drawImage(off, Math.round(x * k), Math.round(y * k));
      }
    });
    const onFonts = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setImageTick((n) => n + 1));
    };
    document.fonts.addEventListener("loadingdone", onFonts);
    return () => {
      cancelAnimationFrame(frame);
      document.fonts.removeEventListener("loadingdone", onFonts);
    };
  }, [design, genPreview, placed, scale, docSize, values, imageTick, profile, imageFor, editingText, sel, cropping]);

  /** Each panel's width ÷ height, so a template's crest is drawn round on the real panel. */
  const panelAspects = useMemo(() => Object.fromEntries((panels ?? []).map((p) => [p.partId, p.width / p.height])), [panels]);
  /** Each part's reference width ÷ height: the size layer boxes are measured against. */
  const refAspects = useMemo(() => Object.fromEntries(placed.map(({ panel }) => [panel.partId, panel.refBounds.w / panel.refBounds.h])), [placed]);
  /**
   * Imported art comes in as layers that each span the whole part. Once the parts are measured, pull every such box in
   * to what it draws, so its handles and selection sit on the art, not on empty space. Nothing moves on the garment.
   */
  const tightened = useRef("");
  useEffect(() => {
    if (!design || !placed.length || tightened.current === design.id) return;
    tightened.current = design.id;
    const t = tightenDesign(design, refAspects);
    if (t !== design) h.live(t);
  }, [design, placed, refAspects]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The template on every part, for the previews in "which parts?". */
  const templatePreview = useMemo(() => (askTemplate && design && profile ? applyTemplate(design, profile, askTemplate, undefined, panelAspects) : null), [askTemplate, design, profile, panelAspects]);
  /** One part drawn small, the way the canvas draws it: preset shape, artwork, clipped to the shape. */
  /** The traced design on every part, for the previews in its "which parts?". */
  const drawPart = useCallback(
    (canvas: HTMLCanvasElement, partId: string, from: Design | null) => {
      const pl = placed.find((p) => p.panel.partId === partId);
      if (!pl || !design) return;
      const { panel } = pl;
      const b = panel.bounds;
      const img = images.current.get(panel.imageKey);
      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.clientWidth || 120;
      const ch = canvas.clientHeight || 140;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      const k = Math.min(canvas.width / b.w, canvas.height / b.h);
      const ox = (canvas.width - b.w * k) / 2;
      const oy = (canvas.height - b.h * k) / 2;
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (img instanceof HTMLImageElement) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(k, k);
        ctx.drawImage(img, -b.x, -b.y);
        ctx.restore();
      }
      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.ceil(b.w * k));
      off.height = Math.max(1, Math.ceil(b.h * k));
      const o = off.getContext("2d")!;
      o.scale(k, k);
      const art = (from ?? design).parts[partId];
      renderArtwork(o, art, { w: b.w, h: b.h }, { w: panel.refBounds.w, h: panel.refBounds.h }, values, imageFor);
      if (profile?.parts.find((p) => p.id === partId)?.clippingMask && img instanceof HTMLImageElement) {
        o.globalCompositeOperation = "destination-in";
        o.drawImage(img, -b.x, -b.y);
      }
      ctx.drawImage(off, ox, oy);
    },
    [placed, design, values, imageFor, profile],
  );
  const drawPartPreview = useCallback(
    (canvas: HTMLCanvasElement, partId: string, withTemplate: boolean) => drawPart(canvas, partId, withTemplate ? templatePreview : null),
    [drawPart, templatePreview],
  );
  const drawGenPreview = useCallback(
    (canvas: HTMLCanvasElement, partId: string, withDesign: boolean, picked: string[]) =>
      drawPart(canvas, partId, withDesign && askGen && design ? applyToParts(design, [partId], askGen.art, GEN_DESIGN_NAME, mirroredFor(picked, genMirrored, genSides)) : null),
    [drawPart, askGen, design, genMirrored, genSides],
  );

  /* ---------- 3D preview ---------- */
  const [show3d, setShow3d] = useState(() => localStorage.getItem("studio-3d-open") === "1");
  useEffect(() => localStorage.setItem("studio-3d-open", show3d ? "1" : "0"), [show3d]);
  const mockupParts = useMemo(() => (profile ? enabledPartsSorted(profile.parts).filter((p) => meshForPart(p.name)).map((p) => ({ id: p.id, name: p.name })) : []), [profile]);
  const mockupCache = useRef<LayerCache | null>(null);
  mockupCache.current ??= new LayerCache();
  useEffect(() => () => mockupCache.current?.clear(), []);
  /** A part's artwork edge to edge on white fabric, ~1.5k px on its long side: one texture of the 3D shirt. */
  const drawMockupTexture = useCallback(
    (canvas: HTMLCanvasElement, partId: string) => {
      const pl = placed.find((p) => p.panel.partId === partId);
      const from = genPreview ?? design;
      if (!pl || !from) return false;
      const { panel } = pl;
      const b = panel.bounds;
      const k = 1536 / Math.max(b.w, b.h);
      const w = Math.max(1, Math.round(b.w * k));
      const hh = Math.max(1, Math.round(b.h * k));
      if (canvas.width !== w || canvas.height !== hh) {
        canvas.width = w;
        canvas.height = hh;
      }
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, hh);
      ctx.scale(k, k);
      renderArtwork(ctx, from.parts[partId], { w: b.w, h: b.h }, { w: panel.refBounds.w, h: panel.refBounds.h }, values, imageFor, mockupCache.current!);
      return true;
    },
    [placed, design, genPreview, values, imageFor],
  );
  const mockupVersion = useMemo(() => ({}), [design?.parts, genPreview, values, imageTick, placed]); // eslint-disable-line react-hooks/exhaustive-deps
  const mockupFrontColor = (genSides.front && (genPreview ?? design)?.parts[genSides.front]?.background) || "#ffffff";

  const mockupColors = useMemo(() => (design && show3d ? documentColors(design) : []), [design?.parts, show3d]); // eslint-disable-line react-hooks/exhaustive-deps

  // Selecting something else leaves crop mode without changing the picture.
  useEffect(() => {
    if (cropping && (sel?.layerId !== cropping.layerId || sel?.partId !== cropping.partId)) setCropping(null);
  }, [sel, cropping]);
  // While cropping: Enter applies, Escape cancels, and keys that would move or delete the layer do nothing.
  useEffect(() => {
    if (!cropping) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") finishCropRef.current();
      else if (e.key === "Escape") setCropping(null);
      else if (!["Delete", "Backspace", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key) && !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [cropping]);

  /* ---------- editing helpers ---------- */
  const partDesign = (d: Design, partId: string): PartDesign => d.parts[partId] ?? { background: null, layers: [] };
  const withPart = (d: Design, partId: string, fn: (p: PartDesign) => PartDesign): Design => ({ ...d, parts: { ...d.parts, [partId]: fn(partDesign(d, partId)) } });
  /** Locked itself or by its group. */
  const lockedOn = (partId: string, l: DesignLayer) => !!design && layerLockedInGroup(partDesign(design, partId), l);
  const selectedPart = sel && design ? partDesign(design, sel.partId) : null;
  const selectedLayer = sel?.layerId && selectedPart ? selectedPart.layers.find((l) => l.id === sel.layerId) ?? null : null;
  const selectedPlaced = sel ? placed.find((p) => p.panel.partId === sel.partId) : undefined;
  /** Every selected layer on the part, the main one (with handles) first. */
  const selectedIds = sel?.layerId && selectedPart ? [sel.layerId, ...(sel.also ?? []).filter((id) => id !== sel.layerId && selectedPart.layers.some((l) => l.id === id))] : [];
  const multi = selectedIds.length > 1;
  /** Shift/Ctrl-click: add a layer to the selection, or take it out. */
  function toggleInSelection(partId: string, id: string) {
    if (!sel?.layerId || sel.partId !== partId) return setSel({ partId, layerId: id });
    if (selectedIds.includes(id)) {
      const rest = selectedIds.filter((x) => x !== id);
      return setSel({ partId, layerId: rest[0] ?? null, also: rest.slice(1) });
    }
    setSel({ partId, layerId: id, also: selectedIds });
  }
  /** Apply a change to every selected layer that is not locked, as one undo step. */
  function patchSelected(fn: (l: DesignLayer) => Partial<DesignLayer>) {
    if (!design || !sel) return;
    const ids = new Set(selectedIds);
    h.commit(withPart(design, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (ids.has(l.id) && !layerLockedInGroup(p, l) ? ({ ...l, ...fn(l) } as DesignLayer) : l)) })));
  }
  /**
   * Move layers (kept in their own order) just in front of or behind another layer. With `join`, they take the
   * other layer's group (dropping a layer among a group's layers puts it in the group; next to an ungrouped layer
   * takes it out). A whole group moving stays one group.
   */
  function moveLayers(ids: string[], targetId: string, inFront: boolean, join = true) {
    if (!design || !sel || ids.includes(targetId)) return;
    h.commit(
      withPart(design, sel.partId, (p) => {
        const moving = p.layers.filter((l) => ids.includes(l.id));
        const rest = p.layers.filter((l) => !ids.includes(l.id));
        const t = rest.findIndex((l) => l.id === targetId);
        if (t < 0 || !moving.length) return p;
        const target = rest[t];
        const wholeGroup = !!moving[0].groupId && moving.every((l) => l.groupId === moving[0].groupId) && groupMembers(p, moving[0].groupId!).length === moving.length;
        const placed = join && !(wholeGroup && target.groupId !== moving[0].groupId)
          ? moving.map((l) => {
              const next = { ...l } as DesignLayer;
              if (target.groupId) next.groupId = target.groupId;
              else delete next.groupId;
              return next;
            })
          : moving;
        rest.splice(inFront ? t + 1 : t, 0, ...placed);
        return normalizeGroups({ ...p, layers: rest });
      }),
    );
  }

  function updateLayer(patch: Partial<DesignLayer>, mode: "commit" | "live" = "commit") {
    if (!design || !sel?.layerId) return;
    const next = withPart(design, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === sel.layerId ? ({ ...l, ...patch } as DesignLayer) : l)) }));
    if (mode === "live") h.live(next);
    else h.commit(next);
  }
  function addLayer(layer: DesignLayer, partId = sel?.partId) {
    if (!design || !partId) return;
    // Whole-part backgrounds and textures go on top of the ones already at the bottom, still behind names,
    // numbers and logos.
    h.commit(
      withPart(design, partId, (p) => {
        if (!isPartTexture(layer) && !isPartBackground(layer)) return { ...p, layers: [...p.layers, layer] };
        const at = backdropIndex(p.layers);
        return { ...p, layers: [...p.layers.slice(0, at), layer, ...p.layers.slice(at)] };
      }),
    );
    setSel({ partId, layerId: layer.id });
  }
  function removeLayer(layerId: string) {
    removeLayers([layerId]);
  }
  function removeLayers(ids: string[]) {
    if (!design || !sel) return;
    h.commit(withPart(design, sel.partId, (p) => normalizeGroups({ ...p, layers: p.layers.filter((l) => !ids.includes(l.id)) })));
    setSel({ partId: sel.partId, layerId: null });
  }
  function arrangeLayer(layerId: string, dir: Arrange) {
    if (!design || !sel) return;
    const part = partDesign(design, sel.partId);
    const ids = selectedIds.includes(layerId) ? selectedIds : [layerId];
    if (ids.length > 1 || part.layers.find((l) => l.id === layerId)?.groupId) {
      // Move the selection as one block, stepping over a whole neighbouring group at a time.
      const idx = part.layers.map((l, i) => (ids.includes(l.id) ? i : -1)).filter((i) => i >= 0);
      const lo = idx[0];
      const hi = idx[idx.length - 1];
      const others = part.layers.filter((l) => !ids.includes(l.id));
      if (!others.length) return;
      const blockOf = (l: DesignLayer) => (l.groupId && !ids.some((id) => part.layers.find((x) => x.id === id)?.groupId === l.groupId) ? groupMembers(part, l.groupId) : [l.id]);
      if (dir === "front") return moveLayers(ids, others[others.length - 1].id, true, false);
      if (dir === "back") return moveLayers(ids, others[0].id, false, false);
      if (dir === "forward") {
        const above = part.layers.slice(hi + 1).find((l) => !ids.includes(l.id));
        if (!above) return;
        const blk = blockOf(above);
        return moveLayers(ids, blk[blk.length - 1], true, false);
      }
      const below = [...part.layers.slice(0, lo)].reverse().find((l) => !ids.includes(l.id));
      if (!below) return;
      return moveLayers(ids, blockOf(below)[0], false, false);
    }
    h.commit(
      withPart(design, sel.partId, (p) => {
        const i = p.layers.findIndex((l) => l.id === layerId);
        if (i < 0) return p;
        const layers = [...p.layers];
        const [l] = layers.splice(i, 1);
        const j = dir === "front" ? layers.length : dir === "back" ? 0 : Math.max(0, Math.min(layers.length, i + (dir === "forward" ? 1 : -1)));
        layers.splice(j, 0, l);
        return { ...p, layers };
      }),
    );
  }
  function copyLayer(cut = false) {
    if (!selectedLayer || !sel) return;
    studioClipboard = { layer: structuredClone(selectedLayer), partId: sel.partId };
    setClipboardTick((n) => n + 1);
    if (cut) removeLayer(selectedLayer.id);
  }
  function pasteLayer() {
    if (!studioClipboard || !sel) return;
    const copy = { ...structuredClone(studioClipboard.layer), id: createId("lyr") } as DesignLayer;
    delete copy.groupId;
    delete copy.clip;
    if (studioClipboard.partId === sel.partId) {
      copy.x += 0.02;
      copy.y += 0.02;
      addLayer(copy);
      return;
    }
    // Onto another part: a layer's box is stored as a share of its part, so carrying the numbers over would
    // shrink it on a sleeve and grow it on a back. Keep its real size instead, at the same spot relative to the part.
    const from = placed.find((p) => p.panel.partId === studioClipboard!.partId)?.panel;
    const to = placed.find((p) => p.panel.partId === sel.partId)?.panel;
    if (from && to) {
      const src = layerBox(copy, { w: from.bounds.w, h: from.bounds.h }, from.refBounds);
      const tw = { w: to.bounds.w, h: to.bounds.h };
      const cx = ((src.x + src.w / 2) / from.bounds.w) * tw.w;
      const cy = ((src.y + src.h / 2) / from.bounds.h) * tw.h;
      Object.assign(copy, boxToLayer({ x: cx - src.w / 2, y: cy - src.h / 2, w: src.w, h: src.h }, copy.sizing, tw, to.refBounds));
    }
    addLayer(copy);
  }
  function duplicateLayer() {
    if (!selectedLayer || !design || !sel) return;
    if (!multi) {
      const c = { ...structuredClone(selectedLayer), id: createId("lyr"), name: `${selectedLayer.name} copy`, x: selectedLayer.x + 0.02, y: selectedLayer.y + 0.02 } as DesignLayer;
      delete c.groupId;
      delete c.clip;
      addLayer(c);
      return;
    }
    // Copies of every selected layer go on top, in the same order, and become the selection.
    const part = partDesign(design, sel.partId);
    const picked = part.layers.filter((l) => selectedIds.includes(l.id));
    // A group copied whole becomes a new group of its own; layers copied out of a group leave it.
    const newGroup = new Map<string, string>();
    for (const l of picked) if (l.groupId && !newGroup.has(l.groupId) && groupMembers(part, l.groupId).every((id) => selectedIds.includes(id))) newGroup.set(l.groupId, createId("grp"));
    const copies = picked.map((l) => {
      const c = { ...structuredClone(l), id: createId("lyr"), name: `${l.name} copy`, x: l.x + 0.02, y: l.y + 0.02 } as DesignLayer;
      if (l.groupId && newGroup.has(l.groupId)) c.groupId = newGroup.get(l.groupId);
      else delete c.groupId;
      return c;
    });
    // A clipped copy keeps clipping only when the layer it clips to is copied with it.
    copies.forEach((c, i) => {
      if (c.clip && !(i > 0 && isClipped([...picked.slice(0, i + 1)], picked[i].id))) delete c.clip;
    });
    const groups = [...newGroup].map(([from, to]) => ({ ...part.groups!.find((g) => g.id === from)!, id: to, name: `${part.groups!.find((g) => g.id === from)!.name} copy`, collapsed: false }));
    h.commit(withPart(design, sel.partId, (p) => normalizeGroups({ ...p, layers: [...p.layers, ...copies], groups: [...(p.groups ?? []), ...groups] })));
    setSel({ partId: sel.partId, layerId: copies[copies.length - 1].id, also: copies.slice(0, -1).map((c) => c.id) });
  }
  /** Mirror the selected layer inside its own box. */
  function flipLayer(axis: "x" | "y") {
    if (!selectedLayer) return;
    patchSelected((l) => (axis === "x" ? { flipX: !l.flipX } : { flipY: !l.flipY }));
  }
  async function pickImage() {
    const file = await api().dialogs.openFile({ title: "Choose an image", filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }] });
    return file;
  }
  async function addImage() {
    const file = await pickImage();
    if (!file) return;
    addLayer(imageLayer(file, { name: file.split(/[\\/]/).pop() || "Image" }));
  }

  /* ---------- pointer ---------- */
  /** The frame's size while several layers are being scaled (shown in a pill). */
  const [groupSize, setGroupSize] = useState<{ w: number; h: number } | null>(null);
  const drag = useRef<{
    mode: "move" | "resize" | "rotate";
    corner?: string;
    start: { x: number; y: number };
    startDesign: Design;
    layer: DesignLayer;
    box: ReturnType<typeof layerBox>;
    /** When several layers are selected, all of them (except locked ones) move together. */
    group?: { layer: DesignLayer; box: ReturnType<typeof layerBox> }[];
    /** A press inside a selected group: if the pointer doesn't move, select just this layer. */
    drillTo?: string;
  } | null>(null);

  function toDoc(e: { clientX: number; clientY: number }) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }

  function onStageDown(e: RPointerEvent<HTMLDivElement>) {
    if (!design || e.button !== 0) return;
    const pt = toDoc(e);
    const hitPanel = placed.find(({ panel, x, y }) => pt.x >= x && pt.x <= x + panel.bounds.w && pt.y >= y && pt.y <= y + panel.bounds.h);
    if (!hitPanel) {
      if (sel) setSel({ partId: sel.partId, layerId: null });
      setEditingText(false);
      return;
    }
    const { panel } = hitPanel;
    const local = { x: pt.x - hitPanel.x, y: pt.y - hitPanel.y };
    const pw = { w: panel.bounds.w, h: panel.bounds.h };
    // Everything painted under the pointer, top first.
    const hitPart = partDesign(design, panel.partId);
    const hits = [...hitPart.layers].reverse().filter((l) => layerVisibleInGroup(hitPart, l) && hitLayer(l, local, pw, panel.refBounds, HIT_SLACK / scale));
    const current = sel?.partId === panel.partId ? hits.findIndex((l) => selectedIds.includes(l.id)) : -1;
    let layer: DesignLayer | undefined;
    if (e.altKey && hits.length) layer = hits[(current + 1) % hits.length]; // Alt-click: the next layer down
    else if (current >= 0) layer = hits[current]; // keep the selected layer while clicking on it
    else layer = hits[0];
    if (!layer && selectedLayer && sel?.partId === panel.partId && insideSelBox(local, pw, panel)) layer = selectedLayer; // empty spot inside the frame: still the selected layer
    if (!layer && selectedLayer && multi && sel?.partId === panel.partId) {
      // An empty spot inside the frame around several layers: drag them all.
      const gb = selectionBox(pw, panel);
      if (gb && local.x >= gb.x && local.x <= gb.x + gb.w && local.y >= gb.y && local.y <= gb.y + gb.h) layer = selectedLayer;
    }
    if ((e.shiftKey || e.metaKey || e.ctrlKey) && layer) {
      // Shift/Ctrl-click adds to the selection or takes out; nothing moves.
      toggleInSelection(panel.partId, layer.id);
      setMenu(null);
      return;
    }
    if (layer && multi && selectedIds.includes(layer.id)) {
      // Pressing on any layer of a multiple selection drags them all; a click without moving, inside a group,
      // picks just that layer.
      setMenu(null);
      const next = clickSelection(hitPart, layer.id, selectedIds);
      const drillTo = next.length === 1 ? layer.id : undefined;
      if (!lockedOn(panel.partId, layer)) startDrag(e, "move", layer, panel, undefined, selectedIds, drillTo);
      else if (drillTo) setSel({ partId: panel.partId, layerId: drillTo });
      return;
    }
    // A grouped layer selects its whole group (the clicked layer gets the handles).
    const ids = layer ? clickSelection(hitPart, layer.id, sel?.partId === panel.partId ? selectedIds : []) : [];
    setSel({ partId: panel.partId, layerId: ids[0] ?? null, also: ids.slice(1) });
    setMenu(null);
    if (layer && layer.id !== sel?.layerId) setEditingText(false);
    if (layer && !lockedOn(panel.partId, layer)) startDrag(e, "move", layer, panel, undefined, ids.length > 1 ? ids : undefined);
  }

  /** The box around every selected layer, on the part (null with one layer or none). */
  function selectionBox(pw: { w: number; h: number }, panel: StudioPanel): ReturnType<typeof layerBox> | null {
    if (!multi || !selectedPart) return null;
    const boxes = selectedIds.map((id) => selectedPart.layers.find((l) => l.id === id)).filter((l): l is DesignLayer => !!l).map((l) => layerBox(l, pw, panel.refBounds));
    if (!boxes.length) return null;
    const x0 = Math.min(...boxes.map((b) => b.x));
    const y0 = Math.min(...boxes.map((b) => b.y));
    const x1 = Math.max(...boxes.map((b) => b.x + b.w));
    const y1 = Math.max(...boxes.map((b) => b.y + b.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** True when a point lies inside the selected layer's box (its frame on screen). */
  function insideSelBox(local: { x: number; y: number }, pw: { w: number; h: number }, panel: StudioPanel): boolean {
    if (!selectedLayer) return false;
    return hitLayer({ ...selectedLayer, kind: "text" } as DesignLayer, local, pw, panel.refBounds);
  }

  function startDrag(e: RPointerEvent, mode: "move" | "resize" | "rotate", layer: DesignLayer, panel: StudioPanel, corner?: string, moving?: string[], drillTo?: string) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const pw = { w: panel.bounds.w, h: panel.bounds.h };
    const together = moving ?? (multi && selectedIds.includes(layer.id) ? selectedIds : undefined);
    const part = partDesign(design!, panel.partId);
    const group =
      (mode === "move" || mode === "resize") && together && together.length > 1
        ? part.layers.filter((l) => together.includes(l.id) && !layerLockedInGroup(part, l)).map((l) => ({ layer: l, box: layerBox(l, pw, panel.refBounds) }))
        : undefined;
    // Scaling several layers works on the frame around them all.
    const box = mode === "resize" && group?.length ? selectionBox(pw, panel) ?? layerBox(layer, pw, panel.refBounds) : layerBox(layer, pw, panel.refBounds);
    drag.current = { mode, corner, start: toDoc(e), startDesign: design!, layer, box, group, drillTo };
    setDragMode(mode);
    setEditingText(false);
  }

  /** Put a dragged library item where it was dropped (after its download, for an online item). */
  const dropLayer = (layer: DesignLayer | null, hit: ReturnType<typeof hitAt>, pt: { x: number; y: number }) => {
    if (!design) return;
    if (!hit || !layer) {
      if (layer) setNotice({ text: "Drop it on one of the garment's parts." });
      return;
    }
    const { panel } = hit.placed;
    const pw = { w: panel.bounds.w, h: panel.bounds.h };
    const box = layerBox(layer, pw, panel.refBounds);
    box.x = pt.x - hit.placed.x - box.w / 2;
    box.y = pt.y - hit.placed.y - box.h / 2;
    if (isPartBackground(layer)) {
      // A background covers the part it lands on, wherever it was dropped.
      addLayer(layer as DesignLayer, panel.partId);
      return;
    }
    if (isPartTexture(layer)) {
      // A texture fills the part it lands on, in a colour that shows on that part.
      const def = PATTERNS.find((d) => d.id === (layer as { patternId?: string }).patternId);
      const fitted = def ? libraryPatternFor(def, partDesign(design!, panel.partId).background) : null;
      addLayer((fitted ? { ...layer, fill2: fitted.fill2, opacity: fitted.opacity } : layer) as DesignLayer, panel.partId);
      return;
    }
    addLayer({ ...layer, ...boxToLayer(box, layer.sizing, pw, panel.refBounds) } as DesignLayer, panel.partId);
  };

  function hitAt(e: { clientX: number; clientY: number }): (Selection & { placed: Placed; layer: DesignLayer | null }) | null {
    if (!design) return null;
    const pt = toDoc(e);
    const hitPanel = placed.find(({ panel, x, y }) => pt.x >= x && pt.x <= x + panel.bounds.w && pt.y >= y && pt.y <= y + panel.bounds.h);
    if (!hitPanel) return null;
    const { panel } = hitPanel;
    const local = { x: pt.x - hitPanel.x, y: pt.y - hitPanel.y };
    const hp = partDesign(design, panel.partId);
    const layer = [...hp.layers].reverse().find((l) => layerVisibleInGroup(hp, l) && hitLayer(l, local, { w: panel.bounds.w, h: panel.bounds.h }, panel.refBounds, HIT_SLACK / scale)) ?? null;
    return { partId: panel.partId, layerId: layer?.id ?? null, placed: hitPanel, layer };
  }

  function onPointerMove(e: RPointerEvent) {
    if (penTool || erasing) return;
    const d = drag.current;
    if (!d) {
      if (e.buttons === 0 && canvasRef.current) {
        const hit = hitAt(e);
        const next = hit?.layerId ? { partId: hit.partId, layerId: hit.layerId } : null;
        if (next?.layerId !== hover?.layerId) setHover(next);
      }
      return;
    }
    if (!selectedPlaced || !sel) return;
    const pt = toDoc(e);
    let dx = pt.x - d.start.x;
    let dy = pt.y - d.start.y;
    const { panel } = selectedPlaced;
    const pw = { w: panel.bounds.w, h: panel.bounds.h };
    let box = { ...d.box };
    if (d.mode === "rotate") {
      const center = { x: selectedPlaced.x + d.box.x + d.box.w / 2, y: selectedPlaced.y + d.box.y + d.box.h / 2 };
      const rotation = rotationFromPointer(center, pt, e.shiftKey);
      h.live(withPart(d.startDesign, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === d.layer.id ? { ...l, rotation } : l)) })));
      return;
    }
    if (d.mode === "move") {
      box.x += dx;
      box.y += dy;
      if (!e.altKey) {
        // Snap to the panel and the other layers on it (hold Alt to move freely).
        const moving = new Set(d.group ? d.group.map((g) => g.layer.id) : [d.layer.id]);
        const others = partDesign(d.startDesign, sel.partId)
          .layers.filter((l) => !moving.has(l.id) && !l.hidden)
          .map((l) => layerBox(l, pw, panel.refBounds));
        const t = snapTargets(pw, others);
        const snapped = snapBox(box, t.xs, t.ys, 6 / scale);
        box = snapped.box;
        setGuides(snapped.guides);
      }
    } else {
      const c = d.corner!;
      if (e.shiftKey || d.group || d.layer.kind === "image" || d.layer.kind === "vector") {
        // Keep the box's proportions while resizing.
        const ratio = d.box.w / d.box.h;
        const grow = Math.abs(dx) > Math.abs(dy) * ratio ? dx * (c.includes("w") ? -1 : 1) : dy * ratio * (c.includes("n") ? -1 : 1);
        dx = grow * (c.includes("w") ? -1 : 1);
        dy = (grow / ratio) * (c.includes("n") ? -1 : 1);
      }
      if (c.includes("w")) {
        box.x += dx;
        box.w -= dx;
      }
      if (c.includes("e")) box.w += dx;
      if (c.includes("n")) {
        box.y += dy;
        box.h -= dy;
      }
      if (c.includes("s")) box.h += dy;
      const min = 4 / scale;
      if (box.w < min || box.h < min) return;
    }
    box = { x: box.x, y: box.y, w: box.w, h: box.h };
    if (d.mode === "resize" && d.group) {
      // Every selected layer scales with the frame, from the corner opposite the handle.
      const c = d.corner!;
      const k = box.w / d.box.w;
      const ax = c.includes("w") ? d.box.x + d.box.w : d.box.x;
      const ay = c.includes("n") ? d.box.y + d.box.h : d.box.y;
      const scaled = new Map(
        d.group.map((g) => [g.layer.id, boxToLayer({ x: ax + (g.box.x - ax) * k, y: ay + (g.box.y - ay) * k, w: g.box.w * k, h: g.box.h * k }, g.layer.sizing, pw, panel.refBounds)]),
      );
      setGroupSize({ w: box.w, h: box.h });
      h.live(withPart(d.startDesign, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (scaled.has(l.id) ? ({ ...l, ...scaled.get(l.id) } as DesignLayer) : l)) })));
      return;
    }
    if (d.mode === "move" && d.group) {
      const ox = box.x - d.box.x;
      const oy = box.y - d.box.y;
      const moved = new Map(d.group.map((g) => [g.layer.id, boxToLayer({ ...g.box, x: g.box.x + ox, y: g.box.y + oy }, g.layer.sizing, pw, panel.refBounds)]));
      h.live(withPart(d.startDesign, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (moved.has(l.id) ? ({ ...l, ...moved.get(l.id) } as DesignLayer) : l)) })));
      return;
    }
    const fr = boxToLayer(box, d.layer.sizing, pw, panel.refBounds);
    const next = withPart(d.startDesign, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === d.layer.id ? ({ ...l, ...fr } as DesignLayer) : l)) }));
    h.live(next);
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    setGroupSize(null);
    setGuides([]);
    setDragMode(null);
    if (d && design && design !== d.startDesign) h.commit(design, d.startDesign);
    else if (d?.drillTo && sel) setSel({ partId: sel.partId, layerId: d.drillTo });
  }

  /* ---------- groups and clipping masks ---------- */
  /** Group the selected layers (Ctrl+G). */
  function groupSelected() {
    if (!design || !sel || selectedIds.length < 2) return;
    const id = createId("grp");
    const next = withPart(design, sel.partId, (p) => groupLayers(p, selectedIds, id));
    h.commit(next);
    const members = groupMembers(partDesign(next, sel.partId), id).reverse();
    setSel({ partId: sel.partId, layerId: sel.layerId ?? members[0], also: members.filter((m) => m !== sel.layerId) });
    setNotice({ text: `Grouped ${members.length} layers. Click again inside the group to pick one; Ctrl+Shift+G to ungroup.` });
  }
  /** Ungroup every group the selection touches (Ctrl+Shift+G). */
  function ungroupSelected() {
    if (!design || !sel) return;
    const part = partDesign(design, sel.partId);
    const groupIds = [...new Set(part.layers.filter((l) => selectedIds.includes(l.id) && l.groupId).map((l) => l.groupId!))];
    if (!groupIds.length) return;
    h.commit(withPart(design, sel.partId, (p) => groupIds.reduce((acc, g) => ungroup(acc, g), p)));
  }
  /** Clip the selected layers to the layer below them, or release them when they are all clipped (Ctrl+Alt+G). */
  function toggleClipSelected() {
    if (!design || !sel || !selectedIds.length) return;
    const part = partDesign(design, sel.partId);
    const release = selectedIds.every((id) => part.layers.find((l) => l.id === id)?.clip);
    const { part: next, changed } = setClip(part, selectedIds, !release);
    if (!changed) {
      setNotice({ text: "Nothing to clip to: a clipping mask shows a layer only inside the layer right below it, so put the shape to clip to underneath first." });
      return;
    }
    h.commit(withPart(design, sel.partId, () => next));
    if (!release) setNotice({ text: `Clipped ${changed} layer${changed === 1 ? "" : "s"} to the layer below. Ctrl+Alt+G again to release.` });
  }
  /**
   * Merge Layers (Ctrl+E), as in Photoshop: the selected layers become one, where the top one was; with one layer
   * selected it merges down into the layer below. Plain shapes and vector art stay vector (sharp at any size);
   * anything else (text, pictures, patterns, eraser strokes, clipping) is merged into one picture at print size.
   * Hidden layers among them are dropped, as Photoshop does.
   */
  function mergeSelected() {
    if (!design || !sel || !selectedIds.length) return;
    const part = partDesign(design, sel.partId);
    const pl = placed.find((x) => x.panel.partId === sel.partId);
    if (!pl) return;
    let ids = new Set(selectedIds);
    if (ids.size === 1) {
      const i = part.layers.findIndex((l) => l.id === sel.layerId);
      if (i <= 0) {
        setNotice({ text: "Nothing to merge down into: there's no layer below this one. Select several layers to merge them." });
        return;
      }
      ids = new Set([part.layers[i].id, part.layers[i - 1].id]);
    }
    const picked = part.layers.filter((l) => ids.has(l.id));
    if (picked.some((l) => lockedOn(sel.partId, l))) {
      setNotice({ text: "A locked layer can't be merged. Unlock it first." });
      return;
    }
    const top = picked[picked.length - 1];
    const shown = picked.filter((l) => layerVisibleInGroup(part, l) && layerIsShown(l, values));
    const ref = pl.panel.refBounds;
    const groupId = top.groupId;
    // Clipped layers merged without their base stay clipped to it, as one layer.
    const clip = picked.every((l) => isClipped(part.layers, l.id));
    const asVector = shown.length ? mergeToVector(shown, ref.w / ref.h, top.name) : null;
    // The vector's box is cut to its artwork, so its handles sit on what you see.
    let merged: DesignLayer | null = asVector ? tightenLayer(asVector, ref.w / ref.h) : null;
    if (!merged && shown.length) {
      // A picture of just these layers, at the reference size (sharper when the part is small), cut to what shows.
      const k = Math.min(2, 4096 / Math.max(ref.w, ref.h));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(ref.w * k));
      c.height = Math.max(1, Math.round(ref.h * k));
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.scale(k, k);
      renderArtwork(ctx, { background: null, layers: shown.map((l) => ({ ...l, hidden: false })), groups: part.groups }, { w: ref.w, h: ref.h }, { w: ref.w, h: ref.h }, values, imageFor);
      const box = opaqueBox(ctx, c.width, c.height);
      if (box) {
        const cut = document.createElement("canvas");
        cut.width = box.w;
        cut.height = box.h;
        cut.getContext("2d")!.drawImage(c, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
        merged = imageLayer(cut.toDataURL("image/png"), {
          name: top.name,
          x: box.x / c.width,
          y: box.y / c.height,
          w: box.w / c.width,
          h: box.h / c.height,
          fit: "stretch",
          // Lettering and logos keep their proportions on every size; anything stretched keeps stretching.
          sizing: picked.every((l) => l.sizing === "keep") ? "keep" : "stretch",
        });
      }
    }
    if (merged) {
      if (groupId) merged.groupId = groupId;
      if (clip) merged.clip = true;
    }
    const at = part.layers.findIndex((l) => l.id === top.id);
    const layers = part.layers.flatMap((l, i) => (i === at ? (merged ? [merged] : []) : ids.has(l.id) ? [] : [l]));
    h.commit(withPart(design, sel.partId, (p) => normalizeGroups({ ...p, layers })));
    setSel({ partId: sel.partId, layerId: merged?.id ?? null });
    setMenu(null);
    const baked = shown.some((l) => l.visibleWhen || ("colorKey" in l && l.colorKey) || ("srcKey" in l && l.srcKey) || (l.kind === "text" && /\{[^}]+\}/.test(l.text)));
    if (!merged) setNotice({ text: "The merged layers were all hidden, so nothing was left to keep.", undo: true });
    else if (merged.kind === "vector") setNotice({ text: `Merged ${picked.length} layers into “${merged.name}”. It's still vector, so it prints sharp.`, undo: true });
    else
      setNotice({
        text: baked
          ? `Merged ${picked.length} layers into a picture. Names, numbers and order colours in it no longer change per order.`
          : `Merged ${picked.length} layers into one picture.`,
        undo: true,
      });
  }
  /** Select every layer of a group (the topmost gets the handles). */
  function selectGroup(groupId: string) {
    if (!design || !sel) return;
    const members = groupMembers(partDesign(design, sel.partId), groupId).reverse();
    if (members.length) setSel({ partId: sel.partId, layerId: members[0], also: members.slice(1) });
  }
  function patchGroupOnPart(groupId: string, patch: Parameters<typeof patchGroup>[2]) {
    if (!design || !sel) return;
    h.commit(withPart(design, sel.partId, (p) => patchGroup(p, groupId, patch)));
  }

  /* ---------- keyboard ---------- */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (showKeys || menu) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) h.redo();
        else h.undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        h.redo();
        return;
      }
      if (mod && (key === "=" || key === "+")) {
        e.preventDefault();
        setZoom((z) => Math.min(8, z * 1.25));
        return;
      }
      if (mod && key === "-") {
        e.preventDefault();
        setZoom((z) => Math.max(0.5, z / 1.25));
        return;
      }
      if (mod && key === "0") {
        e.preventDefault();
        setZoom(1);
        return;
      }
      if (e.key === "F7") {
        e.preventDefault();
        toggleLayers();
        return;
      }
      if (e.key === "?") {
        setShowKeys(true);
        return;
      }
      if (mod && key === "v") {
        e.preventDefault();
        pasteLayer();
        return;
      }
      // Tools, with Photoshop's letters: V select, P the pen last used (Shift+P the next pen), A edit points.
      if (!mod && !e.altKey && key === "p") {
        e.preventDefault();
        const order = ["pen", "curvature", "freeform"] as const;
        setPenTool(e.shiftKey ? order[(order.indexOf(penKind) + 1) % order.length] : penKind);
        return;
      }
      if (!mod && !e.altKey && !e.shiftKey && key === "e") {
        e.preventDefault();
        startEraser();
        return;
      }
      if (!mod && !e.altKey && !e.shiftKey && (key === "v" || key === "a")) {
        e.preventDefault();
        setPenTool(key === "a" ? "direct" : null);
        return;
      }
      if (mod && key === "a" && sel && design) {
        // Select every visible, unlocked layer on the part.
        e.preventDefault();
        const all = partDesign(design, sel.partId);
        const ids = all.layers.filter((l) => layerVisibleInGroup(all, l) && !layerLockedInGroup(all, l)).map((l) => l.id).reverse();
        if (ids.length) setSel({ partId: sel.partId, layerId: ids[0], also: ids.slice(1) });
        return;
      }
      if (!selectedLayer || !selectedPlaced) {
        if (e.key === "Escape" && sel) setSel({ partId: sel.partId, layerId: null });
        return;
      }
      if (mod && key === "g") {
        e.preventDefault();
        if (e.altKey) toggleClipSelected();
        else if (e.shiftKey) ungroupSelected();
        else groupSelected();
        return;
      }
      if (mod && key === "e" && !e.altKey) {
        e.preventDefault();
        mergeSelected();
        return;
      }
      if (mod && (key === "c" || key === "x")) {
        e.preventDefault();
        copyLayer(key === "x");
        return;
      }
      if (mod && (e.key === "]" || e.key === "[")) {
        e.preventDefault();
        arrangeLayer(selectedLayer.id, e.key === "]" ? (e.altKey ? "front" : "forward") : e.altKey ? "back" : "backward");
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        duplicateLayer();
      } else if (e.shiftKey && !mod && (key === "h" || key === "v") && !selectedLayer.locked) {
        e.preventDefault();
        flipLayer(key === "h" ? "x" : "y");
      } else if (e.key === "Enter" && selectedLayer.kind === "text" && !selectedLayer.locked) {
        e.preventDefault();
        setEditingText(true);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeLayers(selectedIds);
      } else if (e.key === "Escape") {
        setSel({ partId: sel!.partId, layerId: null });
      } else if (e.key.startsWith("Arrow") && (multi || !lockedOn(sel!.partId, selectedLayer))) {
        e.preventDefault();
        // One screen pixel a press (ten with Shift), whatever the zoom: a print-file pixel is far too small to see.
        const step = (e.shiftKey ? 10 : 1) / scale;
        const { panel } = selectedPlaced;
        const pw = { w: panel.bounds.w, h: panel.bounds.h };
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        patchSelected((l) => {
          const box = layerBox(l, pw, panel.refBounds);
          return boxToLayer({ ...box, x: box.x + dx, y: box.y + dy }, l.sizing, pw, panel.refBounds);
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* Ctrl + wheel (and trackpad pinch) zooms, as in Canva. */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((z) => Math.max(0.5, Math.min(8, z * Math.exp(-e.deltaY * 0.01))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [panels === undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  // Leaving text editing when the selection changes.
  useEffect(() => {
    if (selectedLayer?.kind !== "text") setEditingText(false);
  }, [selectedLayer?.id, selectedLayer?.kind]);

  // The design before a slider / colour drag started, so the whole drag is one undo step.
  const liveStart = useRef<Design | null>(null);

  /* ---------- render ---------- */
  if (loadError) {
    return (
      <div className="studio-empty">
        <Banner tone="error" title="Can't open this design">
          {loadError}
        </Banner>
        <button className="btn" type="button" onClick={() => navigate("/designs")}>
          <ArrowLeft aria-hidden="true" /> Back to Designs
        </button>
      </div>
    );
  }
  if (!design || !profile) return <PageLoading label="Opening Studio" />;

  const issues = validateDesign(design, profile);
  const panelSize = selectedPlaced ? { w: selectedPlaced.panel.bounds.w, h: selectedPlaced.panel.bounds.h } : null;
  const selBox = selectedLayer && selectedPlaced && panelSize ? layerBox(selectedLayer, panelSize, selectedPlaced.panel.refBounds) : null;
  const groupBox = multi && selectedPlaced && panelSize ? selectionBox(panelSize, selectedPlaced.panel) : null;
  const partName = (partId: string) => profile.parts.find((p) => p.id === partId)?.name ?? "Part";

  /* ---------- Eraser ---------- */
  function startEraser() {
    setPenToolRaw(null);
    setEditingText(false);
    setCropping(null);
    setMenu(null);
    setErasing(true);
  }
  const eraseTarget = erasing && sel && selectedLayer && !multi ? { partId: sel.partId, layer: selectedLayer } : null;
  const eraseBlocked = !erasing
    ? null
    : multi
      ? "Select one layer to erase. The Eraser works on one layer at a time."
      : !sel || !selectedLayer
        ? "Select the layer to erase in Layers, then drag over it."
        : lockedOn(sel.partId, selectedLayer)
          ? "This layer is locked. Unlock it to erase."
          : selectedLayer.hidden
            ? "This layer is hidden. Show it to erase."
            : null;
  function eraseWrite(partId: string, layerId: string, erase: EraseStroke[]) {
    const d = designRef.current;
    if (!d) return;
    penLive(withPart(d, partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === layerId ? ({ ...l, erase } as DesignLayer) : l)) })));
  }
  /** Takes every eraser stroke off the selected layers (one undo step). */
  function clearErase() {
    if (!sel || !design) return;
    const ids = new Set(selectedIds);
    h.commit(
      withPart(design, sel.partId, (p) => ({
        ...p,
        layers: p.layers.map((l) => {
          if (!ids.has(l.id) || !l.erase) return l;
          const { erase: _drop, ...rest } = l;
          void _drop;
          return rest as DesignLayer;
        }),
      })),
    );
    setMenu(null);
  }

  /* ---------- Pen tool ---------- */
  const penTarget =
    penTool && sel && selectedLayer && !multi && isPathEditable(selectedLayer) && !lockedOn(sel.partId, selectedLayer) ? { partId: sel.partId, layer: selectedLayer as ShapeLayer } : null;
  function penBegin() {
    penStart.current = designRef.current;
  }
  function penEnd() {
    const start = penStart.current;
    penStart.current = null;
    if (start && designRef.current && designRef.current !== start) h.commit(designRef.current, start);
  }
  function penLive(next: Design) {
    designRef.current = next;
    h.live(next);
  }
  function penWrite(partId: string, layerId: string | null, path: PenPath): string | null {
    const d = designRef.current;
    const pl = placed.find((x) => x.panel.partId === partId);
    if (!d || !pl) return null;
    const size = { w: pl.panel.bounds.w, h: pl.panel.bounds.h };
    const ref = pl.panel.refBounds;
    if (!layerId) {
      const layer = newPenLayer(path, size, ref, { fill: PEN_INK, line: PEN_INK });
      penLive(withPart(d, partId, (p) => ({ ...p, layers: [...p.layers, layer] })));
      setSel({ partId, layerId: layer.id });
      return layer.id;
    }
    penLive(
      withPart(d, partId, (p) => ({
        ...p,
        layers: p.layers.map((l) => {
          if (l.id !== layerId || l.kind !== "shape") return l;
          const patch = pathPatch(path, l, size, ref);
          if (!patch) return l;
          const next: ShapeLayer = { ...l, ...patch };
          // A shape turned into a path keeps its border as wide as it was, now measured against the part.
          if (l.strokeUnit !== "part") {
            next.strokeWidth = (l.strokeWidth * Math.min(l.w * ref.w, l.h * ref.h)) / Math.min(ref.w, ref.h);
            next.strokeUnit = "part";
          }
          // Closing a line makes it a shape in the line's colour, as a filled jersey panel.
          if (path.some((x) => x.closed) && /^#[0-9a-f]{6}00$/i.test(l.fill) && l.strokeWidth > 0) {
            next.fill = l.strokeColor;
            next.strokeWidth = 0;
            if (l.name === "Pen line") next.name = "Pen shape";
          }
          return next;
        }),
      })),
    );
    return layerId;
  }
  function penRemove(partId: string, layerId: string) {
    const d = designRef.current;
    if (!d) return;
    penLive(withPart(d, partId, (p) => normalizeGroups({ ...p, layers: p.layers.filter((l) => l.id !== layerId) })));
    setSel({ partId, layerId: null });
  }

  let lowRes: string | null = null;
  if (selectedLayer?.kind === "image" && panelSize && selectedPlaced) {
    const img = imageFor(imageSource(selectedLayer, values));
    if (img) {
      const enlarge = imageEnlargement(selectedLayer, panelSize, selectedPlaced.panel.refBounds, { w: img.naturalWidth, h: img.naturalHeight });
      if (enlarge > 1.05) lowRes = `This image is enlarged ${Math.round(enlarge * 100)}% at ${size?.label}, so it prints at about ${Math.round(dpi / enlarge)} DPI instead of ${dpi}. Use a bigger image for sharp prints.`;
    }
  }

  function setBox(patch: Partial<{ x: number; y: number; w: number; h: number }>) {
    if (!selectedLayer || !selBox || !panelSize || !selectedPlaced) return;
    const box = { ...selBox, ...patch };
    if (box.w <= 0 || box.h <= 0) return;
    updateLayer(boxToLayer(box, selectedLayer.sizing, panelSize, selectedPlaced.panel.refBounds));
  }

  /** Crop mode: the frame starts on what the layer shows now; the whole picture is shown around it. */
  function startCrop() {
    if (!sel || !selectedLayer || selectedLayer.locked || !selectedPlaced) return;
    // A plain shape is cropped as the one-colour drawing it looks like (it becomes one when the crop is applied).
    const asVector = selectedLayer.kind === "shape" ? shapeAsVector(selectedLayer) ?? undefined : undefined;
    if (selectedLayer.kind === "shape" && !asVector) {
      setNotice({ text: "Shapes with a border, rounded corners or a team colour can't be cropped. Remove those first, then crop." });
      return;
    }
    const vec = asVector ?? (selectedLayer.kind === "vector" ? selectedLayer : null);
    if (vec) {
      // An element: the frame starts on what shows, with the whole drawing around it.
      const { panel } = selectedPlaced;
      const f = layerFrame(vec, { w: panel.bounds.w, h: panel.bounds.h }, panel.refBounds);
      const start = vectorCropStart(vec, f.baseW, f.baseH);
      if (!start) return;
      const toBox = (r: Rect): Rect => ({ x: r.x * f.sx, y: r.y * f.sy, w: r.w * f.sx, h: r.h * f.sy });
      const src = vectorCropPicture(vec, start.art, (ctx, l, size) => renderArtwork(ctx, { background: null, layers: [l] }, size, size, values, imageFor));
      setEditingText(false);
      setMenu(null);
      setCropping({ layerId: selectedLayer.id, partId: sel.partId, k: toBox(start.k), full: toBox(start.full), src, flipX: !!vec.flipX, flipY: !!vec.flipY, asVector });
      return;
    }
    if (selectedLayer.kind !== "image") return;
    const img = imageFor(imageSource(selectedLayer, values));
    if (!img || !img.naturalWidth) {
      setNotice({ text: "The picture is still loading. Try Crop again in a moment." });
      return;
    }
    const { panel } = selectedPlaced;
    const f = layerFrame(selectedLayer, { w: panel.bounds.w, h: panel.bounds.h }, panel.refBounds);
    const { shown, full } = imagePlacement(selectedLayer, f.baseW, f.baseH, { w: img.naturalWidth, h: img.naturalHeight });
    const toBox = (r: Rect): Rect => ({ x: r.x * f.sx, y: r.y * f.sy, w: r.w * f.sx, h: r.h * f.sy });
    setEditingText(false);
    setMenu(null);
    setCropping({
      layerId: selectedLayer.id,
      partId: sel.partId,
      k: visibleRect(toBox(shown), f.baseW * f.sx, f.baseH * f.sy),
      full: toBox(full),
      src: img.src,
      flipX: !!selectedLayer.flipX,
      flipY: !!selectedLayer.flipY,
    });
  }
  /** Apply the crop: the layer shows just the frame, and its box shrinks or grows to the frame (one undo step). */
  function finishCrop() {
    const c = cropping;
    setCropping(null);
    cropDrag.current = null;
    if (!c || !selectedLayer || selectedLayer.id !== c.layerId || !selBox || !panelSize || !selectedPlaced) return;
    let patch: Partial<DesignLayer>;
    const vec = c.asVector ?? (selectedLayer.kind === "vector" ? selectedLayer : null);
    if (vec) {
      const f = layerFrame(vec, panelSize, selectedPlaced.panel.refBounds);
      patch = vectorCropPatch(vec, f.baseW, f.baseH, { x: c.k.x / f.sx, y: c.k.y / f.sy, w: c.k.w / f.sx, h: c.k.h / f.sy }) as Partial<DesignLayer>;
    } else {
      const crop = cropFromRect(c.full, c.k, c);
      patch = { crop: isFullCrop(crop) ? undefined : crop } as Partial<DesignLayer>;
    }
    // The frame's middle, turned with the layer, is the new box's middle.
    const th = (selectedLayer.rotation * Math.PI) / 180;
    const dx = c.k.x + c.k.w / 2 - selBox.w / 2;
    const dy = c.k.y + c.k.h / 2 - selBox.h / 2;
    const cx = selBox.x + selBox.w / 2 + dx * Math.cos(th) - dy * Math.sin(th);
    const cy = selBox.y + selBox.h / 2 + dx * Math.sin(th) + dy * Math.cos(th);
    const box = { x: cx - c.k.w / 2, y: cy - c.k.h / 2, w: c.k.w, h: c.k.h };
    const fitted = { ...boxToLayer(box, selectedLayer.sizing, panelSize, selectedPlaced.panel.refBounds), ...patch } as Partial<DesignLayer>;
    if (c.asVector && design && sel) {
      // The shape becomes the cropped drawing (one undo step).
      const next = { ...c.asVector, ...fitted } as DesignLayer;
      h.commit(withPart(design, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === c.layerId ? next : l)) })));
      return;
    }
    updateLayer(fitted);
  }
  finishCropRef.current = finishCrop;
  function cropDown(e: RPointerEvent<Element>, handle: CropHandle) {
    if (!cropping) return;
    e.stopPropagation();
    e.preventDefault();
    cropDrag.current = { handle, x: e.clientX, y: e.clientY, start: cropping.k };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function cropMove(e: RPointerEvent<Element>) {
    const d = cropDrag.current;
    if (!d || !cropping || !selectedLayer) return;
    // Screen movement into the box's own (unturned) pixels.
    const th = (-selectedLayer.rotation * Math.PI) / 180;
    const sx = (e.clientX - d.x) / scale;
    const sy = (e.clientY - d.y) / scale;
    const lx = sx * Math.cos(th) - sy * Math.sin(th);
    const ly = sx * Math.sin(th) + sy * Math.cos(th);
    setCropping({ ...cropping, k: dragCrop(d.start, cropping.full, d.handle, lx, ly, Math.max(1, 12 / scale), e.shiftKey) });
  }
  function cropUp() {
    cropDrag.current = null;
  }

  const outsidePanel = Boolean(
    selBox && panelSize && (selBox.x < -0.5 || selBox.y < -0.5 || selBox.x + selBox.w > panelSize.w + 0.5 || selBox.y + selBox.h > panelSize.h + 0.5),
  );
  const liveBase = {
    mark: () => {
      if (!liveStart.current) liveStart.current = design;
    },
    take: () => {
      const b = liveStart.current;
      liveStart.current = null;
      return b;
    },
  };

  /** A generated design on the front and back (or the front only), as one undo step, under the lettering. */
  function applyGenerator(t: GenTryOn, where: "both" | "front") {
    if (!design) return;
    if (t.everyPart) return chooseGenParts(t);
    const ids = [genSides.front, where === "both" ? genSides.back : undefined].filter((x): x is string => !!x);
    if (!ids.length) return;
    let firstId = "";
    const next = applyGenerated(design, ids, (partId) => {
      const layer = generatedLayer(t.art, "Generated design", genMirrored.has(partId));
      if (partId === ids[0]) firstId = layer.id;
      return layer;
    });
    h.commit(next);
    genCancel();
    setSel({ partId: ids[0], layerId: firstId || null });
    setNotice({ text: `Generated design (${t.label}) applied to ${ids.map(partName).join(" and ")}.`, undo: true });
  }
  /** A traced design: the template "which parts?" dialog first; it stays tried on behind the dialog. */
  function chooseGenParts(t: GenTryOn) {
    setGenHover(null);
    setGenPinned(t);
    setAskGen(t);
  }
  /** A traced design on the chosen parts as colour layers under the lettering, fitted like a template (one undo step). */
  function applyGenParts(t: GenTryOn, ids: string[]) {
    if (!design || !ids.length) return;
    h.commit(tightenDesign(applyToParts(design, ids, t.art, GEN_DESIGN_NAME, mirroredFor(ids, genMirrored, genSides)), refAspects));
    genCancel();
    setAskGen(null);
    setSel({ partId: ids[0], layerId: null });
    setNotice({ text: `“${GEN_DESIGN_NAME}” applied to ${ids.length} part${ids.length === 1 ? "" : "s"}.`, undo: true });
  }

  /** The 3D preview's collar: its colours and the design in its panel. undefined = follow the front (or no design) again. */
  function setTrim(patch: Pick<Design, "collarColor" | "collarAccent" | "collarPanel">, mode: "commit" | "live" = "commit") {
    if (!design || (Object.keys(patch) as (keyof typeof patch)[]).every((k) => design[k] === patch[k])) return;
    const next: Design = { ...design, ...patch };
    if (mode === "live") {
      liveBase.mark();
      h.live(next);
    } else h.commit(next);
  }

  const ed: Editor = {
    design,
    profile,
    sel,
    layer: selectedLayer,
    part: selectedPart,
    partName,
    panel: selectedPlaced?.panel,
    panelSize,
    box: selBox,
    dpi,
    values,
    unit,
    setUnit,
    colorTarget,
    lowRes,
    select: setSel,
    update: (patch, mode = "commit") => {
      if (mode === "live") liveBase.mark();
      updateLayer(patch, mode);
    },
    settle: () => {
      const before = liveBase.take();
      if (before && before !== design) h.commit(design, before);
    },
    setBox,
    add: (layer, partId) => addLayer(layer, partId),
    remove: () => selectedLayer && removeLayers(selectedIds),
    duplicate: duplicateLayer,
    arrange: (dir) => selectedLayer && arrangeLayer(selectedLayer.id, dir),
    toggleLock: () => selectedLayer && updateLayer({ locked: !selectedLayer.locked }),
    flip: flipLayer,
    copy: () => copyLayer(),
    paste: pasteLayer,
    canPaste: Boolean(studioClipboard) && clipboardTick >= 0,
    setPart: (patch, mode = "commit") => {
      if (!sel) return;
      const next = withPart(design, sel.partId, (p) => ({ ...p, ...patch }));
      if (mode === "live") {
        liveBase.mark();
        h.live(next);
      } else h.commit(next);
    },
    openPanel: (tab, target) => {
      if (target) setColorTarget(target);
      setPanelTab(tab);
      setPanelPing((n) => n + 1);
    },
    pickImage,
    addImage,
    notify: (text) => setNotice({ text }),
    // An online template (and the library items it uses) downloads first; then the "which parts?" question.
    pickTemplate: (t) =>
      void prepareTemplate(t).then(({ template, problem }) => {
        if (template) setAskTemplate(template);
        else setNotice({ text: problem ?? "This template couldn't be opened." });
      }),
    openMenu: (x, y) => setMenu({ x, y }),
    parts: placed.map(({ panel }) => ({ id: panel.partId, name: panel.name })),
    selectPart: (partId) => setSel({ partId, layerId: null }),
    toggleLayers,
    toggleHidden: () => {
      if (!design || !sel) return;
      const part = partDesign(design, sel.partId);
      const hide = !selectedIds.every((id) => part.layers.find((l) => l.id === id)?.hidden);
      h.commit(withPart(design, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (selectedIds.includes(l.id) ? ({ ...l, hidden: hide } as DesignLayer) : l)) })));
    },
    align: (where) => {
      if (!selectedPlaced) return;
      const { panel } = selectedPlaced;
      const pw = { w: panel.bounds.w, h: panel.bounds.h };
      patchSelected((l) => {
        const b = layerBox(l, pw, panel.refBounds);
        const x = where === "left" ? 0 : where === "center" ? (pw.w - b.w) / 2 : where === "right" ? pw.w - b.w : b.x;
        const y = where === "top" ? 0 : where === "middle" ? (pw.h - b.h) / 2 : where === "bottom" ? pw.h - b.h : b.y;
        return boxToLayer({ ...b, x, y }, l.sizing, pw, panel.refBounds);
      });
    },
    group: groupSelected,
    ungroup: ungroupSelected,
    toggleClip: toggleClipSelected,
    merge: mergeSelected,
    clearErase,
    selectGroup,
    patchGroup: patchGroupOnPart,
    templateAdmin: {
      // Open the template on this design's garment as a working copy; "Save template" writes it back.
      edit: async (t) => {
        try {
          await flush();
          const stamp = new Date().toISOString();
          const draft: Design = {
            id: createId("dsn"),
            name: t.name,
            profileId: design.profileId,
            referenceSizeId: design.referenceSizeId,
            parts: applyTemplate({ ...design, parts: {} }, profile, t, undefined, panelAspects).parts,
            createdAt: stamp,
            updatedAt: stamp,
            templateDraft: { templateId: t.id, returnTo: design.templateDraft ? design.templateDraft.returnTo : design.id },
          };
          await api().designs.save(draft);
          navigate(`/designs/${draft.id}`);
        } catch (e) {
          setError((e as Error).message);
        }
      },
      remove: async (t) => {
        const ok = await confirm({
          title: `Delete “${t.name}”?`,
          body: "It will no longer show in Templates on this computer. Designs that already use it keep their look.",
          confirmLabel: "Delete template",
          danger: true,
        });
        if (!ok) return;
        try {
          await templateActions.remove(t);
          toast(`Deleted “${t.name}”.`, { label: "Undo", run: () => void templateActions.restore([t.id]).catch((e) => setError((e as Error).message)) });
        } catch (e) {
          setError((e as Error).message);
        }
      },
      reset: async (t) => {
        const ok = await confirm({ title: `Reset “${t.name}”?`, body: "Your edits to this template are dropped and the original comes back.", confirmLabel: "Reset template" });
        if (!ok) return;
        try {
          await templateActions.reset(t.id);
          toast(`“${t.name}” is back to the original.`);
        } catch (e) {
          setError((e as Error).message);
        }
      },
      restoreAll: async () => {
        try {
          await templateActions.restore();
          toast("Deleted templates are back.");
        } catch (e) {
          setError((e as Error).message);
        }
      },
    },
    madeFor,
    setMadeFor,
    applyTemplate: (t, partIds) => {
      h.commit(tightenDesign(applyTemplate(design, profile, t, partIds, panelAspects), refAspects));
      setSel(sel ? { partId: sel.partId, layerId: null } : null);
      const names = partIds?.map(partName) ?? [];
      const where = !partIds ? "every part" : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
      setNotice({ text: `“${t.name}” applied to ${where}.`, undo: true });
    },
    startTextEdit: () => setEditingText(true),
    startCrop,
    editPoints: () => setPenTool("direct"),
    fields: profile.attributes.map((a) => ({ key: a.key, label: a.displayName, type: a.type, options: a.options.map((o) => o.value) })),
    setValues,
    resetValues: () => setValues(sampleFieldValues(profile, size)),
    uploads: designImages(design),
    // With no part chosen, the first part's shape (the front) stands in, so library thumbnails keep true proportions.
    refAspect: (() => {
      const p = selectedPlaced ?? placed[0];
      return p ? p.panel.refBounds.w / p.panel.refBounds.h : 1;
    })(),
    outside: outsidePanel,
    selectLayer: (layerId) => sel && setSel({ partId: sel.partId, layerId }),
    selectedIds,
    toggleLayer: (layerId) => sel && toggleInSelection(sel.partId, layerId),
    moveLayers,
    addPlayerField: async (kind, into = "new") => {
      const partId = sel?.partId;
      if (!partId) return;
      const type = kind === "name" ? "text" : "number";
      let field = profile.attributes.find((a) => a.type === type);
      let nextProfile = profile;
      if (!field) {
        // The layout has no such field yet: add it (optional, so existing orders stay valid).
        const base = kind === "name" ? "name" : "number";
        let key = base;
        for (let i = 2; profile.attributes.some((a) => a.key === key); i++) key = `${base}_${i}`;
        field = {
          id: createId("attr"),
          key,
          displayName: kind === "name" ? "Player name" : "Number",
          type,
          description: kind === "name" ? "Printed on the garment" : "Jersey number",
          required: false,
          defaultValue: "",
          placeholder: kind === "name" ? "SANTOS" : "23",
          group: "",
          sortOrder: profile.attributes.length,
          options: [],
          ...(kind === "number" ? { min: 0, max: 999 } : { maxLength: 20 }),
        };
        try {
          nextProfile = await api().profiles.save({ ...profile, attributes: [...profile.attributes, field] });
        } catch (e) {
          setError(`Couldn't add the ${field.displayName} field to the layout: ${(e as Error).message}`);
          return;
        }
        setProfile(nextProfile);
        setValues((v) => ({ ...v, [field!.key]: kind === "name" ? "SANTOS" : "23" }));
        setNotice({ text: `Added a “${field.displayName}” field to the ${profile.name} layout. Orders now have a column for it.` });
      }
      const token = `{${field.key}}`;
      // White text on dark parts, near-black on light ones.
      const bg = partDesign(design, partId).background;
      const lum = bg && /^#[0-9a-f]{6}/i.test(bg) ? [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16) / 255).reduce((t, c, i) => t + c * [0.299, 0.587, 0.114][i], 0) : 1;
      const ink = lum < 0.55 ? "#ffffff" : "#1c1917";
      if (into === "selected" && selectedLayer?.kind === "text") {
        updateLayer({ text: `${(selectedLayer as TextLayer).text}${token}` } as Partial<TextLayer>);
        return;
      }
      addLayer(
        kind === "name"
          ? textLayer({ name: field.displayName, text: token, font: "oswald", weight: 700, uppercase: true, letterSpacing: 0.04, x: 0.15, y: 0.12, w: 0.7, h: 0.08, color: ink })
          : textLayer({ name: field.displayName, text: token, font: "anton", weight: 400, x: 0.25, y: 0.26, w: 0.5, h: 0.3, color: ink, strokeWidth: 0.04, strokeColor: "#c2410c" }),
        partId,
      );
    },
    startVectorize: async (mode) => {
      try {
        if (mode === "selected" && selectedLayer?.kind === "image") {
          const src = imageSource(selectedLayer, values);
          if (!src) return;
          setVectorizing({ src, dataUrl: await api().studio.image(src), replaceId: selectedLayer.id });
          return;
        }
        const file = await pickImage();
        if (!file) return;
        setVectorizing({ src: file, dataUrl: await api().studio.image(file) });
      } catch (e) {
        setError((e as Error).message);
      }
    },
    patchLayer: (layerId, patch) => {
      if (!sel) return;
      h.commit(withPart(design, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === layerId ? ({ ...l, ...patch } as DesignLayer) : l)) })));
    },
    gen: {
      garment: profile.name || "this garment",
      sides: genSides,
      palette: genPalette,
      pinned: genPinned?.key ?? null,
      hover: setGenHover,
      pin: setGenPinned,
      cancel: genCancel,
      apply: applyGenerator,
      choose: chooseGenParts,
    },
  };

  const hoverPlaced = hover ? placed.find((p) => p.panel.partId === hover.partId) : undefined;
  const hoverLayer = hover && hoverPlaced && hover.layerId !== sel?.layerId ? partDesign(design, hover.partId).layers.find((l) => l.id === hover.layerId) : undefined;
  const hoverBox = hoverLayer && hoverPlaced ? layerBox(hoverLayer, { w: hoverPlaced.panel.bounds.w, h: hoverPlaced.panel.bounds.h }, hoverPlaced.panel.refBounds) : null;

  const textSel = selectedLayer?.kind === "text" ? (selectedLayer as TextLayer) : null;

  async function useInOrder() {
    await flush();
    navigate(`/orders/new?layout=${encodeURIComponent(profile!.id)}&design=${encodeURIComponent(design!.id)}`);
  }

  /* ---------- editing a template ---------- */
  const draftOf = design.templateDraft ?? null;
  const backFromDraft = () => navigate(draftOf?.returnTo ? `/designs/${draftOf.returnTo}` : "/designs");
  async function closeDraft() {
    closed.current = true;
    pending.current = null;
    await api().designs.delete(design!.id).catch(() => undefined);
  }
  async function saveTemplate() {
    if (!draftOf || !design || !profile) return;
    const base = templateById(draftOf.templateId);
    if (!base) {
      setError("This template was deleted while you were editing it. Restore it in the Templates panel, then save again.");
      return;
    }
    try {
      setSaveState("saving");
      const t = templateFromDraft(base, design, profile, mainParts(profile), design.name);
      await templateActions.save(t);
      await closeDraft();
      toast(`Saved template “${t.name}”.`);
      backFromDraft();
    } catch (e) {
      closed.current = false;
      setSaveState("error");
      setError((e as Error).message);
    }
  }
  async function cancelDraft() {
    if (h.canUndo && !(await confirm({ title: "Discard your changes?", body: "The template stays as it was.", confirmLabel: "Discard changes", danger: true }))) return;
    await closeDraft();
    backFromDraft();
  }

  return (
    <div className="cv">

      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}

      <div className="cv-body">
        <Inspector ed={ed} tab={panelTab} ping={panelPing} setTab={setPanelTab} onShortcuts={() => setShowKeys(true)} back={draftOf ? { label: "Leave without saving the template", run: () => void cancelDraft() } : { label: "Back to Designs", run: () => navigate("/designs") }} />

        <main className="cv-work cv-card">
          <ContextBar ed={ed} />
          <div
            className="cv-stage"
            ref={stageRef}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => !drag.current && setHover(null)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(STUDIO_DRAG)) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
              }
            }}
            onDrop={(e) => {
              if (!e.dataTransfer.types.includes(STUDIO_DRAG)) return;
              e.preventDefault();
              const hit = hitAt(e);
              const pt = toDoc(e);
              const dragged = takeDragged();
              // An online item may still be downloading: place it when it arrives (null: it couldn't be had).
              if (dragged instanceof Promise) {
                void dragged.then((layer) => layer && dropLayer(layer, hit, pt));
                return;
              }
              dropLayer(dragged, hit, pt);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              const hit = hitAt(e);
              if (hit?.layerId && !(sel?.partId === hit.partId && selectedIds.includes(hit.layerId))) {
                const ids = clickSelection(partDesign(design, hit.partId), hit.layerId, []);
                setSel({ partId: hit.partId, layerId: ids[0], also: ids.slice(1) });
              } else if (hit && !hit.layerId) setSel({ partId: hit.partId, layerId: null });
              setMenu({ x: e.clientX, y: e.clientY });
            }}
          >
            {!panels ? (
              <PageLoading label={`Loading ${size?.label ?? ""} panels`} />
            ) : (
              <div
                className="studio-doc"
                style={{ width: docSize.width * scale, height: docSize.height * scale }}
                onPointerDown={(e) => {
                  if (penTool || erasing) return;
                  // A click outside the crop frame applies the crop, as in other editors.
                  if (cropping) return finishCrop();
                  onStageDown(e);
                }}
                onDoubleClick={() => {
                  if (cropping || penTool || erasing) return;
                  // A drawn path opens for point editing, as double-clicking a path does in Illustrator.
                  if (selectedLayer?.kind === "shape" && selectedLayer.pen && !selectedLayer.locked && !multi) setPenTool("direct");
                  else if (selectedLayer?.kind === "text" && !selectedLayer.locked) setEditingText(true);
                  else if ((selectedLayer?.kind === "image" || selectedLayer?.kind === "vector" || selectedLayer?.kind === "shape") && !selectedLayer.locked && !multi) startCrop();
                }}
              >
                <canvas ref={canvasRef} style={{ width: docSize.width * scale, height: docSize.height * scale }} aria-label={`${profile.name} at size ${size?.label}`} role="img" />
                {penTool ? (
                  <PenOverlay
                    tool={penTool}
                    placed={placed}
                    scale={scale}
                    width={docSize.width * scale}
                    height={docSize.height * scale}
                    target={penTarget}
                    layersOf={(partId) => {
                      const part = partDesign(design, partId);
                      return part.layers.filter((l) => layerVisibleInGroup(part, l) && !layerLockedInGroup(part, l));
                    }}
                    begin={penBegin}
                    end={penEnd}
                    write={penWrite}
                    remove={penRemove}
                    select={(partId, layerId) => setSel({ partId, layerId })}
                    exit={() => setPenTool(null)}
                    onHint={setPenHint}
                    rubberBand={rubberBand}
                    curveFit={curveFit}
                    pathOp={pathOp}
                    magnetic={magnetic}
                    canvas={canvasRef.current}
                  />
                ) : null}
                {erasing ? (
                  <EraserOverlay
                    placed={placed}
                    scale={scale}
                    width={docSize.width * scale}
                    height={docSize.height * scale}
                    target={eraseTarget}
                    blocked={eraseBlocked}
                    brush={brush}
                    setBrush={setBrush}
                    begin={penBegin}
                    end={penEnd}
                    write={eraseWrite}
                    onHint={setPenHint}
                    exit={() => setErasing(false)}
                  />
                ) : null}
                {placed.map(({ panel, x, y }) => (
                  <div
                    key={panel.partId}
                    className={sel?.partId === panel.partId ? "studio-part on" : "studio-part"}
                    style={{ left: x * scale, top: y * scale, width: panel.bounds.w * scale, height: panel.bounds.h * scale }}
                  >
                    <span className="studio-part-label">{panel.name}</span>
                  </div>
                ))}
                {hoverBox && hoverPlaced && !dragMode && !penTool && !erasing ? (
                  <div
                    className="cv-hover"
                    style={{
                      left: (hoverPlaced.x + hoverBox.x) * scale,
                      top: (hoverPlaced.y + hoverBox.y) * scale,
                      width: hoverBox.w * scale,
                      height: hoverBox.h * scale,
                      rotate: `${hoverLayer!.rotation}deg`,
                    }}
                  />
                ) : null}
                {multi && selectedPlaced && panelSize && !penTool && !erasing
                  ? selectedIds.slice(1).map((id) => {
                      const l = selectedPart!.layers.find((x) => x.id === id)!;
                      const b = layerBox(l, panelSize, selectedPlaced.panel.refBounds);
                      return (
                        <div
                          key={id}
                          className="studio-sel studio-sel-also"
                          style={{ left: (selectedPlaced.x + b.x) * scale, top: (selectedPlaced.y + b.y) * scale, width: b.w * scale, height: b.h * scale, rotate: `${l.rotation}deg` }}
                        />
                      );
                    })
                  : null}
                {groupBox && selectedPlaced && !cropping && !penTool && !erasing ? (
                  <div
                    className="studio-sel studio-sel-group"
                    style={{ left: (selectedPlaced.x + groupBox.x) * scale, top: (selectedPlaced.y + groupBox.y) * scale, width: groupBox.w * scale, height: groupBox.h * scale }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onStageDown(e as RPointerEvent<HTMLDivElement>);
                    }}
                  >
                    {["nw", "ne", "sw", "se"].map((c) => (
                      <span
                        key={c}
                        className={`handle ${c}`}
                        title="Drag to scale everything selected"
                        onPointerDown={(e) => selectedLayer && startDrag(e, "resize", selectedLayer, selectedPlaced.panel, c, selectedIds)}
                      />
                    ))}
                    {groupSize ? (
                      <span className="cv-size-pill">
                        w {Math.round(groupSize.w)} h {Math.round(groupSize.h)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {cropping && selectedLayer && cropping.layerId === selectedLayer.id && selBox && selectedPlaced ? (
                  <CropFrame
                    crop={cropping}
                    scale={scale}
                    style={{ left: (selectedPlaced.x + selBox.x) * scale, top: (selectedPlaced.y + selBox.y) * scale, width: selBox.w * scale, height: selBox.h * scale, rotate: `${selectedLayer.rotation}deg` }}
                    onDown={cropDown}
                    onMove={cropMove}
                    onUp={cropUp}
                  />
                ) : selectedLayer && selBox && selectedPlaced && !penTool && !erasing ? (
                  <div
                    className={selectedLayer.locked ? "studio-sel locked" : editingText ? "studio-sel editing" : "studio-sel"}
                    style={{
                      left: (selectedPlaced.x + selBox.x) * scale,
                      top: (selectedPlaced.y + selBox.y) * scale,
                      width: selBox.w * scale,
                      height: selBox.h * scale,
                      rotate: `${selectedLayer.rotation}deg`,
                    }}
                    onPointerDown={(e) => {
                      if (editingText) return e.stopPropagation();
                      // Pick what is actually painted under the pointer: the frame of a big, mostly empty layer
                      // must not stop you selecting what shows through it.
                      e.stopPropagation();
                      onStageDown(e as RPointerEvent<HTMLDivElement>);
                    }}
                  >
                    {editingText && textSel ? (
                      <input
                        className="cv-inline-text"
                        autoFocus
                        aria-label="Edit text"
                        defaultValue={textSel.text}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          ed.update({ text: e.target.value } as Partial<TextLayer>, "live");
                        }}
                        onBlur={() => {
                          ed.settle();
                          setEditingText(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur();
                        }}
                        style={{
                          fontFamily: `"${fontFamily(textSel.font)}"`,
                          fontWeight: fontWeight(textSel.font, textSel.weight),
                          fontSize: Math.max(10, selBox.h * scale * 0.82),
                          textAlign: textSel.align,
                          letterSpacing: `${textSel.letterSpacing}em`,
                          textTransform: textSel.uppercase ? "uppercase" : "none",
                          color: textSel.color.length === 9 && textSel.color.endsWith("00") ? textSel.strokeColor : textSel.color.slice(0, 7),
                          WebkitTextStroke: textSel.strokeWidth > 0 ? `${Math.max(1, textSel.strokeWidth * selBox.h * scale)}px ${textSel.strokeColor}` : undefined,
                          paintOrder: "stroke fill",
                        }}
                      />
                    ) : null}
                    {!selectedLayer.locked && !editingText && !multi
                      ? ["nw", "ne", "sw", "se"].map((c) => (
                          <span key={c} className={`handle ${c}`} onPointerDown={(e) => startDrag(e, "resize", selectedLayer, selectedPlaced.panel, c)} />
                        ))
                      : null}
                    {!selectedLayer.locked && !editingText && !multi ? (
                      <span className="rotate-handle" title="Rotate (Shift: 15° steps)" onPointerDown={(e) => startDrag(e, "rotate", selectedLayer, selectedPlaced.panel)}>
                        <RotateCw aria-hidden="true" />
                      </span>
                    ) : null}
                    {dragMode === "resize" ? (
                      <span className="cv-size-pill">
                        w {Math.round(selBox.w)} h {Math.round(selBox.h)}
                      </span>
                    ) : null}
                    {dragMode === "rotate" ? <span className="cv-size-pill">{Math.round(selectedLayer.rotation)}°</span> : null}
                  </div>
                ) : null}
                {cropping && selectedLayer && selBox && selectedPlaced ? (
                  <div
                    className="cv-float cv-crop-bar"
                    role="toolbar"
                    aria-label="Crop"
                    style={{ left: (selectedPlaced.x + selBox.x + selBox.w / 2) * scale, top: (selectedPlaced.y + selBox.y) * scale - Math.abs(Math.sin((selectedLayer.rotation * Math.PI) / 180)) * (selBox.w * scale) / 2 }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button type="button" className="cv-tool text" title="Show the whole picture again" onClick={() => setCropping({ ...cropping, k: cropping.full })}>
                      Reset
                    </button>
                    <button type="button" className="cv-tool text" title="Leave without cropping (Esc)" onClick={() => setCropping(null)}>
                      Cancel
                    </button>
                    <button type="button" className="cv-tool text cv-crop-done" title="Crop to the frame (Enter)" onClick={finishCrop}>
                      <Check aria-hidden="true" /> Done
                    </button>
                  </div>
                ) : null}
                {selectedLayer && selBox && selectedPlaced && !dragMode && !editingText && !cropping && !penTool && !erasing ? (
                  <div
                    className="cv-float"
                    style={{ left: (selectedPlaced.x + selBox.x + selBox.w / 2) * scale, top: (selectedPlaced.y + selBox.y) * scale - Math.abs(Math.sin((selectedLayer.rotation * Math.PI) / 180)) * (selBox.w * scale) / 2 }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button type="button" className="cv-tool" title="Duplicate (Ctrl+D)" aria-label="Duplicate" onClick={duplicateLayer}>
                      <Copy aria-hidden="true" />
                    </button>
                    <button type="button" className="cv-tool" title="Delete (Del)" aria-label="Delete" onClick={() => removeLayer(selectedLayer.id)}>
                      <Trash2 aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="cv-tool"
                      title="More"
                      aria-label="More actions"
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        setMenu({ x: r.left, y: r.bottom + 6 });
                      }}
                    >
                      <MoreHorizontal aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
                {selectedPlaced
                  ? guides.map((g, i) => (
                      <span
                        key={i}
                        className={`snap-guide ${g.axis}`}
                        style={
                          g.axis === "x"
                            ? { left: (selectedPlaced.x + g.at) * scale, top: selectedPlaced.y * scale, height: selectedPlaced.panel.bounds.h * scale }
                            : { top: (selectedPlaced.y + g.at) * scale, left: selectedPlaced.x * scale, width: selectedPlaced.panel.bounds.w * scale }
                        }
                      />
                    ))
                  : null}
              </div>
            )}
            <FirstTips />
            {(penTool || erasing) && penHint && !notice ? (
              <div className="pen-hint" role="status">
                <strong>{penTool ? PEN_NAMES[penTool] : "Eraser"}</strong>
                <span>{penHint}</span>
              </div>
            ) : null}
            {notice ? (
              // A press on the notice must not reach the canvas behind it (that would change the selection first).
              <div className="cv-notice" role="status" onPointerDown={(e) => e.stopPropagation()}>
                <span>{notice.text}</span>
                {notice.undo ? (
                  <button
                    type="button"
                    onClick={() => {
                      h.undo();
                      setNotice(null);
                    }}
                  >
                    Undo
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {genShown ? (
            // Trying a generated design on: nothing changes until Apply (Escape or Cancel takes it off).
            <div className="gen-tryon" role="toolbar" aria-label={`Trying on ${genShown.label}`}>
              <span>Trying on {genShown.label}</span>
              {genPinned && !genHover && genPinned.everyPart ? (
                <>
                  <button type="button" className="ghost" onClick={genCancel}>
                    Cancel
                  </button>
                  <button type="button" className="apply" aria-haspopup="dialog" onClick={() => chooseGenParts(genPinned)}>
                    Apply…
                  </button>
                </>
              ) : genPinned && !genHover ? (
                <>
                  <button type="button" className="ghost" onClick={genCancel}>
                    Cancel
                  </button>
                  {genSides.back ? (
                    <button type="button" className="ghost" onClick={() => applyGenerator(genPinned, "front")}>
                      Front only
                    </button>
                  ) : null}
                  <button type="button" className="apply" onClick={() => applyGenerator(genPinned, "both")}>
                    {genSides.back ? "Apply to front and back" : "Apply"}
                  </button>
                </>
              ) : (
                <em>Click it to keep it on</em>
              )}
            </div>
          ) : null}

          {/* Floating toolbar: history, zoom and help, as in Figma and Canva. */}
          <div className="cv-dock-bar" role="toolbar" aria-label="Canvas">
            <button type="button" className={penTool || erasing ? "cv-tool" : "cv-tool on"} aria-label="Select tool" aria-pressed={!penTool && !erasing} title="Select (V)" onClick={() => setPenTool(null)}>
              <MousePointer2 aria-hidden="true" />
            </button>
            <span className="cv-tool-group">
              <button
                type="button"
                className={penTool && penTool !== "direct" ? "cv-tool on" : "cv-tool"}
                aria-label={PEN_NAMES[penKind]}
                aria-pressed={penTool === penKind}
                title={`${PEN_NAMES[penKind]} (P · Shift+P for the next pen)`}
                onClick={() => setPenTool(penKind)}
              >
                {penKind === "curvature" ? <SplinePointer aria-hidden="true" /> : penKind === "freeform" ? <Signature aria-hidden="true" /> : <PenTool aria-hidden="true" />}
              </button>
              <Popover title="Pen tools and options" className="cv-tool cv-tool-more" align="left" up label={<ChevronUp aria-hidden="true" />}>
                <div className="size-menu pen-menu" role="menu" aria-label="Pen tools">
                  {(["pen", "curvature", "freeform"] as const).map((k) => (
                    <button key={k} type="button" role="menuitemradio" aria-checked={penKind === k} className={penKind === k ? "on" : undefined} onClick={() => setPenTool(k)}>
                      {k === "curvature" ? <SplinePointer aria-hidden="true" /> : k === "freeform" ? <Signature aria-hidden="true" /> : <PenTool aria-hidden="true" />}
                      <span>{PEN_NAMES[k]}</span>
                      <kbd>P</kbd>
                    </button>
                  ))}
                  <hr />
                  <label className="pen-opt">
                    <input
                      type="checkbox"
                      checked={rubberBand}
                      onChange={(e) => {
                        setRubberBand(e.target.checked);
                        localStorage.setItem("studio-pen-rubber", e.target.checked ? "1" : "0");
                      }}
                    />
                    <span>Rubber band: preview the next segment</span>
                  </label>
                  <hr />
                  <div className="pen-menu-head">Path operation</div>
                  {PATH_OPS.map(([op, label, keys]) => (
                    <button key={op} type="button" role="menuitemradio" aria-checked={pathOp === op} className={pathOp === op ? "on" : undefined} onClick={() => setPathOp(op)}>
                      <span className={`pathop-ico ${op}`} aria-hidden="true" />
                      <span>{label}</span>
                      {keys ? <kbd>{keys}</kbd> : null}
                    </button>
                  ))}
                  <hr />
                  <label className="pen-opt">
                    <input type="checkbox" checked={magnetic} onChange={(e) => setMagnetic(e.target.checked)} />
                    <span>Magnetic: Freeform Pen snaps to edges</span>
                  </label>
                  <label className="pen-opt">
                    <span>Freeform curve fit</span>
                    <input
                      type="number"
                      min={0.5}
                      max={10}
                      step={0.5}
                      value={curveFit}
                      onChange={(e) => {
                        const v = Math.min(10, Math.max(0.5, Number(e.target.value) || 2));
                        setCurveFit(v);
                        localStorage.setItem("studio-pen-fit", String(v));
                      }}
                    />
                    <span className="pen-opt-unit">px</span>
                  </label>
                </div>
              </Popover>
            </span>
            <button type="button" className={penTool === "direct" ? "cv-tool on" : "cv-tool"} aria-label="Edit points" aria-pressed={penTool === "direct"} title="Edit points: move a path's points and curves (A)" onClick={() => setPenTool("direct")}>
              <Spline aria-hidden="true" />
            </button>
            <span className="cv-tool-group">
              <button type="button" className={erasing ? "cv-tool on" : "cv-tool"} aria-label="Eraser" aria-pressed={erasing} title="Eraser: drag to erase the selected layer (E)" onClick={() => (erasing ? setErasing(false) : startEraser())}>
                <Eraser aria-hidden="true" />
              </button>
              <Popover title="Eraser options" className="cv-tool cv-tool-more" align="left" up label={<ChevronUp aria-hidden="true" />}>
                <div className="size-menu pen-menu eraser-menu" aria-label="Eraser options">
                  <div className="pen-menu-head">Eraser brush</div>
                  {(
                    [
                      ["size", "Size", 1, 500, 1, `${brush.size} px`, "[ ]"],
                      ["hardness", "Hardness", 0, 100, 1, `${Math.round(brush.hardness * 100)}%`, "Shift+[ ]"],
                      ["opacity", "Opacity", 1, 100, 1, `${Math.round(brush.opacity * 100)}%`, "1–0"],
                    ] as const
                  ).map(([k, label, min, max, step, shown, keys]) => (
                    <label key={k} className="eraser-opt">
                      <span className="eraser-opt-head">
                        <span>{label}</span>
                        <output>{shown}</output>
                        <kbd>{keys}</kbd>
                      </span>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={k === "size" ? brush.size : Math.round(brush[k] * 100)}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setBrush(k === "size" ? { ...brush, size: v } : { ...brush, [k]: v / 100 });
                          if (!erasing) startEraser();
                        }}
                      />
                    </label>
                  ))}
                </div>
              </Popover>
            </span>
            <span className="cv-dock-sep" />
            <button type="button" className="cv-tool" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!h.canUndo} onClick={h.undo}>
              <Undo2 aria-hidden="true" />
            </button>
            <button type="button" className="cv-tool" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!h.canRedo} onClick={h.redo}>
              <Redo2 aria-hidden="true" />
            </button>
            <span className="cv-dock-sep" />
            <button type="button" className="cv-tool" aria-label="Zoom out" title="Zoom out (Ctrl+-)" onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))}>
              <Minus aria-hidden="true" />
            </button>
            <Popover title="Zoom level" className="cv-zoom-pct" align="left" up label={<>{Math.round(scale * 100)}%</>}>
              <div className="size-menu" role="menu" aria-label="Zoom level">
                <button type="button" role="menuitem" onClick={() => setZoom(1)}>
                  <span>Fit to window</span>
                  <kbd>Ctrl+0</kbd>
                </button>
                {[25, 50, 100, 200, 400].map((p) => (
                  <button key={p} type="button" role="menuitem" onClick={() => setZoom(Math.max(0.05, p / 100 / fit))}>
                    <span>{p}%</span>
                  </button>
                ))}
              </div>
            </Popover>
            <button type="button" className="cv-tool" aria-label="Zoom in" title="Zoom in (Ctrl+=)" onClick={() => setZoom((z) => Math.min(8, z * 1.25))}>
              <Plus aria-hidden="true" />
            </button>
            <button type="button" className="cv-tool" aria-label="Fit to window" title="Fit to window (Ctrl+0)" onClick={() => setZoom(1)}>
              <Maximize aria-hidden="true" />
            </button>
            {mockupParts.length ? (
              <>
                <span className="cv-dock-sep" />
                <button
                  type="button"
                  className={show3d ? "cv-tool on" : "cv-tool"}
                  aria-pressed={show3d}
                  title={show3d ? "Hide the 3D preview" : "See the design on a 3D T-shirt"}
                  onClick={() => setShow3d((v) => !v)}
                >
                  <Rotate3d aria-hidden="true" />
                  <span>3D</span>
                </button>
              </>
            ) : null}
          </div>
          {show3d && mockupParts.length && placed.length ? (
            <Suspense fallback={null}>
              <Mockup3D parts={mockupParts} version={mockupVersion} draw={drawMockupTexture} collarColor={design.collarColor} frontColor={mockupFrontColor} docColors={mockupColors} onCollarColor={(c, mode) => setTrim({ collarColor: c }, mode)} onCollarSettle={ed.settle}
                accentColor={design.collarAccent}
                onAccentColor={(c, mode) => setTrim({ collarAccent: c, collarPanel: design.collarPanel?.kind === "front" ? undefined : design.collarPanel }, mode)}
                panelArt={design.collarPanel}
                onPanelArt={(art, mode) => setTrim({ collarPanel: art }, mode)}
                pictures={designImages(design)}
                imageFor={imageFor}
                onPickImage={pickImage}
                layoutName={profile.name} onClose={() => setShow3d(false)} />
            </Suspense>
          ) : null}
        </main>
        {layersOpen ? (
        <div className="cv-right">
          <section className="cv-card doc-card" aria-label={draftOf ? "Template" : "Design"}>
            <div className="doc-row">
                <input
                  className="cv-name"
                  aria-label={draftOf ? "Template name" : "Design name"}
                  value={design.name}
                  size={Math.max(8, design.name.length)}
                  onChange={(e) => h.live({ ...design, name: e.target.value })}
                  onBlur={(e) => h.commit({ ...design, name: e.target.value.trim() || (draftOf ? templateById(draftOf.templateId)?.name ?? "Untitled template" : "Untitled design") })}
                />
              {draftOf ? null : <span className={`cv-save ${saveState}`} role="status" title={saveState === "saved" ? "All changes saved" : saveState === "saving" ? "Saving…" : "Not saved"}>
                {saveState === "error" ? <CloudOff aria-hidden="true" /> : saveState === "saved" ? <Check aria-hidden="true" /> : <Cloud aria-hidden="true" />}
                <span>{saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved" : "Saved"}</span>
              </span>}
            </div>
            <div className="doc-meta">
              {draftOf ? <span className="doc-tag">Editing template</span> : null}
              <span className="doc-garment" title={profile.name}>{profile.name}</span>
            </div>
            <div className="doc-size">
              <Popover
                title="Garment size"
                className="cv-top-btn size-pick"
                align="right"
                label={
                  <>
                    <span className="size-k">Size</span>
                    <strong>{size?.label ?? "–"}</strong>
                    <ChevronDown aria-hidden="true" />
                  </>
                }
              >
                <div className="size-menu" role="menu" aria-label="Garment size">
                  <p className="size-menu-hint">The canvas shows this size ({toCm(docSize.width, dpi).toFixed(1)} × {toCm(docSize.height, dpi).toFixed(1)} cm, {dpi} DPI). Your design follows every size.</p>
                  {sizes.map((s) => (
                    <button key={s.id} type="button" role="menuitemradio" aria-checked={s.id === sizeId} className={s.id === sizeId ? "on" : ""} onClick={() => setSizeId(s.id)}>
                      <span>{s.label}</span>
                      {s.id === sizeId ? <Check aria-hidden="true" /> : null}
                    </button>
                  ))}
                </div>
              </Popover>
              {issues.length ? (
                <Popover title={`${issues.length} thing${issues.length === 1 ? "" : "s"} to fix`} className="cv-top-btn warn" align="right" label={<><AlertTriangle aria-hidden="true" /> {issues.length}</>}>
                  <ul className="cv-issues">
                    {issues.map((i, n) => (
                      <li key={n}>{i.message}</li>
                    ))}
                  </ul>
                </Popover>
              ) : null}
            </div>
            {draftOf ? (
              <div className="doc-buttons">
                <button className="doc-btn" type="button" onClick={() => void cancelDraft()}>
                  Cancel
                </button>
                <button className="doc-btn primary" type="button" onClick={() => void saveTemplate()}>
                  <Save aria-hidden="true" /> Save template
                </button>
              </div>
            ) : (
              <button className="doc-btn primary wide" type="button" onClick={() => void useInOrder()}>
                <Send aria-hidden="true" /> Use in an order
              </button>
            )}
          </section>
          <LayersDock ed={ed} open={layersOpen} onToggle={toggleLayers} />
        </div>
        ) : (
          /* Folded sideways: a slim strip that keeps the way back in and the main action. */
          <aside className="cv-card cv-right-strip" aria-label="Design and layers (folded)">
            <button type="button" className="strip-btn" onClick={toggleLayers} title="Show design and layers (F7)" aria-label="Show design and layers" aria-expanded={false}>
              <PanelRightOpen aria-hidden="true" />
              <span>Layers</span>
            </button>
            <span className={`strip-save ${saveState}`} title={saveState === "saved" ? "All changes saved" : saveState === "saving" ? "Saving…" : "Not saved"}>
              {saveState === "error" ? <CloudOff aria-hidden="true" /> : saveState === "saved" ? <Check aria-hidden="true" /> : <Cloud aria-hidden="true" />}
            </span>
            {draftOf ? (
              <button type="button" className="strip-btn primary" onClick={() => void saveTemplate()} title="Save template" aria-label="Save template">
                <Save aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className="strip-btn primary" onClick={() => void useInOrder()} title="Use in an order" aria-label="Use in an order">
                <Send aria-hidden="true" />
              </button>
            )}
          </aside>
        )}
      </div>

      {menu ? <ContextMenu ed={ed} at={menu} onClose={() => setMenu(null)} /> : null}
      {askTemplate && design ? (
        <TemplatePartsDialog
          name={askTemplate.name}
          parts={placed.map(({ panel }) => ({ id: panel.partId, name: partName(panel.partId) }))}
          initial={lastTemplateParts.current.filter((id) => placed.some((p) => p.panel.partId === id))}
          drawPreview={drawPartPreview}
          onApply={(ids) => {
            lastTemplateParts.current = ids;
            ed.applyTemplate(askTemplate, ids.length === placed.length ? undefined : ids);
            setAskTemplate(null);
          }}
          onClose={() => setAskTemplate(null)}
        />
      ) : null}
      {askGen && design ? (
        <TemplatePartsDialog
          name={GEN_DESIGN_NAME}
          pickedLabel="Gets the design"
          parts={placed.map(({ panel }) => ({ id: panel.partId, name: partName(panel.partId) }))}
          initial={[]}
          drawPreview={drawGenPreview}
          onApply={(ids) => applyGenParts(askGen, ids)}
          onClose={() => setAskGen(null)}
        />
      ) : null}
      {vectorizing ? (
        <VectorizeDialog
          src={vectorizing.src}
          dataUrl={vectorizing.dataUrl}
          onCancel={() => setVectorizing(null)}
          onDone={(art) => {
            const job = vectorizing;
            setVectorizing(null);
            if (!sel || !selectedPlaced) return;
            const name = job.src.startsWith("data:") ? "Logo (vector)" : `${job.src.split(/[\\/]/).pop()?.replace(/\.[a-z0-9]+$/i, "") || "Logo"} (vector)`;
            const replacing = job.replaceId ? partDesign(design, sel.partId).layers.find((l) => l.id === job.replaceId) : undefined;
            if (replacing) {
              // Same place, size and turn as the picture it replaces.
              const layer = vectorLayer(art, { name, source: job.src, x: replacing.x, y: replacing.y, w: replacing.w, h: replacing.h, rotation: replacing.rotation, opacity: replacing.opacity, shadow: replacing.shadow, sizing: "keep" });
              h.commit(withPart(design, sel.partId, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === replacing.id ? layer : l)) })));
              setSel({ partId: sel.partId, layerId: layer.id });
            } else {
              // 40% of the part's width, in the art's own proportions, centred.
              const aspect = selectedPlaced.panel.refBounds.w / selectedPlaced.panel.refBounds.h;
              let w = 0.4;
              let hh = (w * aspect * art.vh) / art.vw;
              if (hh > 0.6) {
                w *= 0.6 / hh;
                hh = 0.6;
              }
              addLayer(vectorLayer(art, { name, source: job.src, x: (1 - w) / 2, y: (1 - hh) / 2, w, h: hh }));
            }
            setNotice({ text: `Converted to vector with ${art.groups.length} colour${art.groups.length === 1 ? "" : "s"}. Click a colour in the toolbar to change it.` });
          }}
        />
      ) : null}
      {showKeys ? <ShortcutsDialog onClose={() => setShowKeys(false)} /> : null}
    </div>
  );
}

const CROP_HANDLES: CropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/**
 * The crop frame on the canvas: the whole picture dimmed, the part inside the frame at full strength with a
 * rule-of-thirds grid, eight handles to size the frame, and the frame itself to drag it over the picture.
 */
function CropFrame({
  crop,
  scale,
  style,
  onDown,
  onMove,
  onUp,
}: {
  crop: { k: Rect; full: Rect; src: string; flipX: boolean; flipY: boolean };
  scale: number;
  style: CSSProperties;
  onDown: (e: RPointerEvent<Element>, handle: CropHandle) => void;
  onMove: (e: RPointerEvent<Element>) => void;
  onUp: () => void;
}) {
  const { k, full } = crop;
  const flip = crop.flipX || crop.flipY ? `scale(${crop.flipX ? -1 : 1}, ${crop.flipY ? -1 : 1})` : undefined;
  const at = (r: Rect, ox = 0, oy = 0): CSSProperties => ({ left: (r.x - ox) * scale, top: (r.y - oy) * scale, width: r.w * scale, height: r.h * scale });
  return (
    <div className="cv-crop" style={style} onPointerDown={(e) => e.stopPropagation()} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <img className="cv-crop-full" src={crop.src} alt="" draggable={false} style={{ ...at(full), transform: flip }} />
      <div
        className="cv-crop-win"
        role="group"
        aria-label="Crop frame. Drag to move it, drag a handle to resize (Shift keeps the shape). Enter crops, Escape cancels."
        style={at(k)}
        onPointerDown={(e) => onDown(e, "move")}
      >
        <div className="cv-crop-clip">
          <img src={crop.src} alt="" draggable={false} style={{ ...at(full, k.x, k.y), transform: flip }} />
        </div>
        <span className="cv-crop-grid" aria-hidden="true" />
        {CROP_HANDLES.map((h) => (
          <span key={h} className={`cv-crop-h ${h}`} aria-hidden="true" onPointerDown={(e) => onDown(e, h)} />
        ))}
        <span className="cv-size-pill">
          w {Math.round(k.w)} h {Math.round(k.h)}
        </span>
      </div>
    </div>
  );
}
