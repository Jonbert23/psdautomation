/** Messages between the main process, the Studio editor and the hidden render window. */
import type { Rect } from "./imageMeta";
import type { Design, FieldValues } from "./design";
import type { GarmentProfile } from "./types";

/** A part's PNG preset at one size, measured once in the main process. */
export interface StudioPanel {
  partId: string;
  name: string;
  filePath: string;
  /** Key the render window caches the decoded image under. */
  imageKey: string;
  dataUrl?: string;
  width: number;
  height: number;
  bounds: Rect;
  refBounds: Rect;
  dpi: number;
}

export interface RenderFormats {
  png: boolean;
  jpg: boolean;
  /** Photoshop scale, 0–12. */
  jpgQuality: number;
  psd: boolean;
}

export type RenderTask =
  | { kind: "load"; images: Record<string, string> }
  | { kind: "reset" }
  | {
      kind: "garment";
      profile: GarmentProfile;
      design: Design;
      panels: StudioPanel[];
      values: FieldValues;
      /** Layer image source → cache key. */
      imageKeys: Record<string, string>;
      formats: RenderFormats;
    };

export interface GarmentResult {
  width: number;
  height: number;
  dpi: number;
  png?: Uint8Array;
  jpg?: Uint8Array;
  psd?: Uint8Array;
}
