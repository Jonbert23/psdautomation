/**
 * 3D shirt models for the Studio's live preview. Each model's meshes carry UV maps pinned to one garment layout's
 * pattern pieces (see desktop/scripts/mockup3d/tee/README.md), so a part's canvas drawn edge to edge lands on the
 * shirt where it sits on the canvas.
 */
export type MeshName = "front_body" | "back_body" | "left_sleeve" | "right_sleeve" | "collar";

export interface MockupModel {
  /** Stable id, also the file stem: models/<id>.glb and models/thumbs/<id>.png. */
  id: string;
  /** Short name on the picker. */
  label: string;
  /** Relative to the page, so it works from the dev server and from the built app (file://). */
  file: string;
  /** Picture on the picker (a plain render of the model). */
  thumb: string;
  /** The layout the UV maps were fitted to. */
  fittedTo: string;
  /** Layout names this model fits exactly. */
  fits: RegExp;
  /** Full-length sleeves: a short-sleeve design would be stretched down the arm, so it isn't offered for one. */
  longSleeve?: boolean;
}

const model = (id: string, label: string, fittedTo: string, fits: RegExp): MockupModel => ({
  id,
  label,
  file: `models/${id}.glb`,
  thumb: `models/thumbs/${id}.png`,
  fittedTo,
  fits,
});

const LONG_SLEEVE = /long\s?sleeve/i;
const R_NECK_TEE = /\br-?\s?neck\b.*t-?shirt|t-?shirt.*\br-?\s?neck\b/i;

export const CREW_NECK_TEE = model("crew-neck-tee", "Crew neck", "Men R-Neck T-Shirt", R_NECK_TEE);

/** Every shirt the user can view a design on, in picker order. Any design can be shown on any of them. */
export const MODELS: MockupModel[] = [
  CREW_NECK_TEE,
  model("raglan-tee", "Raglan", "Men R-Neck Cupsleeve Raglan T-shirt", /raglan/i),
  model("chinese-collar", "Chinese collar", "Men R-Neck T-Shirt", R_NECK_TEE),
  { ...model("long-sleeve", "Long sleeve", "Women V-Neck Long Sleeve", LONG_SLEEVE), longSleeve: true },
  model("v-neck-tee", "V-neck", "Men R-Neck T-Shirt", R_NECK_TEE),
  model("polo", "Polo", "Men R-Neck T-Shirt", R_NECK_TEE),
];

/**
 * Why a model can't show this layout's design, or null when it can. A long-sleeve model needs a long-sleeve layout:
 * a short sleeve's artwork would be stretched the length of the arm. Layouts without sleeves keep every model.
 */
export function modelUnavailable(model: MockupModel, layoutName: string, hasSleeves: boolean): string | null {
  if (model.longSleeve && hasSleeves && !LONG_SLEEVE.test(layoutName)) return "Needs a long-sleeve layout";
  return null;
}

/** The model a layout starts on: the first that fits it exactly, else the crew-neck tee. */
export function defaultModelFor(layoutName: string): MockupModel {
  return MODELS.find((m) => m.fits.test(layoutName)) ?? CREW_NECK_TEE;
}

/** Where to load a model from: next to the page in dev, through the app's own scheme in the built app (file://). */
export function modelUrl(model: MockupModel): string {
  return assetUrl(model.file);
}

/** Same as modelUrl, for any file under models/ (thumbnails too). */
export function assetUrl(file: string): string {
  if (typeof location !== "undefined" && location.protocol === "file:") return `app-library://model/${file.replace(/^models\//, "")}`;
  return new URL(file, document.baseURI).href;
}

/** Which mesh a layout part paints, from its name ("Front body", "Left sleeve", ...). */
export function meshForPart(partName: string): MeshName | null {
  const n = partName.toLowerCase();
  if (n.includes("sleeve")) return n.includes("left") ? "left_sleeve" : n.includes("right") ? "right_sleeve" : null;
  if (n.includes("short")) return null;
  if (n.includes("front")) return "front_body";
  if (n.includes("back")) return "back_body";
  return null;
}
