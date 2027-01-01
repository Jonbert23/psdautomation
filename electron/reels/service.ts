import { app, dialog, type BrowserWindow } from "electron";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { briefProblem, cleanBrief, cleanTags, defaultReelSettings, newBrief, nextSlot, postOn, REEL_STEPS, SOCIAL, SOCIAL_IDS, type Reel, type ReelBrief, type ReelCaption, type ReelHealth, type ReelPost, type ReelSettings, type ReelsPatch, type ReelsState, type SignInPlatform, type SocialPlatform } from "../../shared/reels";
import { cleanPhoto, fontForTemplate, layoutProblem, PHOTO_VIEWS, type PhotoArt, type PhotoView } from "../../shared/reelDesign";
import type { DesignTemplate } from "../../shared/designTemplates";
import type { ImportedLibrary } from "../../shared/importedLibrary";
import type { TemplateEdits } from "../../shared/templateAdmin";
import type { Category, GarmentProfile } from "../../shared/types";
import { hasShortReels, REDIRECT_URI, SocialAccounts } from "./accounts";
import { run } from "./run";
import { goesEarly, unscheduleYouTube, upload } from "./upload";
import { pickFonts, plainCaption, readPhoto, writeCaptions, writeIdeas, writeLines } from "./writer";

/**
 * Reels studio: keeps the reels, runs the engine (promo-reel/auto/make.mjs) one reel at a time, and posts finished
 * reels when they are due. Everything lives in <app data>/reels; the workspace and library are only read.
 */

interface Sources { library: () => ImportedLibrary; edits: () => TemplateEdits; deletedAssets: () => string[]; profiles: () => GarmentProfile[]; categories: () => Category[] }
interface Deps { dir: string; sources: Sources; isAdmin: () => boolean; window: () => BrowserWindow | null; changed: (s: ReelsState) => void; notify: (title: string, body: string) => void }
interface Saved { reels: Reel[]; queue: string[]; posts: ReelPost[]; settings: ReelSettings }

const id = () => randomBytes(6).toString("hex");
const now = () => new Date().toISOString();
/** Templates bigger than this stay out of the recorded gallery, so its page stays quick (the reel's own always goes in). */
const BIG = 900_000, ALL = 60_000_000;

export class ReelsService {
  readonly accounts: SocialAccounts;
  private data: Saved;
  private saveTimer: NodeJS.Timeout | null = null;
  private tellTimer: NodeJS.Timeout | null = null;
  private job: { id: string; stop: AbortController } | null = null;
  private posting = false;
  private closing = false;

  constructor(private d: Deps) {
    this.accounts = new SocialAccounts(d.dir);
    this.data = this.load();
  }

  /* ---------- storage ---------- */
  private get file() { return path.join(this.d.dir, "reels.json"); }
  private load(): Saved {
    const fresh: Saved = { reels: [], queue: [], posts: [], settings: defaultReelSettings() };
    if (!fs.existsSync(this.file)) return fresh;
    let j: Partial<Saved>;
    try { j = JSON.parse(fs.readFileSync(this.file, "utf8")); }
    catch { fs.copyFileSync(this.file, `${this.file}.unreadable-${Date.now()}`); return fresh; }
    const s = j.settings, f = fresh.settings;
    const settings: ReelSettings = { ...f, ...s, defaults: { ...f.defaults, ...s?.defaults }, posting: { ...f.posting, ...s?.posting }, paths: { ...f.paths, ...s?.paths } };
    // Cut off by the app closing: a reel starts again; a post isn't repeated by itself, since it may have gone out.
    const reels = (j.reels ?? []).map((r) => ({ ...r, brief: cleanBrief(r.brief, settings), ...(r.status === "making" ? { status: "queued" as const, step: null, progress: 0 } : {}) }));
    const posts = (j.posts ?? []).map((p) => (p.status === "publishing" ? { ...p, status: "failed" as const, error: "SHUZEE closed during the upload. Look on the platform first; if the video isn't there, press Try again." } : p));
    const queued = reels.filter((r) => r.status === "queued").map((r) => r.id), order = (j.queue ?? []).filter((q) => queued.includes(q));
    return { reels, posts, settings, queue: [...queued.filter((q) => !order.includes(q)), ...order] };
  }
  flush() {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    fs.mkdirSync(this.d.dir, { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data, null, 1));
    fs.renameSync(`${this.file}.tmp`, this.file);
  }
  private touch() {
    this.saveTimer ??= setTimeout(() => { try { this.flush(); } catch (e) { console.error("Reels: not saved", e); } }, 400);
    this.tellTimer ??= setTimeout(() => { this.tellTimer = null; this.d.changed(this.state()); }, 120);
  }
  state(): ReelsState { return { ...this.data, redirectUri: REDIRECT_URI, shortReels: hasShortReels() }; }

