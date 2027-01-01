import type { DesignTemplate } from "./designTemplates";
import { cleanPhoto, fontForTemplate, logoFor, photoProblem, shirtFor, type ReelPhoto } from "./reelDesign";

/**
 * Reels studio (template admin only): vertical videos of SHUZEE itself, made on this computer by the engine in
 * promo-reel/auto and posted to the shop's own social accounts.
 */

export type ReelStatus = "draft" | "queued" | "making" | "ready" | "failed";
export type ReelStep = "record" | "voice" | "render" | "check";
export const REEL_STEPS: { id: ReelStep; label: string; hint: string; share: number }[] = [
  { id: "record", label: "Record the app", hint: "Plays the steps in the real app and saves every screen", share: 0.45 },
  { id: "voice", label: "Voice-over", hint: "Speaks your lines on this computer", share: 0.03 },
  { id: "render", label: "Build the video", hint: "Puts the Studio, the 3D shirt and the music together", share: 0.47 },
  { id: "check", label: "Sound and checks", hint: "Sets the loudness and looks for black or silent moments", share: 0.05 },
];

/** One spoken line per part of the reel. */
export const REEL_LINES = [
  { id: "gallery", label: "Template gallery", seconds: 9 },
  { id: "photo", label: "Photo to design", seconds: 11 },
  { id: "color", label: "Colour change", seconds: 5 },
  { id: "team", label: "Team name", seconds: 3.5 },
  { id: "font", label: "New font", seconds: 8 },
  { id: "logos", label: "Logos", seconds: 5 },
  { id: "back", label: "Name and number", seconds: 6 },
  { id: "order", label: "Making the order", seconds: 7 },
  { id: "files", label: "Print files", seconds: 2 },
  { id: "end", label: "Ending", seconds: 4 },
] as const;
export type ReelLineId = (typeof REEL_LINES)[number]["id"];

export const REEL_VOICES = [
  { id: "am_liam", label: "Liam, quick and upbeat" },
  { id: "am_puck", label: "Puck, playful" },
  { id: "am_michael", label: "Michael, warm" },
  { id: "am_fenrir", label: "Fenrir, deep" },
  { id: "am_eric", label: "Eric, calm" },
  { id: "am_onyx", label: "Onyx, low" },
  { id: "am_adam", label: "Adam, neutral" },
  { id: "am_echo", label: "Echo, clear" },
] as const;
export const REEL_MODELS = [
  { id: "chinese-collar", label: "Chinese collar" },
  { id: "crew-neck-tee", label: "Round neck" },
  { id: "v-neck-tee", label: "V-neck" },
  { id: "polo", label: "Polo" },
  { id: "raglan-tee", label: "Raglan" },
  { id: "long-sleeve", label: "Long sleeve" },
] as const;
/** How strongly the 3D shirt is lit: pale kits need less, dark kits more. */
export const REEL_LIGHTS = [
  { id: 0.55, label: "Pale kit" },
  { id: 0.72, label: "Normal" },
  { id: 0.95, label: "Dark kit" },
] as const;

export interface ReelPlayer { name: string; number: string; size: string }
/** `standard`: the logo every reel starts with, until another is picked. */
export interface ReelLogo { file: string; name: string; side: "left" | "right"; standard?: boolean }
export interface ReelBrief {
  /** What the design in the reel is made from. */
  source: "template" | "photo";
  photo: ReelPhoto | null;
  templateId: string;
  templateName: string;
  /** The garment layout's name. */
  layout: string;
  model: string;
  light: number;
  team: string;
  tagline: string;
  /** Picked by the app to suit the template; null keeps the template's own. */
  font: string | null;
  color: { from: string; to: string } | null;
  logos: ReelLogo[];
  players: ReelPlayer[];
  orderName: string;
  /** Opening words over the gallery; empty = none. */
  hook: string;
  closing: string;
  voice: { on: boolean; id: string; speed: number; lines: Partial<Record<ReelLineId, string>> };
  captions: boolean;
}

