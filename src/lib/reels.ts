import { useEffect, useState } from "react";
import { BACKGROUNDS, PATTERNS, SHAPES } from "@shared/elements";
import { applyTemplate, documentColors, type DesignTemplate } from "@shared/designTemplates";
import { emptyDesign } from "@shared/design";
import type { ImportedLibrary } from "@shared/importedLibrary";
import { templateRefs } from "@shared/libraryCloud";
import type { Reel, ReelPost, ReelsState, SocialAccount } from "@shared/reels";
import type { GarmentProfile } from "@shared/types";
import { prepareTemplate, useCloudLibrary } from "../studio/cloudLibrary";
import { loadImportedLibrary, useLibraryVersion } from "../studio/importedLibrary";
import { templateById } from "../studio/templates";
import { api } from "./api";
import { panelAspects } from "./garmentThumb";

/** The Reels studio's data, kept current while a reel is being made or posted. */
export function useReels(): { state: ReelsState | null; error: string } {
  const [state, setState] = useState<ReelsState | null>(null), [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const off = api().reels.onChanged((s) => alive && setState(s));
    api().reels.state().then((s) => alive && setState(s), (e: Error) => alive && setError(said(e)));
    return () => { alive = false; off(); };
  }, []);
  return { state, error };
}

/** Accounts are asked fresh from the platforms, so this can take a few seconds. */
export function useSocialAccounts() {
  const [accounts, setAccounts] = useState<SocialAccount[] | null>(null), [error, setError] = useState("");
  const load = () => api().reels.accounts().then((a) => { setAccounts(a); setError(""); }, (e: Error) => setError(said(e)));
  useEffect(() => { void load(); }, []);
  return { accounts, error, reload: load };
}

/** Loads the imported and online templates; true once they are in the list, so a missing one is really missing. */
export function useReelLibrary(): boolean {
  const [ready, setReady] = useState(false), cloud = useCloudLibrary();
  useLibraryVersion();
  useEffect(() => { let alive = true; void loadImportedLibrary().then(() => alive && setReady(true)); return () => { alive = false; }; }, []);
  return ready && cloud.loaded;
}

export function useReelLayouts(): GarmentProfile[] | null {
  const [list, setList] = useState<GarmentProfile[] | null>(null);
  useEffect(() => { api().profiles.list().then((p) => setList(p), () => setList([])); }, []);
  return list;
}
export const sizesOf = (p: GarmentProfile | undefined) => (p?.sizes ?? []).filter((s) => s.enabled).sort((a, b) => a.sortOrder - b.sortOrder).map((s) => s.label);

export function useAspectsOf(p: GarmentProfile | undefined) {
  const [aspects, setAspects] = useState<Record<string, number> | undefined>();
  useEffect(() => {
    let alive = true;
    setAspects(undefined);
    if (p) panelAspects(p).then((a) => alive && setAspects(a), () => undefined);
    return () => { alive = false; };
  }, [p?.id, p?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return aspects;
}
/** The colours the template really shows on this layout: the ones the reel can change. */
export function coloursOf(t: DesignTemplate, p: GarmentProfile, aspects?: Record<string, number>): string[] {
  try { return documentColors(applyTemplate(emptyDesign(p, t.name), p, t, undefined, aspects)).slice(0, 10); } catch { return []; }
}

/** Electron puts "Error invoking remote method 'x': Error:" in front of the reason. */
export const said = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+':\s*(?:\w*Error:\s*)?/, "");

/** Sends the reel to be made, with its template complete (online templates are downloaded first). */
export async function makeReel(r: Reel): Promise<void> {
  if (r.brief.source === "photo") return void (await api().reels.make(r.id, null, null));
  const t = templateById(r.brief.templateId);
  if (!t) throw new Error("That template isn't in the library anymore. Pick another one.");
  const { template, problem } = await prepareTemplate(t);
  if (!template) throw new Error(problem ?? "This template isn't ready to use.");
  const ids = new Set(templateRefs(template)), pick = <T extends { id: string }>(list: readonly T[]) => list.filter((x) => ids.has(x.id));
  const assets: Partial<ImportedLibrary> | null = template.cloud ? { shapes: pick(SHAPES), patterns: pick(PATTERNS), backgrounds: pick(BACKGROUNDS) } : null;
  await api().reels.make(r.id, template, assets);
}

const DAY: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
export const when = (iso: string) => new Date(iso).toLocaleString(undefined, DAY);
export const POST_BADGE: Record<ReelPost["status"], [string, string]> = { scheduled: ["Waiting", "active"], publishing: ["Posting", "active"], published: ["Posted", "ok"], failed: ["Failed", "bad"], cancelled: ["Cancelled", ""] };
export const postBadge = (p: ReelPost): [string, string] => (p.status === "published" && p.liveAt && Date.parse(p.liveAt) > Date.now() ? ["Scheduled", "active"] : POST_BADGE[p.status]);
export const mediaUrl = (r: Reel, file: string) => (import.meta.env.DEV && !navigator.userAgent.includes("Electron") ? `/mock-reel/${file}` : `app-reel://media/${r.id}/${file}?v=${encodeURIComponent(r.video?.made ?? "")}`);
