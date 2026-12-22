import type { TemplateAdminActions } from "./TemplateBrowser";
import type { MadeForId } from "@shared/madeFor";
import type { Design, DesignLayer, FieldValues, LayerGroup, PartDesign } from "@shared/design";
import type { DesignTemplate } from "@shared/designTemplates";
import type { Rect } from "@shared/imageMeta";
import type { StudioPanel } from "@shared/studio";
import type { GarmentProfile } from "@shared/types";
import type { GenTryOn } from "@shared/generator";

export type PanelTab = "design" | "generate" | "elements" | "backgrounds" | "patterns" | "text" | "uploads" | "fields" | "position" | "properties" | "color" | "font" | "effects" | "pattern";
/** `vec3` = colour 3 of a traced (vector) layer. */
export type ColorTarget = "text" | "fill" | "fill2" | "stroke" | "background" | "shadow" | `vec${number}` | "vecAll" | "background2";
export type Unit = "px" | "cm";
export type Arrange = "forward" | "backward" | "front" | "back";

export interface Selection {
  partId: string;
  /** The main selected layer: the one with handles, shown in the toolbar and panels. */
  layerId: string | null;
  /** More layers on the same part, selected with Shift- or Ctrl-click. */
  also?: string[];
}

/** Everything the toolbar and side panels need to read and change the design. */
export interface Editor {
  design: Design;
  profile: GarmentProfile;
  sel: Selection | null;
  layer: DesignLayer | null;
  part: PartDesign | null;
  partName: (partId: string) => string;
  panel: StudioPanel | undefined;
  panelSize: { w: number; h: number } | null;
  box: Rect | null;
  dpi: number;
  values: FieldValues;
  unit: Unit;
  setUnit: (u: Unit) => void;
  colorTarget: ColorTarget;
  lowRes: string | null;
  select: (sel: Selection | null) => void;
  update: (patch: Partial<DesignLayer>, mode?: "commit" | "live") => void;
  /** Commit the current (live-edited) state as one undo step. */
  settle: () => void;
  setBox: (patch: Partial<Rect>) => void;
  add: (layer: DesignLayer, partId?: string) => void;
  /** A short message at the bottom of the canvas (e.g. why an online item couldn't be downloaded). */
  notify: (text: string) => void;
  remove: () => void;
  duplicate: () => void;
  arrange: (dir: Arrange) => void;
  toggleLock: () => void;
  /** Mirror the selected layer left–right (x) or top–bottom (y). */
  flip: (axis: "x" | "y") => void;
  copy: () => void;
  paste: () => void;
  canPaste: boolean;
  setPart: (patch: Partial<PartDesign>, mode?: "commit" | "live") => void;
  openPanel: (tab: PanelTab, target?: ColorTarget) => void;
  pickImage: () => Promise<string | null>;
  addImage: () => Promise<void>;
  /** The "Made for" category the Templates, Elements and Patterns panels show; null = everything. */
  madeFor: MadeForId | null;
  setMadeFor: (id: MadeForId | null) => void;
  /** Ask which parts a template goes on (opens the "which parts?" dialog). */
  pickTemplate: (t: DesignTemplate) => void;
  /** Put a template on the chosen parts (all parts when none are given). */
  applyTemplate: (t: DesignTemplate, partIds?: string[]) => void;
  /** Edit, delete, reset and restore templates (the panel shows these only to the template admin). */
  templateAdmin: TemplateAdminActions;
  startTextEdit: () => void;
  /** Edit the selected shape's points and curves (the Direct Selection tool). */
  editPoints: () => void;
  /** Crop the selected image layer on the canvas (Enter applies, Escape cancels). */
  startCrop: () => void;
  fields: EditorField[];
  setValues: (v: FieldValues) => void;
  resetValues: () => void;
  uploads: string[];
  /** Width ÷ height of the selected panel at the reference size (to make true circles). */
  refAspect: number;
  outside: boolean;
  selectLayer: (layerId: string) => void;
  /** Every selected layer, the main one first. */
  selectedIds: string[];
  /** Add a layer to the selection, or take it out. */
  toggleLayer: (layerId: string) => void;
  /** Move layers just in front of (above) or behind another, keeping their own order. */
  moveLayers: (ids: string[], targetId: string, inFront: boolean) => void;
  /** Group the selected layers (Ctrl+G) / ungroup the selection's groups (Ctrl+Shift+G). */
  group: () => void;
  ungroup: () => void;
  /** Clip the selected layers to the layer below, or release them (Ctrl+Alt+G). */
  toggleClip: () => void;
  /** Merge the selected layers into one, or the selected layer down into the one below (Ctrl+E). */
  merge: () => void;
  /** Take the eraser strokes off the selected layers. */
  clearErase: () => void;
  /** Select every layer of a group. */
  selectGroup: (groupId: string) => void;
  /** Open the right-click menu at a screen point (for the current selection). */
  openMenu: (x: number, y: number) => void;
  /** Line the selected layers up with an edge or the middle of their part. */
  align: (where: "left" | "center" | "right" | "top" | "middle" | "bottom") => void;
  /** Hide the selected layers, or show them when they are all hidden. */
  toggleHidden: () => void;
  /** The garment's parts, in canvas order (Front, Back, sleeves…). */
  parts: { id: string; name: string }[];
  /** Make a part the current one (its layers show in the Layers panel). */
  selectPart: (partId: string) => void;
  /** Show or hide the Layers panel on the right (F7). */
  toggleLayers: () => void;
  /** Rename a group, or hide, lock or fold it. */
  patchGroup: (groupId: string, patch: Partial<Omit<LayerGroup, "id">>) => void;
  patchLayer: (layerId: string, patch: Partial<DesignLayer>) => void;
  /** Adds the player name or number to the selected part, creating the layout field first if it has none. */
  addPlayerField: (kind: "name" | "number", into?: "new" | "selected") => Promise<void>;
  /** Opens "Convert to vector" for a new upload, or for the selected image layer. */
  startVectorize: (mode: "upload" | "selected") => Promise<void>;
  /** The design generator's hooks into the canvas (Generate panel). */
  gen: {
    /** The garment's name ("Round-neck basketball jersey"). */
    garment: string;
    /** The parts a generated design goes on. */
    sides: { front?: string; back?: string };
    /** The design's own colours, most used first (at most 4). */
    palette: string[];
    /** The result kept on the garment (clicked), if any. */
    pinned: string | null;
    /** Show a result on the garment while pointed at (null: stop). Nothing in the design changes. */
    hover: (t: GenTryOn | null) => void;
    /** Keep a result on the garment so the bar above the canvas can apply it. */
    pin: (t: GenTryOn) => void;
    /** Take the try-on off the garment. */
    cancel: () => void;
    /** Put a result on the front and back (or the front only), as one undo step. */
    apply: (t: GenTryOn, where: "both" | "front") => void;
    /** Ask which parts a traced design goes on (the template "which parts?" dialog), then apply it there. */
    choose: (t: GenTryOn) => void;
  };
}

export interface EditorField {
  key: string;
  label: string;
  type: GarmentProfile["attributes"][number]["type"];
  options: string[];
}