export type SocialPlatform = "youtube" | "facebook" | "instagram" | "tiktok";
export const SOCIAL: Record<SocialPlatform, { label: string; caption: number; title: boolean; cover: boolean }> = {
  youtube: { label: "YouTube", caption: 5000, title: true, cover: true },
  facebook: { label: "Facebook", caption: 2000, title: true, cover: true },
  instagram: { label: "Instagram", caption: 2200, title: false, cover: false },
  tiktok: { label: "TikTok", caption: 2200, title: false, cover: false },
};
export const SOCIAL_IDS = Object.keys(SOCIAL) as SocialPlatform[];
/** Platforms with their own sign-in. Instagram is reached through the Facebook Page it is linked to. */
export type SignInPlatform = Exclude<SocialPlatform, "instagram">;
export const SIGN_INS: SignInPlatform[] = ["youtube", "facebook", "tiktok"];

export interface ReelCaption { platform: SocialPlatform; title: string; caption: string; hashtags: string[] }
export type PostStatus = "scheduled" | "publishing" | "published" | "failed" | "cancelled";
export interface ReelPost extends ReelCaption {
  id: string;
  reelId: string;
  /** The YouTube channel or Facebook Page it goes to. */
  targetId: string | null;
  targetName: string | null;
  privacy: "public" | "unlisted" | "private";
  at: string;
  status: PostStatus;
  url: string | null;
  note: string | null;
  error: string | null;
  /** On YouTube already, private until this time. */
  liveAt: string | null;
  created: string;
}

export interface Reel {
  id: string;
  title: string;
  brief: ReelBrief;
  status: ReelStatus;
  step: ReelStep | null;
  /** 0 to 1 within the step. */
  progress: number;
  logs: string[];
  error: string | null;
  /** The finished video; kept while a new version is being made. */
  video: { seconds: number; loudness: number; bytes: number; notes: string[]; made: string; /** What it was made from, to tell when the brief has changed since. */ brief?: ReelBrief } | null;
  captions: ReelCaption[];
  autoPosted?: boolean;
  created: string;
  updated: string;
}

export interface ReelIdea { title: string; why: string; hook: string; templateId: string; team: string; tagline: string; lines: Partial<Record<ReelLineId, string>> }

export interface ReelSettings {
  /** What a new reel starts with. */
  defaults: { layout: string; model: string; light: number; team: string; tagline: string; players: ReelPlayer[]; closing: string; voiceOn: boolean; voiceId: string; voiceSpeed: number; captions: boolean };
  posting: { youtubeChannelId: string; facebookPageId: string; youtubePrivacy: ReelPost["privacy"]; hashtags: string[]; autoPost: SocialPlatform[]; gapHours: number };
  /** Empty = found automatically. */
  paths: { engine: string; voice: string; chrome: string };
  /** Delete the recorded screens (a few hundred MB) once a reel is finished. */
  cleanUp: boolean;
  /** Stop starting new reels; the one being made finishes. */
  paused: boolean;
}

export interface SocialAccount {
  platform: SocialPlatform;
  /** The developer app's ID and secret are saved. */
  configured: boolean;
  connected: boolean;
  name: string | null;
  avatar: string | null;
  /** YouTube channels or Facebook Pages to choose from. */
  targets: { id: string; name: string; avatar: string | null }[];
  targetId: string | null;
  expiresAt: number | null;
  error: string | null;
}
export interface ReelHealth { id: "engine" | "node" | "chrome" | "ffmpeg" | "voice" | "claude"; label: string; ok: boolean; detail: string; needed: boolean }
export interface ReelsState { reels: Reel[]; queue: string[]; posts: ReelPost[]; settings: ReelSettings; redirectUri: string; /** ShortReels Studio on this Mac has an account setup to copy. */ shortReels: boolean }
export type ReelsPatch = { [K in keyof Omit<ReelSettings, "cleanUp" | "paused">]?: Partial<ReelSettings[K]> } & { cleanUp?: boolean; paused?: boolean };