  private reel(rid: string): Reel {
    const r = this.data.reels.find((x) => x.id === rid);
    if (!r) throw new Error("That reel doesn't exist anymore.");
    return r;
  }
  private set(rid: string, patch: Partial<Reel>) {
    const r = this.data.reels.find((x) => x.id === rid);
    if (!r) return;
    Object.assign(r, patch, { updated: now() });
    this.touch();
  }
  private log(rid: string, line: string) {
    const r = this.data.reels.find((x) => x.id === rid);
    if (r) this.set(rid, { logs: [...r.logs, `${new Date().toLocaleTimeString("en-GB")}  ${line}`].slice(-120) });
  }
  folder(rid: string) { return path.join(this.d.dir, this.reel(rid).id); }

  /* ---------- reels ---------- */
  create(title: string, brief: unknown): Reel {
    const r: Reel = { id: id(), title: String(title || "New reel").trim().slice(0, 80) || "New reel", brief: brief ? cleanBrief(brief, this.data.settings) : newBrief(this.data.settings), status: "draft", step: null, progress: 0, logs: [], error: null, video: null, captions: [], created: now(), updated: now() };
    r.brief.logos = []; r.brief.photo = null;
    fs.mkdirSync(path.join(this.d.dir, r.id), { recursive: true });
    this.data.reels.unshift(r);
    for (const side of ["left", "right"] as const) this.standardLogo(r, side);
    this.touch();
    return r;
  }
  duplicate(rid: string): Reel {
    const from = this.reel(rid), r = this.create(`${from.title} copy`, from.brief), p = from.brief.photo;
    for (const l of r.brief.logos.splice(0)) fs.rmSync(path.join(this.folder(r.id), l.file), { force: true });
    if (p) { for (const f of [p.file, ...Object.values(p.art).map((a) => a.file)]) if (fs.existsSync(path.join(this.folder(rid), f))) fs.copyFileSync(path.join(this.folder(rid), f), path.join(this.folder(r.id), f)); r.brief.photo = structuredClone(p); }
    for (const l of from.brief.logos) if (fs.existsSync(path.join(this.folder(rid), l.file))) { fs.copyFileSync(path.join(this.folder(rid), l.file), path.join(this.folder(r.id), l.file)); r.brief.logos.push({ ...l }); }
    return r;
  }
  update(rid: string, patch: { title?: string; brief?: ReelBrief; captions?: ReelCaption[] }): Reel {
    const r = this.reel(rid);
    if (patch.title !== undefined) r.title = String(patch.title).trim().slice(0, 80) || r.title;
    if (patch.brief) {
      if (r.status === "queued" || r.status === "making") throw new Error("This reel is being made. Cancel it first to change it.");
      r.brief = cleanBrief(patch.brief, this.data.settings);
    }
    if (Array.isArray(patch.captions)) r.captions = patch.captions.filter((c) => SOCIAL_IDS.includes(c?.platform)).slice(0, 4).map((c) => ({ platform: c.platform, title: String(c.title ?? "").slice(0, 100), caption: String(c.caption ?? "").slice(0, 5000), hashtags: cleanTags(c.hashtags) }));
    this.set(rid, {});
    return r;
  }
  remove(rid: string) {
    const r = this.reel(rid);
    if (r.status === "making") throw new Error("This reel is being made. Cancel it first.");
    if (this.data.posts.some((p) => p.reelId === rid && (p.status === "publishing" || p.status === "scheduled"))) throw new Error("This reel has a post waiting. Cancel the post first.");
    fs.rmSync(this.folder(rid), { recursive: true, force: true });
    this.data.reels = this.data.reels.filter((x) => x.id !== rid);
    this.data.queue = this.data.queue.filter((x) => x !== rid);
    this.data.posts = this.data.posts.filter((p) => p.reelId !== rid);
    this.touch();
  }
  /** The logos of the earlier reels: every reel starts with them. */
  private standardLogo(r: Reel, side: "left" | "right") {
    const name = side === "left" ? "wolf.svg" : "dragon.png", engine = this.engineDir(), src = engine && path.join(engine, "auto/logos", name);
    if (!src || !fs.existsSync(src)) return;
    const file = `logo-${id()}${path.extname(name)}`;
    fs.copyFileSync(src, path.join(this.folder(r.id), file));
    r.brief.logos = [...r.brief.logos.filter((l) => l.side !== side), { file, name, side, standard: true }];
  }
  /** Back to the logo every reel starts with. */
  resetLogo(rid: string, side: "left" | "right"): Reel {
    const r = this.reel(rid);
    if (r.status === "queued" || r.status === "making") throw new Error("This reel is being made. Cancel it first to change it.");
    this.standardLogo(r, side);
    this.set(rid, {});
    return r;
  }
  /** One of the reel's own pictures as a data URL, for the page to measure. */
  picture(rid: string, name: string): string {
    const file = path.join(this.folder(rid), /^(photo|art|logo)-[a-z0-9]+\.(png|jpg|webp|svg)$/.test(name) ? name : "none");
    if (!fs.existsSync(file)) throw new Error("That picture is missing. Add it again.");
    return `data:image/${path.extname(file).slice(1).replace("jpg", "jpeg").replace("svg", "svg+xml")};base64,${fs.readFileSync(file).toString("base64")}`;
  }
  private keep(rid: string, kind: "photo" | "art", dataUrl: unknown): string {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ""));
    if (!m || m[2].length > 40_000_000) throw new Error("That picture couldn't be used. Try a PNG or JPG under 25 MB.");
    const file = `${kind}-${id()}.${m[1].replace("jpeg", "jpg")}`;
    fs.mkdirSync(this.folder(rid), { recursive: true });
    fs.writeFileSync(path.join(this.folder(rid), file), Buffer.from(m[2], "base64"));
    return file;
  }
  addPhoto(rid: string, o: { dataUrl: string; name: string; w: number; h: number }): Reel {
    const b = this.reel(rid).brief;
    return this.update(rid, { brief: { ...b, source: "photo", photo: cleanPhoto({ file: this.keep(rid, "photo", o?.dataUrl), name: o?.name, w: o?.w, h: o?.h }) } });
  }
  async readPhoto(rid: string, jpeg: string, w: number, h: number): Promise<Reel> {
    const p = this.reel(rid).brief.photo, data = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(jpeg ?? ""))?.[1];
    if (!p || !data || !(w > 0 && h > 0)) throw new Error("Add the photo again.");
    const photo = await readPhoto(p, data, { w, h }, this.reel(rid).brief), b = this.reel(rid).brief;
    if (b.photo?.file !== p.file) throw new Error("The photo was changed while it was being read.");
    if (!photo.crops.front) throw new Error("No jersey front was found in this photo. Mark it yourself, or use a clearer photo.");
    return this.update(rid, { brief: { ...b, photo } });
  }
  /** Which of the drawn fonts looks most like the photo's letters, for each block of the picture. */
  async pickFonts(jpeg: string, blocks: { words: string; count: number }[]): Promise<number[][]> {
    const data = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(jpeg ?? ""))?.[1], list = (Array.isArray(blocks) ? blocks : []).slice(0, 8).map((b) => ({ words: String(b?.words ?? "").replace(/[\u0000-\u001f"]+/g, " ").slice(0, 40), count: Math.min(40, Math.max(1, Math.round(Number(b?.count)) || 1)) }));
    return data && list.length ? pickFonts(data, list) : [];
  }
  /** Keeps a flat design the generator made, so making the reel again never pays for it twice. */
  saveArt(rid: string, view: PhotoView, dataUrl: string, about: Pick<PhotoArt, "colours" | "style">): Reel {
    const b = this.reel(rid).brief;
    if (!b.photo || !PHOTO_VIEWS.some((v) => v.id === view)) throw new Error("Add the photo again.");
    return this.update(rid, { brief: { ...b, photo: cleanPhoto({ ...b.photo, art: { ...b.photo.art, [view]: { ...about, file: this.keep(rid, "art", dataUrl) } } }) } });
  }
  async addLogo(rid: string, side: "left" | "right"): Promise<Reel> {
    const r = this.reel(rid), o = { title: "Choose a logo", properties: ["openFile" as const], filters: [{ name: "Picture", extensions: ["svg", "png", "jpg", "jpeg", "webp"] }] }, w = this.d.window();
    const pick = await (w ? dialog.showOpenDialog(w, o) : dialog.showOpenDialog(o));
    if (pick.canceled || !pick.filePaths[0]) return r;
    const src = pick.filePaths[0], ext = path.extname(src).slice(1).toLowerCase().replace("jpeg", "jpg");
    if (!/^(svg|png|jpg|webp)$/.test(ext)) throw new Error("Pick an SVG, PNG, JPG or WEBP picture.");
    if (fs.statSync(src).size > 15_000_000) throw new Error("That picture is over 15 MB. Pick a smaller one.");
    const file = `logo-${id()}.${ext}`;
    fs.mkdirSync(this.folder(rid), { recursive: true });
    fs.copyFileSync(src, path.join(this.folder(rid), file));
    return this.update(rid, { brief: { ...r.brief, logos: [...r.brief.logos.filter((l) => l.side !== side), { file, name: path.basename(src), side }] } });
  }

  /* ---------- making ---------- */
  /** `assets`: library pieces an online template uses, which this computer's own library file doesn't hold. */
  make(rid: string, template: DesignTemplate | null, assets?: Partial<ImportedLibrary> | null): Reel {
    const r = this.reel(rid), why = briefProblem(r.brief), at = path.join(this.folder(rid), "template.json");
    if (why) throw new Error(why);
    if (r.status === "queued" || r.status === "making") return r;
    if (this.data.posts.some((p) => p.reelId === rid && p.status === "publishing")) throw new Error("This reel is being posted right now. Wait until that is done.");
    const photo = r.brief.source === "photo";
    if (photo) {
      const p = r.brief.photo!, gone = [p.file, ...Object.values(p.art).map((a) => a.file)].some((f) => !fs.existsSync(path.join(this.folder(rid), f)));
      if (gone) throw new Error("The photo or its flat design is missing. Add the photo again.");
      fs.rmSync(path.join(this.folder(rid), "assets.json"), { force: true });
    } else if (template) {
      if (template.id !== r.brief.templateId || !Array.isArray(template.colors) || !template.group) throw new Error("The template couldn't be read. Pick it again.");
      fs.mkdirSync(this.folder(rid), { recursive: true });
      fs.writeFileSync(at, JSON.stringify(template));
      fs.writeFileSync(path.join(this.folder(rid), "assets.json"), JSON.stringify(assets ?? {}));
      r.brief.font = fontForTemplate(template);
    } else if (!fs.existsSync(at) || JSON.parse(fs.readFileSync(at, "utf8")).id !== r.brief.templateId) throw new Error("Pick the template again, then make the reel.");
    const p = this.d.sources.profiles().find((x) => x.name === r.brief.layout);
    if (!p) throw new Error(`The layout "${r.brief.layout}" isn't on this computer. Pick another one.`);
    const missing = r.brief.players.find((x) => !p.sizes.some((s) => s.label === x.size));
    if (missing) throw new Error(`${r.brief.layout} has no size ${missing.size}. Pick another size for ${missing.name}.`);
    this.data.queue.push(rid);
    this.set(rid, { status: "queued", step: null, progress: 0, error: null, logs: [] });
    void this.next();
    return r;
  }
  cancel(rid: string) {
    if (this.job?.id === rid) this.job.stop.abort();
    else if (this.data.queue.includes(rid)) {
      this.data.queue = this.data.queue.filter((x) => x !== rid);
      this.set(rid, { status: this.reel(rid).video ? "ready" : "draft" });
    }
  }
  move(rid: string, by: number) {
    const q = this.data.queue, i = q.indexOf(rid), j = i + Math.sign(by);
    if (i < 0 || j < 0 || j >= q.length) return;
    [q[i], q[j]] = [q[j], q[i]];
    this.touch();
  }

  engineDir(): string | null {
    const list = [this.data.settings.paths.engine, path.join(app.getAppPath(), "../promo-reel"), path.join(os.homedir(), "Projects/PSDautomationv2/promo-reel")];
    return list.find((x) => x && fs.existsSync(path.join(x, "auto/make.mjs"))) ?? null;
  }
  private engineEnv(): NodeJS.ProcessEnv {
    const p = this.data.settings.paths;
    return { ...(p.voice ? { REEL_TTS: p.voice } : {}), ...(p.chrome ? { REEL_CHROME: p.chrome } : {}) };
  }

  /** The app's own templates and layouts, as the recorded gallery will show them. */
  private async writeSources(dir: string, brief: ReelBrief) {
    const more = fs.existsSync(path.join(dir, "assets.json")) ? (JSON.parse(fs.readFileSync(path.join(dir, "assets.json"), "utf8")) as Partial<ImportedLibrary>) : {};
    const s = this.d.sources, lib = s.library(), edits = s.edits(), breathe = () => new Promise((r) => setImmediate(r));
    const size = async (x: unknown) => { await breathe(); return JSON.stringify(x); };
    let total = 0;
    const gone = new Set(edits.deleted), saved: string[] = [], templates: string[] = [];
    const fits = (j: string) => j.length <= BIG && total + j.length <= ALL && ((total += j.length), true);
    for (const [k, t] of Object.entries(edits.saved)) { const j = await size(t); if (fits(j)) saved.push(`${JSON.stringify(k)}:${j}`); else gone.add(k); }
    for (const t of lib.templates) { if (gone.has(t.id)) continue; const j = await size(t); if (fits(j)) templates.push(j); }
    const rest = async (list: unknown[]) => { const o: string[] = []; for (const x of list) { const j = await size(x); if (fits(j)) o.push(j); } return o.join(","); };
    const plus = (own: { id: string }[], extra: { id: string }[] | undefined) => rest([...(extra ?? []), ...own.filter((x) => !extra?.some((e) => e.id === x.id))]);
    const out = `{"imports":{"templates":[${templates.join(",")}],"shapes":[${await plus(lib.shapes, more.shapes)}],"patterns":[${await plus(lib.patterns, more.patterns)}],"backgrounds":[${await plus(lib.backgrounds, more.backgrounds)}]},"edits":{"saved":{${saved.join(",")}},"deleted":${JSON.stringify([...gone])}},"deleted":${JSON.stringify(s.deletedAssets())}}`;
    await fs.promises.writeFile(path.join(dir, "library.json"), out);
    const usable = s.profiles().filter((p) => p.presetAssignments.length > 0 && p.presetAssignments.every((a) => a.filePath && fs.existsSync(a.filePath)));
    const mine = usable.find((p) => p.name === brief.layout && !layoutProblem(p));
    if (!mine) throw new Error(`The layout "${brief.layout}" can't be recorded: it ${layoutProblem(s.profiles().find((p) => p.name === brief.layout)!) || "is missing some of its preset files"}.`);
    await fs.promises.writeFile(path.join(dir, "data.json"), JSON.stringify({ profiles: [mine, ...usable.filter((p) => p !== mine)].slice(0, 5), categories: s.categories() }));
  }

  async next(): Promise<void> {
    if (this.closing || this.job || this.data.settings.paused || !this.d.isAdmin()) return;
    const rid = this.data.queue[0];
    if (!rid) return;
    const r = this.data.reels.find((x) => x.id === rid);
    this.data.queue.shift();
    if (!r) return this.next();
    const stop = new AbortController(), dir = this.folder(rid);
    this.job = { id: rid, stop };
    this.set(rid, { status: "making", step: "record", progress: 0, error: null });
    try {
      const engine = this.engineDir();
      if (!engine) throw new Error("The reel engine wasn't found. Set its folder in Settings, under Reels studio.");
      this.log(rid, "Getting the templates ready");
      await this.writeSources(dir, r.brief);
      const b = r.brief, template = b.source === "photo" ? null : JSON.parse(fs.readFileSync(path.join(dir, "template.json"), "utf8"));
      fs.writeFileSync(path.join(dir, "brief.json"), JSON.stringify({ ...b, template, voice: b.voice.on ? b.voice : null }));
      let said: { error?: string; result?: { seconds: number; loudness: number; bytes: number; cover: number; notes: string[] } } = {};
      await run("node", [path.join(engine, "auto/make.mjs"), dir], {
        cwd: engine, env: this.engineEnv(), signal: stop.signal, timeoutMs: 45 * 60_000,
        onLine: (l) => {
          let m: { step?: string; progress?: number; log?: string } & typeof said;
          try { m = JSON.parse(l); } catch { return; }
          if (m.log) this.log(rid, m.log);
          if (m.error) said = m;
          if (m.result) said = m;
          if (m.step && REEL_STEPS.some((s) => s.id === m.step)) this.set(rid, { step: m.step as Reel["step"], progress: Math.min(1, Math.max(0, m.progress ?? 0)) });
        },
      }).catch((e) => { throw said.error && !stop.signal.aborted ? new Error(said.error) : e; });
      if (!said.result || !fs.existsSync(path.join(dir, "reel.mp4"))) throw new Error("The engine finished without a video.");
      const { cover, ...v } = said.result;
      fs.writeFileSync(path.join(dir, "cover.txt"), String(cover));
      this.set(rid, { status: "ready", step: null, progress: 1, video: { ...v, made: now(), brief: structuredClone(r.brief) } });
      this.log(rid, `Ready: ${v.seconds.toFixed(1)} s, ${Math.round(v.bytes / 1e6)} MB`);
      this.d.notify("Reel ready", r.title);
      void this.autoPost(rid);
    } catch (e) {
      const msg = (e as Error).message;
      if (this.closing) return; // it starts again next time
      if (stop.signal.aborted) this.set(rid, { status: r.video ? "ready" : "draft", step: null, progress: 0 });
      else {
        this.set(rid, { status: "failed", step: null, error: /ENOENT/.test(msg) && /spawn/.test(msg) ? "Node.js wasn't found on this computer." : msg.slice(0, 900) });
        this.log(rid, "Stopped with an error");
        this.d.notify("A reel couldn't be made", r.title);
      }
    } finally {
      // The recording is big and quick to make again.
      for (const f of ["library.json", "seed.json", "lines.json", "public", "raw.mp4", "reel.part.mp4", ...(this.data.settings.cleanUp ? ["rec", "recording.json"] : [])]) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
      this.job = null;
      void this.next();
    }
  }

  /* ---------- words ---------- */
  ideas(o: { count: number; note: string; templates: { id: string; name: string; group: string }[] }) {
    return writeIdeas({ count: Math.min(8, Math.max(1, Math.round(Number(o?.count) || 4))), note: String(o?.note ?? ""), templates: Array.isArray(o?.templates) ? o.templates : [], made: this.data.reels.map((r) => r.title) });
  }
  async writeLines(rid: string): Promise<Reel> {
    const w = await writeLines(this.reel(rid)), b = this.reel(rid).brief;
    return this.update(rid, { brief: { ...b, hook: b.hook || w.hook, voice: { ...b.voice, on: true, lines: w.lines } } });
  }
  async writeCaptions(rid: string, platforms: SocialPlatform[]): Promise<Reel> {
    const list = SOCIAL_IDS.filter((p) => platforms.includes(p)), made = await writeCaptions(this.reel(rid), list, this.data.settings.posting.hashtags), r = this.reel(rid);
    return this.update(rid, { captions: [...r.captions.filter((c) => !list.includes(c.platform)), ...made] });
  }

  /* ---------- posting ---------- */
  listAccounts() { return this.accounts.list(this.data.settings.posting); }

  async importShortReels(): Promise<{ ready: SignInPlatform[]; connect: SignInPlatform[] }> {
    const { ready, connect, channel, page } = await this.accounts.importShortReels(), p = this.data.settings.posting;
    this.saveSettings({ posting: { youtubeChannelId: p.youtubeChannelId || channel, facebookPageId: p.facebookPageId || page } });
    return { ready, connect };
  }

  async schedule(rid: string, posts: (ReelCaption & { targetId?: string | null; privacy?: ReelPost["privacy"] })[], at: string | null): Promise<ReelPost[]> {
    const r = this.reel(rid), when = at ? new Date(at) : new Date();
    if (!r.video) throw new Error("Make the video first.");
    if (Number.isNaN(when.getTime())) throw new Error("That date isn't valid.");
    const known = await this.listAccounts(), made: ReelPost[] = [];
    for (const p of posts) {
      const name = SOCIAL[p.platform]?.label, acc = known.find((a) => a.platform === p.platform);
      if (!name || !acc?.connected) throw new Error(`${name ?? "That account"} isn't connected. Connect it in Settings.`);
      if (postOn([...made, ...this.data.posts], rid, p.platform)) throw new Error(`This reel is already on ${name}, or waiting to go there.`);
      if (!p.caption?.trim() || (SOCIAL[p.platform].title && !p.title?.trim())) throw new Error(`Write the ${name} text first.`);
      const target = p.targetId || acc.targetId;
      if (p.targetId && acc.targets.length && !acc.targets.some((t) => t.id === p.targetId)) throw new Error(`Pick the ${name} account again.`);
      made.push({
        id: id(), reelId: rid, platform: p.platform, title: String(p.title ?? "").slice(0, 100), caption: p.caption.slice(0, SOCIAL[p.platform].caption), hashtags: cleanTags(p.hashtags),
        targetId: target, targetName: acc.targets.find((t) => t.id === target)?.name ?? acc.name, privacy: p.platform === "youtube" ? p.privacy ?? this.data.settings.posting.youtubePrivacy : "public",
        at: when.toISOString(), status: "scheduled", url: null, note: null, error: null, liveAt: null, created: now(),
      });
    }
    this.data.posts.unshift(...made);
    this.touch();
    void this.postDue();
    return made;
  }
  async postAction(pid: string, action: "cancel" | "retry") {
    const p = this.data.posts.find((x) => x.id === pid);
    if (!p) throw new Error("That post doesn't exist anymore.");
    if (action === "cancel") {
      if (p.status === "published" && p.liveAt && Date.parse(p.liveAt) > Date.now()) {
        await unscheduleYouTube(p, this.accounts);
        Object.assign(p, { status: "cancelled", liveAt: null, note: "Taken off the schedule. The video stays private on YouTube; delete it there if you don't want it." });
      } else if (p.status === "scheduled") p.status = "cancelled";
      else throw new Error("Only a waiting post can be cancelled.");
    } else {
      if (p.status !== "failed" && p.status !== "cancelled") return;
      if (postOn(this.data.posts, p.reelId, p.platform)) throw new Error(`This reel is already on ${SOCIAL[p.platform].label}, or waiting to go there.`);
      Object.assign(p, { status: "scheduled", at: now(), error: null, note: null, url: null });
    }
    this.touch();
    void this.postDue();
  }

  async postDue(): Promise<void> {
    if (this.posting || !this.d.isAdmin()) return;
    this.posting = true;
    try {
      for (;;) {
        // A new version is being made: its post waits for it, the others go on.
        const busy = new Set(this.data.reels.filter((x) => x.status === "making" || x.status === "queued").map((x) => x.id));
        const p = this.data.posts.filter((x) => x.status === "scheduled" && !busy.has(x.reelId) && (Date.parse(x.at) <= Date.now() || goesEarly(x))).sort((a, b) => a.at.localeCompare(b.at))[0];
        if (!p) break;
        const r = this.data.reels.find((x) => x.id === p.reelId);
        Object.assign(p, { status: "publishing", error: null });
        this.touch();
        try {
          if (!r) throw new Error("The reel was deleted.");
          const dir = this.folder(r.id), file = path.join(dir, "reel.mp4"), cover = path.join(dir, "cover.jpg");
          if (!fs.existsSync(file) || !fs.existsSync(cover)) throw new Error("The video file is missing. Make the reel again.");
          const coverAt = Number(fs.existsSync(path.join(dir, "cover.txt")) ? fs.readFileSync(path.join(dir, "cover.txt"), "utf8") : 0) || 0;
          const u = await upload({ post: { ...p }, file, cover, coverAt, accounts: this.accounts });
          Object.assign(p, { status: "published", url: u.url, note: u.note ?? null, liveAt: u.liveAt ?? null });
          this.d.notify(u.liveAt ? "Reel scheduled on YouTube" : `Posted to ${SOCIAL[p.platform].label}`, r.title);
        } catch (e) {
          const m = (e as Error).message;
          Object.assign(p, { status: "failed", error: (m === "fetch failed" ? "No connection to the platform. Check the internet and try again." : m).slice(0, 700) });
          this.d.notify(`Couldn't post to ${SOCIAL[p.platform].label}`, r?.title ?? "");
        }
        this.touch();
      }
    } finally { this.posting = false; }
  }

  /** Only when the admin picked platforms for it in Settings. */
  private async autoPost(rid: string) {
    const { autoPost, gapHours, hashtags } = this.data.settings.posting, r = this.reel(rid);
    if (!autoPost.length || r.autoPosted) return;
    try {
      const on = (await this.listAccounts()).filter((a) => a.connected && autoPost.includes(a.platform) && !postOn(this.data.posts, rid, a.platform)).map((a) => a.platform);
      if (!on.length) { this.log(rid, "Not posted by itself: none of the chosen accounts is connected."); return; }
      this.set(rid, { autoPosted: true });
      const need = on.filter((p) => !r.captions.some((c) => c.platform === p && c.caption.trim()));
      if (need.length) await this.writeCaptions(rid, need).catch((e) => {
        this.log(rid, `Plain captions used: ${(e as Error).message}`);
        this.update(rid, { captions: [...r.captions.filter((c) => !need.includes(c.platform)), ...need.map((p) => plainCaption(r, p, hashtags))] });
      });
      const at = nextSlot(this.data.posts, on, gapHours);
      await this.schedule(rid, this.reel(rid).captions.filter((c) => on.includes(c.platform)), at);
      this.log(rid, `${at ? `Will be posted ${new Date(at).toLocaleString()}` : "Posting now"}: ${on.map((p) => SOCIAL[p].label).join(", ")}`);
    } catch (e) { this.log(rid, `Not posted by itself: ${(e as Error).message}`); }
  }

  /* ---------- settings and tools ---------- */
  saveSettings(p: ReelsPatch): ReelSettings {
    const s = this.data.settings, d = { ...s.defaults, ...p?.defaults }, o = { ...s.posting, ...p?.posting };
    const b = cleanBrief({ ...newBrief(s), ...d, voice: { on: d.voiceOn, id: d.voiceId, speed: d.voiceSpeed, lines: {} } }, s);
    const where = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 500) : "");
    const paths = { ...s.paths, ...p?.paths };
    this.data.settings = {
      defaults: { layout: b.layout, model: b.model, light: b.light, team: b.team, tagline: b.tagline, players: b.players, closing: b.closing, voiceOn: b.voice.on, voiceId: b.voice.id, voiceSpeed: b.voice.speed, captions: b.captions },
      posting: { youtubeChannelId: where(o.youtubeChannelId), facebookPageId: where(o.facebookPageId), youtubePrivacy: (["public", "unlisted", "private"] as const).find((x) => x === o.youtubePrivacy) ?? "public", hashtags: cleanTags(o.hashtags), autoPost: SOCIAL_IDS.filter((x) => (o.autoPost ?? []).includes(x)), gapHours: Math.min(168, Math.max(0, Number(o.gapHours) || 0)) },
      paths: { engine: where(paths.engine), voice: where(paths.voice), chrome: where(paths.chrome) },
      cleanUp: p?.cleanUp ?? s.cleanUp, paused: p?.paused ?? s.paused,
    };
    this.touch();
    void this.next();
    return this.data.settings;
  }

  async health(): Promise<ReelHealth[]> {
    const engine = this.engineDir(), version = (cmd: string) => run(cmd, ["--version"], { timeoutMs: 20_000 }).then((x) => x.trim().split("\n")[0]).catch(() => "");
    const [node, claude, check] = await Promise.all([version("node"), version("claude"), engine ? run("node", [path.join(engine, "auto/make.mjs"), "--check"], { env: this.engineEnv(), timeoutMs: 40_000 }).then((x) => JSON.parse(x.trim().split("\n").pop()!).check as Record<string, boolean>).catch(() => null) : null]);
    const c = check ?? {};
    return [
      { id: "engine", label: "Reel engine", needed: true, ok: !!engine && !!c.remotion && !!c.app, detail: !engine ? "Not found. Choose the promo-reel folder below." : !check ? "Found, but it didn't answer." : !c.remotion || !c.app ? "Found, but its packages aren't installed." : engine },
      { id: "node", label: "Node.js", needed: true, ok: !!node, detail: node || "Not installed. Get it from nodejs.org." },
      { id: "chrome", label: "Google Chrome", needed: true, ok: !!c.chrome, detail: c.chrome ? "Used to record the app out of sight." : "Not found. Install it, or choose it below." },
      { id: "ffmpeg", label: "ffmpeg", needed: true, ok: !!c.ffmpeg, detail: c.ffmpeg ? "Used for the sound and the checks." : "Not found." },
      { id: "voice", label: "Voice", needed: false, ok: !!c.voice, detail: c.voice ? "Free, runs on this computer." : "Not found. Reels work without it; choose its folder below to use a voice-over." },
      { id: "claude", label: "Claude Code", needed: false, ok: !!claude, detail: claude ? `${claude}. Writes ideas, voice lines and captions with your sign-in.` : "Not found. You can still write everything yourself." },
    ];
  }

  async saveVideo(rid: string): Promise<string | null> {
    const r = this.reel(rid), src = path.join(this.folder(rid), "reel.mp4"), w = this.d.window();
    if (!fs.existsSync(src)) throw new Error("The video file is missing. Make the reel again.");
    const o = { title: "Save the reel", defaultPath: path.join(app.getPath("downloads"), `${r.title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "SHUZEE reel"}.mp4`), filters: [{ name: "Video", extensions: ["mp4"] }] };
    const to = await (w ? dialog.showSaveDialog(w, o) : dialog.showSaveDialog(o));
    if (to.canceled || !to.filePath) return null;
    await fs.promises.copyFile(src, to.filePath);
    return to.filePath;
  }

  /** app-reel://media/<reel>/<file>: the video (with seeking), its cover and the logos. */
  serve(request: Request): Response {
    const none = new Response("Not found", { status: 404 }), [rid, name] = new URL(request.url).pathname.replace(/^\/+/, "").split("/");
    if (!this.d.isAdmin() || !this.data.reels.some((r) => r.id === rid) || !/^(reel\.mp4|cover\.jpg|(?:logo|photo|art)-[a-z0-9]+\.(svg|png|jpg|webp))$/.test(name ?? "")) return none;
    const file = path.join(this.d.dir, rid, name);
    if (!fs.existsSync(file)) return none;
    const size = fs.statSync(file).size, type = { mp4: "video/mp4", jpg: "image/jpeg", png: "image/png", webp: "image/webp", svg: "image/svg+xml" }[name.split(".").pop()!]!;
    const m = /bytes=(\d*)-(\d*)/.exec(request.headers.get("range") ?? "");
    const from = m ? (m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))) : 0, to = m && m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const headers: Record<string, string> = { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": String(to - from + 1), "Cache-Control": "no-cache" };
    if (m) headers["Content-Range"] = `bytes ${from}-${to}/${size}`;
    return new Response(Readable.toWeb(fs.createReadStream(file, { start: from, end: to })) as ReadableStream, { status: m ? 206 : 200, headers });
  }

  start() {
    const tick = () => { void this.next(); void this.postDue(); };
    setTimeout(tick, 8000);
    setInterval(tick, 30_000);
  }
  stop() { this.closing = true; this.job?.stop.abort(); if (this.job) this.set(this.job.id, { status: "queued" }); this.flush(); }
}
