/** DEV ONLY. Reels studio on sample data, for the browser preview (see mockApi.ts). Nothing is made or posted. */
import { cleanBrief, defaultReelSettings, newBrief, type Reel, type ReelLogo, type ReelPost, type ReelsState, type SocialAccount } from "@shared/reels";
import type { PhotoItem } from "@shared/reelDesign";
import { DESIGN_TEMPLATES } from "@shared/designTemplates";
import type { DesktopApi } from "../vite-env";

export function mockReels(needAdmin: () => void, empty: boolean): DesktopApi["reels"] {
  const settings = defaultReelSettings();
  settings.defaults.layout = "Round-neck basketball jersey";
  const iso = (h: number) => new Date(Date.now() + h * 3600e3).toISOString(), subs = new Set<(s: ReelsState) => void>();
  const signedIn = new URLSearchParams(location.search).get("social") !== "none";
  const STANDARD: ReelLogo[] = [{ file: "logo-a1.svg", name: "wolf.svg", side: "left", standard: true }, { file: "logo-b2.png", name: "dragon.png", side: "right", standard: true }];
  const pics = new Map<string, string>();
  const reel = (id: string, title: string, templateName: string, p: Partial<Reel> = {}): Reel => ({ id, title, brief: { ...newBrief(settings), logos: STANDARD, templateId: DESIGN_TEMPLATES.find((t) => t.name === templateName)?.id ?? "", templateName }, status: "draft", step: null, progress: 0, logs: [], error: null, video: null, captions: [], created: iso(-30), updated: iso(-1), ...p });
  const video = { seconds: 45.1, loudness: -14, bytes: 34.5e6, notes: [], made: iso(-2) };
  const reels: Reel[] = empty ? [] : [
    reel("m1", "A whole team in one order", "Royal Crest Chevron", { status: "making", step: "record", progress: 0.55, logs: ["11:20:01  Opening the template gallery", "11:20:40  Typing \"NORTH WOLVES\""] }),
    reel("m2", "Pick a font with attitude", "Crimson Shard Rise", { status: "queued" }),
    reel("m3", "Gold Angle Rush", "Violet Ember Arc", { status: "ready", video, captions: [{ platform: "youtube", title: "From template to print files", caption: "One template, one order, a print file for every player.", hashtags: ["jerseydesign"] }] }),
    reel("m4", "See it before you print it", "Royal Crest Chevron", { status: "failed", error: "Google Chrome isn't installed on this computer." }),
    reel("m5", "Your colours, everywhere", "Crimson Shard Rise"),
  ];
  const posts: ReelPost[] = empty ? [] : [
    { id: "p1", reelId: "m3", platform: "youtube", title: "From template to print files", caption: "x", hashtags: [], targetId: "a", targetName: "Shop channel", privacy: "public", at: iso(5), status: "published", url: "https://youtube.com/shorts/x", note: null, error: null, liveAt: iso(5), created: iso(-1) },
    { id: "p2", reelId: "m3", platform: "tiktok", title: "", caption: "x", hashtags: [], targetId: null, targetName: "shop", privacy: "public", at: iso(-1), status: "failed", url: null, note: null, error: "No connection to the platform. Check the internet and try again.", liveAt: null, created: iso(-1) },
  ];
  const state = (): ReelsState => structuredClone({ reels, queue: reels.filter((r) => r.status === "queued").map((r) => r.id), posts, settings, redirectUri: "http://localhost:53682/callback", shortReels: true });
  const acc = (platform: SocialAccount["platform"], x: Partial<SocialAccount>): SocialAccount => ({ platform, configured: false, connected: false, name: null, avatar: null, targets: [], targetId: null, expiresAt: null, error: null, ...x });
  const accounts: SocialAccount[] = signedIn
    ? [acc("youtube", { configured: true, connected: true, name: "Shop channel", targets: [{ id: "a", name: "Shop channel", avatar: null }, { id: "b", name: "Second channel", avatar: null }], targetId: "a" }), acc("facebook", { configured: true, connected: true, name: "Shop Page", targets: [{ id: "f", name: "Shop Page", avatar: null }], targetId: "f" }), acc("instagram", { configured: true, connected: true, name: "@shop" }), acc("tiktok", { configured: true })]
    : [acc("youtube", {}), acc("facebook", {}), acc("instagram", {}), acc("tiktok", {})];
  const find = (id: string) => { const r = reels.find((x) => x.id === id); if (!r) throw new Error("That reel doesn't exist anymore."); return r; };
  const tell = () => subs.forEach((f) => f(state()));
  const go = <T,>(run: () => T, ms = 80) => new Promise<T>((ok, no) => setTimeout(() => { try { needAdmin(); const v = run(); tell(); ok(structuredClone(v)); } catch (e) { no(e); } }, ms));
  const patch = (id: string, p: Partial<Reel>) => Object.assign(find(id), p, { updated: iso(0) }) as Reel;
  return {
    state: () => go(state),
    create: (title, brief) => go(() => { const r = { ...reel(`n${Date.now()}`, title, ""), brief: { ...(brief ?? newBrief(settings)), logos: STANDARD } }; reels.unshift(r); return r; }),
    duplicate: (id) => go(() => { const r = { ...structuredClone(find(id)), id: `n${Date.now()}`, title: `${find(id).title} copy`, status: "draft" as const, video: null }; reels.unshift(r); return r; }),
    update: (id, p) => go(() => patch(id, { ...(p.title ? { title: p.title } : {}), ...(p.brief ? { brief: cleanBrief(p.brief, settings) } : {}), ...(p.captions ? { captions: p.captions } : {}) })),
    remove: (id) => go(() => { reels.splice(reels.indexOf(find(id)), 1); }),
    addLogo: (id, side) => go(() => { const b = find(id).brief; return patch(id, { brief: { ...b, logos: [...b.logos.filter((l) => l.side !== side), { file: "logo-a1.svg", name: "wolf.svg", side }] } }); }),
    resetLogo: (id, side) => go(() => { const b = find(id).brief; return patch(id, { brief: { ...b, logos: [...b.logos.filter((l) => l.side !== side), STANDARD.find((l) => l.side === side)!] } }); }),
    picture: async (_, file) => pics.get(file) ?? (await fetch(`/mock-reel/${file}`).then((r) => r.blob()).then((b) => new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(b); }))),
    addPhoto: (id, p) => go(() => { pics.set("photo-a1.jpg", p.dataUrl); const b = find(id).brief; return patch(id, { brief: { ...b, source: "photo", photo: { file: "photo-a1.jpg", name: p.name, w: p.w, h: p.h, crops: {}, art: {}, items: [], read: false } } }); }),
    pickFonts: (_, blocks) => go(() => blocks.map(() => [1])),
    readPhoto: (id) => go(() => { const b = find(id).brief, p = b.photo!, item = (o: Partial<PhotoItem>): PhotoItem => ({ id: "i1", role: "text", side: "front", seen: "", text: "", x: 0.2, y: 0.2, w: 0.2, h: 0.05, rotation: 0, color: "#ffffff", font: "Anton", ...o }); return patch(id, { brief: { ...b, photo: { ...p, read: true, crops: { front: { x: Math.round(p.w * 0.13), y: Math.round(p.h * 0.2), w: Math.round(p.w * 0.45), h: Math.round(p.h * 0.76) } }, items: [item({ role: "logo", y: 0.21, w: 0.15, h: 0.08 }), item({ id: "i2", role: "team", seen: "SPORT", y: 0.34, w: 0.4, h: 0.055 })] } } }); }, 900),
    saveArt: (id, view, dataUrl, about) => go(() => { const file = `art-${view}.png`; pics.set(file, dataUrl); const b = find(id).brief; return patch(id, { brief: { ...b, photo: { ...b.photo!, art: { ...b.photo!.art, [view]: { ...about, file } } } } }); }),
    make: (id) => go(() => patch(id, { status: "queued", error: null })),
    cancel: (id) => go(() => { patch(id, { status: find(id).video ? "ready" : "draft", step: null }); }),
    move: () => go(() => undefined),
    ideas: () => go(() => [{ title: "Twelve jerseys, one click", why: "For shops that retype names all night: every player gets a file from one list.", hook: "12 players. 1 click.", templateId: "", team: "RIVER HAWKS", tagline: "BASKETBALL", lines: { gallery: "Start from a template that already looks finished." } }], 700),
    writeLines: (id) => go(() => { const b = find(id).brief; return patch(id, { brief: { ...b, hook: "One kit. One minute.", voice: { ...b.voice, on: true, lines: { gallery: "Every kit starts with a template that already looks finished.", team: "Type the team name.", order: "List the players and press Run." } } } }); }, 700),
    writeCaptions: (id, platforms) => go(() => patch(id, { captions: platforms.map((platform) => ({ platform, title: find(id).title, caption: "From template to print files in one go. Which kit would you make first?", hashtags: ["jerseydesign", "sublimation"] })) }), 700),
    accounts: () => go(() => accounts, 400),
    saveApp: (p) => go(() => { accounts.find((a) => a.platform === p)!.configured = true; }),
    importShortReels: () => go(() => { for (const a of accounts) Object.assign(a, { configured: true }, a.platform === "tiktok" ? {} : { connected: true, name: "Sample account" }); return { ready: ["youtube", "facebook"], connect: ["tiktok"] }; }, 900),
    connect: (p) => go(() => { Object.assign(accounts.find((a) => a.platform === p)!, { connected: true, name: "Sample account" }); return "Sample account"; }, 1500),
    cancelConnect: () => go(() => undefined),
    disconnect: (p) => go(() => { Object.assign(accounts.find((a) => a.platform === p)!, { connected: false, name: null }); }),
    schedule: (id, list, at) => go(() => { const made = list.map((x, i): ReelPost => ({ ...x, id: `q${Date.now()}${i}`, reelId: id, targetId: null, targetName: null, privacy: "public", at: at ?? iso(0), status: at ? "scheduled" : "published", url: null, note: null, error: null, liveAt: null, created: iso(0) })); posts.unshift(...made); return made; }),
    postAction: (id, a) => go(() => { posts.find((p) => p.id === id)!.status = a === "cancel" ? "cancelled" : "scheduled"; }),
    saveSettings: (p) => go(() => { Object.assign(settings.defaults, p.defaults); Object.assign(settings.posting, p.posting); Object.assign(settings.paths, p.paths); if (p.cleanUp !== undefined) settings.cleanUp = p.cleanUp; if (p.paused !== undefined) settings.paused = p.paused; return settings; }),
    health: () => go(() => [
      { id: "engine" as const, label: "Reel engine", ok: true, needed: true, detail: "/Projects/promo-reel" }, { id: "node" as const, label: "Node.js", ok: true, needed: true, detail: "v22.23.4" }, { id: "chrome" as const, label: "Google Chrome", ok: true, needed: true, detail: "Used to record the app out of sight." },
      { id: "ffmpeg" as const, label: "ffmpeg", ok: false, needed: true, detail: "Not found." }, { id: "voice" as const, label: "Voice", ok: true, needed: false, detail: "Free, runs on this computer." }, { id: "claude" as const, label: "Claude Code", ok: false, needed: false, detail: "Not found. You can still write everything yourself." },
    ], 500),
    saveVideo: () => go(() => "C:\\Users\\shop\\Downloads\\Reel.mp4"),
    openLink: () => go(() => undefined),
    showFolder: () => go(() => ""),
    onChanged: (cb) => { subs.add(cb); return () => void subs.delete(cb); },
  };
}
