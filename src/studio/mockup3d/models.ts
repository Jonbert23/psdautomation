/**
 * 3D shirt models for the Studio's live preview. Each model's meshes carry UV maps pinned to one garment layout's
 * pattern pieces (see desktop/scripts/mockup3d/tee/README.md), so a part's canvas drawn edge to edge lands on the
 * shirt where it sits on the canvas.
 */
export type MeshName = "front_body" | "back_body" | "left_sleeve" | "right_sleeve" | "collar" | "front_neck" | "back_neck" | "left_neck" | "right_neck" | "accent" | "metal" | "buttons" | "stitches";

/** The shirt shared by every model that is only a collar (see scripts/mockup3d/collars/README.md). */
export const SHIRT_BODY = "models/shirt-body.glb";
/** Meshes that take the same artwork as a part's own mesh: a collar file brings the cloth round its neck. */
export const NECK_OF: Partial<Record<MeshName, MeshName>> = { front_body: "front_neck", back_body: "back_neck", left_sleeve: "left_neck", right_sleeve: "right_neck" };

export type ShirtId = "tee" | "raglan" | "long-sleeve";

export interface MockupModel {
  /** Stable id (saved picks and reels use it). */
  id: string;
  /** Which shirt the collar is on, and which collar it is (the same id on every shirt). */
  shirt: ShirtId;
  collar: string;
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
  /** The file holds only the neck; the rest of the shirt comes from this one. */
  body?: string;
  /** This shirt's own cloth round the collar. It replaces the cloth (and the panel) in the collar's file, which were made for the T-shirt. */
  neck?: string;
  /** What the collar's second colour paints (its `accent` mesh), named for the user. */
  second?: "Piping" | "Insert" | "Panel";
  /** The `accent` mesh carries the front's UVs run on past the seam, so it can show a design. */
  panelArt?: boolean;
}

const model = (id: string, label: string, fittedTo: string, fits: RegExp): MockupModel => ({
  id,
  shirt: "tee",
  collar: id,
  label,
  file: `models/${id}.glb`,
  thumb: `models/thumbs/${id}.png`,
  fittedTo,
  fits,
});

/** A collar on the shared shirt body. */
const collar = (id: string, label: string, file = id): MockupModel => ({ ...model(id, label, "Men R-Neck T-Shirt", R_NECK_TEE), file: `models/${file}.glb`, body: SHIRT_BODY });

const LONG_SLEEVE = /long\s?sleeve/i;
const R_NECK_TEE = /^(?!.*raglan)(?:.*\br-?\s?neck\b.*t-?shirt|.*t-?shirt.*\br-?\s?neck\b)/i;

/** Its file is crew-neck.glb: crew-neck-tee.glb is the full shirt the body and every collar are cut from. */
export const CREW_NECK_TEE = collar("crew-neck-tee", "Crew neck", "crew-neck");

const COLLARS: MockupModel[] = [
  CREW_NECK_TEE,
  collar("chinese-collar", "Chinese collar"),
  collar("polo", "Polo"),
  collar("classic-v", "Classic V"),
  { ...collar("crossover-v", "Crossover V"), second: "Piping" },
  { ...collar("v-insert", "V insert"), second: "Insert" },
  { ...collar("angular-v", "Angular V"), second: "Panel", panelArt: true },
  collar("mandarin", "Mandarin"),
  collar("open-polo", "Open polo"),
  collar("v-polo", "V polo"),
  collar("zip-polo", "Zip polo"),
  { ...collar("angular-polo", "Angular polo"), second: "Panel", panelArt: true },
];

/** The same collars on another shirt. The crew neck keeps the shirt's own id, as saved picks know it. */
const onShirt = (shirt: ShirtId, id: string, fittedTo: string, fits: RegExp, longSleeve?: boolean): MockupModel[] =>
  COLLARS.map((c) => ({
    ...c,
    id: c === CREW_NECK_TEE ? id : `${id}+${c.id}`,
    shirt,
    body: `models/${shirt}-body.glb`,
    neck: c.file.replace("models/", `models/necks/${shirt}/`),
    fittedTo,
    fits,
    ...(longSleeve ? { longSleeve } : {}),
  }));

/** Every shirt with every collar. Any design can be shown on any of them, except a short sleeve on the long sleeve. */
export const MODELS: MockupModel[] = [
  ...COLLARS.slice(0, 2),
  model("v-neck-tee", "V-neck", "Men R-Neck T-Shirt", R_NECK_TEE),
  ...COLLARS.slice(2),
  ...onShirt("raglan", "raglan-tee", "Men R-Neck Cupsleeve Raglan T-shirt", /raglan/i),
  ...onShirt("long-sleeve", "long-sleeve", "Women V-Neck Long Sleeve", LONG_SLEEVE, true),
];

export const SHIRTS: { id: ShirtId; label: string }[] = [
  { id: "tee", label: "T-shirt" },
  { id: "raglan", label: "Raglan" },
  { id: "long-sleeve", label: "Long sleeve" },
];

/** The same collar on another shirt; the crew neck where that shirt doesn't have it. */
export function withShirt(from: MockupModel, shirt: ShirtId): MockupModel {
  const own = MODELS.filter((m) => m.shirt === shirt);
  return own.find((m) => m.collar === from.collar) ?? own[0] ?? CREW_NECK_TEE;
}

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

/** Where to load a file under models/ from: next to the page in dev, through the app's own scheme in the built app (file://). */
export function assetUrl(file: string): string {
  if (typeof location !== "undefined" && location.protocol === "file:") return `app-library://model/${file.replace(/^models\//, "")}`;
  return new URL(file, document.baseURI).href;
}

/** Quick picks for the collar: the design's own colours (most used first), always with black and white. */
export function collarSwatches(docColors: readonly string[], max = 8): string[] {
  const basics = ["#000000", "#ffffff"];
  const own = docColors.map((c) => c.toLowerCase()).filter((c) => !basics.includes(c));
  return [...new Set(own)].slice(0, max - basics.length).concat(basics);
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