export const defaultReelSettings = (): ReelSettings => ({
  defaults: {
    layout: "Men R-Neck T-Shirt", model: "chinese-collar", light: 0.72, team: "SHUZEE GFX", tagline: "DESIGNS",
    players: [{ name: "JONBERT", number: "23", size: "L" }, { name: "MARCO", number: "7", size: "M" }, { name: "DIEGO", number: "10", size: "XL" }],
    closing: "See it in 3D before you order", voiceOn: false, voiceId: "am_liam", voiceSpeed: 1.25, captions: true,
  },
  posting: { youtubeChannelId: "", facebookPageId: "", youtubePrivacy: "public", hashtags: ["jerseydesign", "sublimation", "sportswear"], autoPost: [], gapHours: 20 },
  paths: { engine: "", voice: "", chrome: "" },
  cleanUp: true,
  paused: false,
});

export function newBrief(s: ReelSettings, t?: Pick<DesignTemplate, "id" | "name" | "group">): ReelBrief {
  const d = s.defaults;
  return {
    source: "template", photo: null, templateId: t?.id ?? "", templateName: t?.name ?? "", layout: d.layout, model: shirtFor(d.layout, d.model), light: d.light, team: d.team, tagline: d.tagline, font: t ? fontForTemplate(t) : null,
    color: null, logos: [], players: structuredClone(d.players), orderName: "Team order", hook: "", closing: d.closing,
    voice: { on: d.voiceOn, id: d.voiceId, speed: d.voiceSpeed, lines: {} }, captions: d.captions,
  };
}

const text = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").slice(0, max) : fallback);
const hex = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
const oneOf = <T,>(v: unknown, list: readonly T[], fallback: T) => (list.includes(v as T) ? (v as T) : fallback);
const between = (v: unknown, a: number, b: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : fallback);

/** Whatever the page sent, as a brief the engine can trust: right types, sane lengths, plain file names. */
export function cleanBrief(x: unknown, s: ReelSettings): ReelBrief {
  const b = (x && typeof x === "object" ? x : {}) as Partial<ReelBrief>, d = newBrief(s), v = (b.voice ?? {}) as Partial<ReelBrief["voice"]>;
  const from = hex(b.color?.from), to = hex(b.color?.to);
  const lines: ReelBrief["voice"]["lines"] = {};
  for (const l of REEL_LINES) { const t = text(v.lines?.[l.id], 200); if (t.trim()) lines[l.id] = t; }
  return {
    source: b.source === "photo" ? "photo" : "template", photo: cleanPhoto(b.photo),
    templateId: text(b.templateId, 120), templateName: text(b.templateName, 120), layout: text(b.layout, 120, d.layout), model: oneOf(b.model, REEL_MODELS.map((m) => m.id as string), d.model),
    light: between(b.light, 0.4, 1.2, d.light), team: text(b.team, 24, d.team), tagline: text(b.tagline, 24, d.tagline), font: b.font ? text(b.font, 60) : null,
    color: from && to && from !== to ? { from, to } : null,
    logos: (Array.isArray(b.logos) ? b.logos : []).filter((l) => /^logo-[a-z0-9]+\.(svg|png|jpg|webp)$/.test(l?.file ?? "")).slice(0, 2).map((l) => ({ file: l.file, name: text(l.name, 80), side: oneOf(l.side, ["left", "right"] as const, "left"), ...(l.standard === true ? { standard: true } : {}) })),
    players: (Array.isArray(b.players) ? b.players : d.players).slice(0, 3).map((p) => ({ name: text(p?.name, 14).toUpperCase(), number: text(p?.number, 3).replace(/\D/g, ""), size: text(p?.size, 6, "M") })),
    orderName: text(b.orderName, 28, d.orderName), hook: text(b.hook, 60), closing: text(b.closing, 60, d.closing),
    voice: { on: v.on === true, id: oneOf(v.id, REEL_VOICES.map((o) => o.id as string), d.voice.id), speed: between(v.speed, 0.8, 1.6, d.voice.speed), lines },
    captions: b.captions !== false,
  };
}

