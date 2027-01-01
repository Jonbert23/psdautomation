import { useSyncExternalStore } from "react";
import { errorMessage, MAX_PART_DATA_URL, photoRequest } from "@shared/generator";
import { PHOTO_VIEWS, type ReelPhoto } from "@shared/reelDesign";
import type { Reel } from "@shared/reels";
import { preparePart } from "../studio/extractPrep";
import { api } from "./api";
import { said } from "./reels";
import { lookAtFonts } from "./fontMatch";
import { loadPicture, measureItem, sameFonts, type Measured } from "./reelLettering";

/**
 * "Make the reel" on a photo: reads the photo, makes the flat design, then sends the reel to be made. It runs outside
 * the editor page, so leaving the page doesn't stop it. Every finished piece is kept in the reel's folder at once: a
 * second try starts where the first one stopped and never pays for a piece twice.
 */
export interface PhotoPrep { step: "read" | "design"; text: string; /** 0 to 1 over the two steps. */ at: number; stopping: boolean }

/** Why the last try stopped, and for which photo. Kept here so it is still shown after coming back to the page. */
export interface PhotoFailure { file: string; why: string }

const jobs = new Map<string, PhotoPrep>(), failures = new Map<string, PhotoFailure>(), listeners = new Set<() => void>();
const tell = (id: string, j: PhotoPrep | null) => { if (j) jobs.set(id, j); else jobs.delete(id); listeners.forEach((f) => f()); };
const watch = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); };
export const usePhotoPrep = (id: string): PhotoPrep | undefined => useSyncExternalStore(watch, () => jobs.get(id));
export const usePhotoFailure = (id: string): PhotoFailure | undefined => useSyncExternalStore(watch, () => failures.get(id));
export const clearPhotoFailure = (id: string) => { failures.delete(id); listeners.forEach((f) => f()); };
/** Stops after the piece being made now (it is already paid for, so it is kept). */
export const stopPhotoPrep = (id: string) => { const j = jobs.get(id); if (j) tell(id, { ...j, stopping: true }); };

/** Marked pieces that have no flat design yet. */
export const missingArt = (p: ReelPhoto) => PHOTO_VIEWS.filter((v) => p.crops[v.id] && !p.art[v.id]);
/** Read once by itself; a front marked by hand means the reading didn't work out, so it isn't tried again. */
export const needsReading = (p: ReelPhoto) => !p.read && !p.crops.front;

const photoOf = (r: Reel): ReelPhoto => { if (!r.brief.photo) throw new Error("Add the photo again."); return r.brief.photo; };

/** Finds the front, back, sleeve and every text and logo, then measures the lettering and matches its fonts. */
export async function readReelPhoto(id: string, photo: ReelPhoto, matching?: () => void): Promise<Reel> {
  const img = await loadPicture(await api().reels.picture(id, photo.file)), k = Math.min(1, 1500 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const r = await api().reels.readPhoto(id, c.toDataURL("image/jpeg", 0.9), c.width, c.height), found = photoOf(r);
  matching?.();
  const items: Measured[] = [];
  for (const i of found.items) items.push(i.side !== "left" && i.side !== "right" && found.crops[i.side] ? await measureItem(img, found.crops[i.side]!, i, found.items) : i);
  return api().reels.update(id, { brief: { ...r.brief, photo: { ...found, items: await lookAtFonts(img, found.crops, found.items, items, sameFonts(found.items, items)) } } });
}

/** `garment`: the layout's name. `send`: puts the finished reel in the queue. Never throws: what went wrong is in usePhotoFailure. */
export async function preparePhotoReel(start: Reel, garment: string, send: (r: Reel) => Promise<void>): Promise<void> {
  const id = start.id;
  if (jobs.has(id)) return;
  failures.delete(id);
  const stopped = () => !!jobs.get(id)?.stopping;
  const say = (step: PhotoPrep["step"], text: string, at: number) => tell(id, { step, text, at, stopping: stopped() });
  try {
    let r = start;
    if (needsReading(photoOf(r))) {
      say("read", "Finding the design, texts and logos", 0.03);
      r = await readReelPhoto(id, photoOf(r), () => say("read", "Matching the fonts", 0.18));
    }
    const todo = missingArt(photoOf(r));
    const src = todo.length && !stopped() ? await api().reels.picture(id, photoOf(r).file) : "";
    for (const [n, v] of todo.entries()) {
      if (stopped()) return;
      say("design", `${v.label}, ${n + 1} of ${todo.length}. Each one takes a minute or two`, 0.25 + (0.75 * n) / todo.length);
      const cut = await preparePart(src, photoOf(r).crops[v.id]!, false, MAX_PART_DATA_URL);
      const res = await api().generator.generate(photoRequest({ garment, imageDataUrl: cut.dataUrl, width: cut.width, height: cut.height }));
      if (!res.ok) throw new Error(res.message || errorMessage(res.code));
      const made = res.items[0]?.dataUrl;
      if (!made) throw new Error("The design didn't come back. Try again.");
      r = await api().reels.saveArt(id, v.id, made, { colours: res.analysis?.colours ?? cut.colours.slice(0, 8).map((c) => ({ name: c.hex, hex: c.hex })), style: res.analysis?.style ?? "mixed" });
    }
    if (!stopped()) await send(r);
  } catch (e) { failures.set(id, { file: start.brief.photo?.file ?? "", why: said(e) }); } finally { tell(id, null); }
}