/** What stops this brief from being made, in plain words; null when it is ready. */
/** What still stops this reel. `start`: only what the maker must give; "Make the reel" reads a photo and makes its design itself. */
export function briefProblem(b: ReelBrief, start = false): string | null {
  const photo = b.source === "photo" && !(start && b.photo) ? photoProblem(b.photo) : null;
  if (photo) return photo;
  if (b.source === "template" && !b.templateId) return "Pick a template first.";
  if (!b.players.length || b.players.some((p) => !p.name.trim() || !p.number)) return "Every player needs a name and a number.";
  if (!b.team.trim()) return "Type a team name.";
  if (!b.orderName.trim()) return "Type an order name.";
  if (b.logos.length === 2 && b.logos[0].side === b.logos[1].side) return "Put the two logos on different sides of the chest.";
  if (b.voice.on && !Object.keys(b.voice.lines).length) return "The voice-over is on but has no lines. Write them or turn it off.";
  return null;
}

/** Parts of the reel this brief will show, so only their lines are asked for. */
export function linesFor(b: ReelBrief) {
  // Before the photo is read, any part can still turn up; the engine leaves out lines of parts that didn't.
  if (b.source === "photo" && !b.photo?.read && !b.photo?.items.length) return REEL_LINES.filter((l) => !["gallery", "font", ...(b.color || b.photo?.paint ? [] : ["color"])].includes(l.id));
  if (b.source === "photo") {
    const items = b.photo?.items ?? [];
    return REEL_LINES.filter((l) => (["gallery", "font"].includes(l.id) ? false : l.id === "color" ? !!(b.color || b.photo?.paint) : l.id === "logos" ? items.some((i) => i.role === "logo" && b.logos.some((x) => x.side === logoFor(i))) : l.id === "team" ? items.some((i) => i.side === "front" && i.role !== "logo") : l.id === "back" ? items.some((i) => i.side === "back" && i.role !== "logo") : true));
  }
  return REEL_LINES.filter((l) => (l.id === "photo" || l.id === "back" ? false : l.id === "color" ? !!b.color : l.id === "font" ? !!b.font : l.id === "logos" ? b.logos.length > 0 : true));
}

/** 0 to 1 over the whole job. */
export function overallProgress(r: Pick<Reel, "status" | "step" | "progress">): number {
  if (r.status === "ready") return 1;
  let sum = 0;
  for (const s of REEL_STEPS) { if (s.id === r.step) return sum + s.share * r.progress; sum += s.share; }
  return 0;
}

const TAKEN: PostStatus[] = ["scheduled", "publishing", "published"];
/** A reel goes to each platform once; failed and cancelled posts don't count. */
export const postOn = (posts: readonly ReelPost[], reelId: string, platform: SocialPlatform) => posts.find((p) => p.reelId === reelId && p.platform === platform && TAKEN.includes(p.status));
/** When the next automatic post may go out, keeping `gapHours` between posts; null = now. */
export function nextSlot(posts: readonly ReelPost[], platforms: readonly SocialPlatform[], gapHours: number, now = Date.now()): string | null {
  const last = Math.max(0, ...posts.filter((p) => platforms.includes(p.platform) && TAKEN.includes(p.status)).map((p) => Date.parse(p.at)));
  const at = last + gapHours * 3_600_000;
  return gapHours > 0 && at > now + 60_000 ? new Date(at).toISOString() : null;
}
export const cleanTags = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : String(v ?? "").split(/[\s,]+/)).map((t) => String(t).replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase()).filter(Boolean))].slice(0, 15);
export const postText = (p: Pick<ReelCaption, "caption" | "hashtags">, max = 5000) => {
  const tags = p.hashtags.map((h) => `#${h}`).join(" ");
  return [p.caption.trim().slice(0, Math.max(0, max - tags.length - 2)), tags].filter(Boolean).join("\n\n");
};
