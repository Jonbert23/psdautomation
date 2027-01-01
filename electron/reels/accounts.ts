import { app, safeStorage, shell } from "electron";
import { createDecipheriv, createHash, pbkdf2Sync, randomBytes } from "node:crypto";
import fs from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { SIGN_INS, type SignInPlatform, type SocialAccount } from "../../shared/reels";
import { run } from "./run";

/**
 * Sign-in to the shop's own YouTube, Facebook (with its linked Instagram) and TikTok accounts, straight with each
 * platform. The consent page opens in the browser and comes back to a one-time page on this computer. Developer-app
 * secrets and tokens are encrypted with the system keychain in reels/accounts.vault and never reach the app's pages.
 */

export const REDIRECT_PORT = 53682;
export const REDIRECT_URI = `http://localhost:${REDIRECT_PORT}/callback`;
export const GRAPH = "https://graph.facebook.com/v26.0";

interface Creds { id: string; secret: string; config?: string }
interface Tokens { access: string; refresh?: string; expiresAt?: number; refreshExpiresAt?: number }
interface Channel { name: string; avatar: string | null; tokens: Tokens }
interface Vault { creds: Partial<Record<SignInPlatform, Creds>>; tokens: Partial<Record<SignInPlatform, Tokens>>; youtube: Record<string, Channel> }
export interface FacebookPage { id: string; name: string; access_token: string; picture?: { data?: { url?: string } }; instagram_business_account?: { id: string; username?: string; profile_picture_url?: string } }

/** The answer as JSON, or an error in the platform's own words. */
export async function okJson(res: Response, what: string): Promise<Record<string, any>> {
  const raw = await res.text().catch(() => "");
  let j: Record<string, any> = {};
  try { j = raw ? JSON.parse(raw) : {}; } catch { /* an HTML error page: reported by its status */ }
  const e = j.error;
  if (res.ok && (!e || e.code === "ok")) return j;
  const detail = e?.error_user_msg || e?.message || j.error_description || (typeof e === "string" ? e : "") || j.debug_info?.message || `HTTP ${res.status}`;
  throw new Error(`${what}: ${String(detail).slice(0, 400)}`);
}
/** ShortReels Studio, the owner's other app on this Mac: its accounts file is laid out like ours, with older names. */
const OTHER = "ShortReels Studio";
interface OtherTokens { access: string; refresh?: string; expires_at?: number; refresh_expires_at?: number }
interface OtherVault { creds?: Record<string, Creds | undefined>; tokens?: Record<string, OtherTokens | undefined>; youtube?: Record<string, { name: string; avatar: string | null; tokens: OtherTokens }> }
const otherFile = (name: string) => path.join(app.getPath("appData"), OTHER, name);
export const hasShortReels = () => process.platform === "darwin" && fs.existsSync(otherFile("accounts.vault"));
/** Electron's own format on a Mac: "v10", then AES-128-CBC with a key made from the app's keychain password. */
export function openMacVault(data: Buffer, password: string): string {
  if (data.subarray(0, 3).toString() !== "v10") throw new Error("Unknown format");
  const d = createDecipheriv("aes-128-cbc", pbkdf2Sync(password, "saltysalt", 1003, 16, "sha1"), Buffer.alloc(16, " "));
  return Buffer.concat([d.update(data.subarray(3)), d.final()]).toString("utf8");
}
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
const inSeconds = (s?: number) => (s ? Date.now() + Number(s) * 1000 : undefined);
const sha = (s: string) => createHash("sha256").update(s).digest();
const bearer = (t: string) => ({ headers: { authorization: `Bearer ${t}` } });

export function authorizeUrl(p: SignInPlatform, c: { id: string; config?: string }, state: string, verifier: string): string {
  const q = (o: Record<string, string>) => new URLSearchParams({ redirect_uri: REDIRECT_URI, response_type: "code", state, ...o }).toString();
  if (p === "youtube") return `https://accounts.google.com/o/oauth2/v2/auth?${q({ client_id: c.id, scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl", access_type: "offline", prompt: "consent select_account", code_challenge: sha(verifier).toString("base64url"), code_challenge_method: "S256" })}`;
  // A business-login app keeps its permissions in a saved configuration; others list them here.
  if (p === "facebook") return `https://www.facebook.com/v26.0/dialog/oauth?${q({ client_id: c.id, ...(c.config ? { config_id: c.config } : { scope: "pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish" }) })}`;
  // TikTok's desktop sign-in wants the challenge in hex.
  return `https://www.tiktok.com/v2/auth/authorize/?${q({ client_key: c.id, scope: "user.info.basic,video.upload", code_challenge: sha(verifier).toString("hex"), code_challenge_method: "S256" })}`;
}

async function exchange(p: SignInPlatform, c: Creds, code: string, verifier: string): Promise<Tokens> {
  if (p === "facebook") {
    const short = await okJson(await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: c.id, client_secret: c.secret, redirect_uri: REDIRECT_URI, code })}`), "Facebook sign-in");
    const long = await okJson(await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: c.id, client_secret: c.secret, fb_exchange_token: short.access_token })}`), "Facebook sign-in");
    return { access: long.access_token, expiresAt: inSeconds(long.expires_in) ?? Date.now() + 60 * 86_400_000 };
  }
  const google = p === "youtube";
  const j = await okJson(await fetch(google ? "https://oauth2.googleapis.com/token" : "https://open.tiktokapis.com/v2/oauth/token/", form({ [google ? "client_id" : "client_key"]: c.id, client_secret: c.secret, code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: REDIRECT_URI })), google ? "Google sign-in" : "TikTok sign-in");
  return { access: j.access_token, refresh: j.refresh_token, expiresAt: inSeconds(j.expires_in), refreshExpiresAt: inSeconds(j.refresh_expires_in) };
}

export class SocialAccounts {
  private vault: Vault | null = null;
  private pending: { cancel: (e: Error) => void; closed: Promise<unknown> } | null = null;
  /** Sign-in pages opened in the last 10 minutes: finishing an earlier tab works too. */
  private recent = new Map<string, { platform: SignInPlatform; verifier: string; at: number }>();
  constructor(private dir: string) {}

  private get file() { return path.join(this.dir, "accounts.vault"); }
  private load(): Vault {
    if (this.vault) return this.vault;
    const empty: Vault = { creds: {}, tokens: {}, youtube: {} };
    if (!fs.existsSync(this.file)) return (this.vault = empty);
    try { this.vault = { ...empty, ...JSON.parse(safeStorage.decryptString(fs.readFileSync(this.file))) }; }
    catch { fs.renameSync(this.file, `${this.file}.unreadable-${Date.now()}`); this.vault = empty; }
    return this.vault!;
  }
  private save() {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("This computer's keychain isn't available, so account sign-ins can't be stored safely.");
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, safeStorage.encryptString(JSON.stringify(this.load())), { mode: 0o600 });
    fs.renameSync(`${this.file}.tmp`, this.file);
  }

  saveApp(p: SignInPlatform, id: string, secret: string, config?: string) {
    if (!SIGN_INS.includes(p)) throw new Error("Unknown platform.");
    const v = this.load(), old = v.creds[p];
    id = id.trim(); secret = secret.trim() || (old?.id === id ? old.secret : "");
    if (!id || !secret) throw new Error("Both the app ID and the secret are needed.");
    v.creds[p] = { id, secret, ...(config?.trim() ? { config: config.trim() } : {}) };
    if (old && old.id !== id) this.forget(p); // the sign-in belonged to the other developer app
    this.save();
  }
  /**
   * Copies the setup and sign-ins from ShortReels Studio, which stays as it is. macOS asks the owner before it hands
   * over that app's keychain password. A platform already set up here is left alone. TikTok's sign-in isn't copied:
   * its renewal key can change at each use, so sharing one would sign the other app out.
   */
  async importShortReels(): Promise<{ ready: SignInPlatform[]; connect: SignInPlatform[]; channel: string; page: string }> {
    if (!hasShortReels()) throw new Error("ShortReels Studio has no account setup on this Mac.");
    let password: string;
    try { password = (await run("/usr/bin/security", ["find-generic-password", "-s", `${OTHER} Safe Storage`, "-w"], { timeoutMs: 180_000 })).replace(/\r?\n$/, ""); }
    catch { throw new Error("macOS didn't allow it. Press the button again, type your Mac password and choose Allow."); }
    let from: OtherVault;
    try { from = JSON.parse(openMacVault(fs.readFileSync(otherFile("accounts.vault")), password)); }
    catch { throw new Error("ShortReels Studio's account file couldn't be read. Open ShortReels, check its Accounts page, then try again."); }
    const v = this.load(), ready: SignInPlatform[] = [], connect: SignInPlatform[] = [];
    const tokens = (t: OtherTokens): Tokens => ({ access: t.access, refresh: t.refresh, expiresAt: t.expires_at, refreshExpiresAt: t.refresh_expires_at });
    for (const p of SIGN_INS) {
      const name = p === "facebook" ? "facebook_pages" : p, c = from.creds?.[name];
      if (v.creds[p] || !c?.id || !c.secret) continue;
      v.creds[p] = { id: c.id, secret: c.secret, ...(c.config ? { config: c.config } : {}) };
      const channels = Object.entries(from.youtube ?? {}), t = from.tokens?.[name];
      if (p === "youtube" && channels.length) { for (const [id, ch] of channels) v.youtube[id] = { name: ch.name, avatar: ch.avatar, tokens: tokens(ch.tokens) }; ready.push(p); }
      else if (p === "facebook" && t?.access) { v.tokens.facebook = tokens(t); ready.push(p); }
      else connect.push(p);
    }
    if (!ready.length && !connect.length) throw new Error(SIGN_INS.some((p) => v.creds[p]) ? "Nothing new to copy: SHUZEE already has those accounts." : "No account is set up in ShortReels Studio yet.");
    this.save();
    let s: { youtube_channel_id?: string; facebook_page_id?: string } = {};
    try { s = JSON.parse(fs.readFileSync(otherFile("studio.json"), "utf8")).settings ?? {}; } catch { /* the first channel and Page are used */ }
    return { ready, connect, channel: s.youtube_channel_id ?? "", page: s.facebook_page_id ?? "" };
  }
  private forget(p: SignInPlatform, channel?: string) {
    const v = this.load();
    if (p !== "youtube") delete v.tokens[p];
    else if (channel) delete v.youtube[channel];
    else v.youtube = {};
  }
  disconnect(p: SignInPlatform, channel?: string) { this.forget(p, channel); this.save(); }

  private async fresh(p: SignInPlatform, t: Tokens): Promise<Tokens> {
    if (!t.expiresAt || t.expiresAt - Date.now() > 5 * 60_000) return t;
    const c = this.load().creds[p];
    if (!c || !t.refresh || p === "facebook") {
      if (t.expiresAt > Date.now()) return t;
      throw new Error("The sign-in has ended. Press Reconnect in Settings.");
    }
    const google = p === "youtube";
    const res = await fetch(google ? "https://oauth2.googleapis.com/token" : "https://open.tiktokapis.com/v2/oauth/token/", form({ [google ? "client_id" : "client_key"]: c.id, client_secret: c.secret, refresh_token: t.refresh, grant_type: "refresh_token" }));
    if (google && res.status === 400) throw new Error("Google ended this sign-in. Press Reconnect in Settings. If it happens every 7 days, set your Google Cloud app to \"In production\".");
    const j = await okJson(res, google ? "Google" : "TikTok");
    return { access: j.access_token, refresh: j.refresh_token || t.refresh, expiresAt: inSeconds(j.expires_in), refreshExpiresAt: inSeconds(j.refresh_expires_in) ?? t.refreshExpiresAt };
  }

  /** A working access token, renewed when it is about to end. */
  async token(p: SignInPlatform, channel?: string | null): Promise<string> {
    const v = this.load();
    if (p === "youtube") {
      const id = channel || Object.keys(v.youtube)[0], ch = id ? v.youtube[id] : undefined;
      if (!ch) throw new Error("That YouTube channel isn't connected. Connect it in Settings.");
      const t = await this.fresh(p, ch.tokens);
      if (t !== ch.tokens) { ch.tokens = t; this.save(); }
      return t.access;
    }
    const old = v.tokens[p];
    if (!old) throw new Error(`${p === "facebook" ? "Facebook" : "TikTok"} isn't connected. Connect it in Settings.`);
    const t = await this.fresh(p, old);
    if (t !== old) { v.tokens[p] = t; this.save(); }
    return t.access;
  }

  async pages(): Promise<FacebookPage[]> {
    const t = await this.token("facebook"), ask = (fields: string) => fetch(`${GRAPH}/me/accounts?fields=${fields}&limit=100`, bearer(t));
    const base = "id,name,access_token,picture{url}";
    // Without Instagram permission the longer question is refused; the Pages alone still work.
    const res = await ask(`${base},instagram_business_account{id,username,profile_picture_url}`);
    return ((await okJson(res.ok ? res : await ask(base), "Facebook Pages")).data ?? []) as FacebookPage[];
  }
  async page(id: string | null, strict = false): Promise<FacebookPage> {
    const all = await this.pages(), hit = all.find((p) => p.id === id);
    if (id && !hit && strict) throw new Error("That Facebook Page isn't shared with SHUZEE anymore. Reconnect Facebook and tick it.");
    const p = hit ?? all[0];
    if (!p) throw new Error("Signed in, but no Facebook Page was shared. Reconnect and tick your Page.");
    return p;
  }

  async list(chosen: { youtubeChannelId: string; facebookPageId: string }): Promise<SocialAccount[]> {
    const v = this.load(), said = (e: unknown) => (e as Error).message;
    const base = (platform: SocialAccount["platform"], p: SignInPlatform): SocialAccount => ({ platform, configured: !!v.creds[p], connected: false, name: null, avatar: null, targets: [], targetId: null, expiresAt: null, error: null });
    const yt = base("youtube", "youtube"), channels = Object.entries(v.youtube);
    if (channels.length) {
      const [id, c] = channels.find(([k]) => k === chosen.youtubeChannelId) ?? channels[0];
      Object.assign(yt, { connected: true, name: c.name, avatar: c.avatar, targets: channels.map(([k, x]) => ({ id: k, name: x.name, avatar: x.avatar })), targetId: id, expiresAt: c.tokens.refresh ? null : c.tokens.expiresAt ?? null });
      await this.token("youtube", id).catch((e) => (yt.error = said(e)));
    }
    const fb = base("facebook", "facebook"), ig = base("instagram", "facebook"), tt = base("tiktok", "tiktok");
    const facebook = async () => {
      if (!v.tokens.facebook) return;
      fb.expiresAt = v.tokens.facebook.expiresAt ?? null;
      try {
        const all = await this.pages(), p = all.find((x) => x.id === chosen.facebookPageId) ?? all[0];
        if (!p) { fb.error = "Signed in, but no Facebook Page was shared. Reconnect and tick your Page."; return; }
        Object.assign(fb, { connected: true, name: p.name, avatar: p.picture?.data?.url ?? null, targets: all.map((x) => ({ id: x.id, name: x.name, avatar: x.picture?.data?.url ?? null })), targetId: p.id });
        const i = p.instagram_business_account;
        if (i) Object.assign(ig, { connected: true, name: i.username ? `@${i.username}` : "Instagram", avatar: i.profile_picture_url ?? null, targetId: p.id });
        else ig.error = `No Instagram account is linked to ${p.name}, or Instagram wasn't ticked at sign-in.`;
      } catch (e) { fb.error = said(e); }
    };
    const tiktok = async () => {
      const t = v.tokens.tiktok;
      if (!t) return;
      tt.expiresAt = t.refreshExpiresAt ?? null;
      try {
        const j = await okJson(await fetch("https://open.tiktokapis.com/v2/user/info/?fields=display_name,avatar_url", bearer(await this.token("tiktok"))), "TikTok");
        Object.assign(tt, { connected: true, name: j.data?.user?.display_name ?? "TikTok", avatar: j.data?.user?.avatar_url ?? null });
      } catch (e) { tt.error = said(e); }
    };
    await Promise.all([facebook(), tiktok()]);
    return [yt, fb, ig, tt];
  }

  cancelSignIn() { this.pending?.cancel(new Error("Sign-in cancelled.")); }

  /** Opens the platform's own page and waits for the approval. Returns the account's name. */
  async connect(p: SignInPlatform): Promise<string> {
    const c = this.load().creds[p];
    if (!c) throw new Error("Save the app ID and secret first.");
    if (this.pending) { this.pending.cancel(new Error("Replaced by a new sign-in.")); await this.pending?.closed; }
    const state = randomBytes(18).toString("base64url"), verifier = randomBytes(48).toString("base64url");
    for (const [k, r] of this.recent) if (Date.now() - r.at > 600_000) this.recent.delete(k);
    this.recent.set(state, { platform: p, verifier, at: Date.now() });
    const { code, used } = await this.waitForApproval(p, () => shell.openExternal(authorizeUrl(p, c, state, verifier)));
    const tokens = await exchange(p, c, code, used);
    if (!tokens.access) throw new Error("The platform sent no access. Try again.");
    const v = this.load();
    if (p === "youtube") {
      const j = await okJson(await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", bearer(tokens.access)), "YouTube channel");
      const ch = j.items?.[0];
      if (!ch?.id) throw new Error("This Google account has no YouTube channel. Pick the channel on Google's page.");
      v.youtube[ch.id] = { name: ch.snippet?.title || "YouTube channel", avatar: ch.snippet?.thumbnails?.default?.url ?? null, tokens: { ...tokens, refresh: tokens.refresh ?? v.youtube[ch.id]?.tokens.refresh } };
      this.save();
      return v.youtube[ch.id].name;
    }
    v.tokens[p] = tokens;
    this.save();
    return p === "facebook" ? "Facebook" : "TikTok";
  }

  private waitForApproval(p: SignInPlatform, open: () => Promise<void>): Promise<{ code: string; used: string }> {
    let closed!: () => void;
    const done = new Promise<void>((r) => (closed = r));
    return new Promise((resolve, reject) => {
      const page = (ok: boolean, msg: string) => `<!doctype html><meta charset="utf-8"><title>SHUZEE</title><body style="background:#1c1917;color:#f5f4f1;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;max-width:32rem"><p style="font-size:28px;margin:0 0 8px">${ok ? "Connected" : "Not connected"}</p><p style="opacity:.8">${msg.replace(/[<>&"]/g, "")}</p></div>`;
      const answer = (req: IncomingMessage, res: ServerResponse) => {
        const u = new URL(req.url || "/", REDIRECT_URI);
        if (u.pathname !== "/callback") return void res.writeHead(404).end();
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        const key = u.searchParams.get("state") ?? "", mine = this.recent.get(key), code = u.searchParams.get("code");
        if (!mine || mine.platform !== p) return void res.end(page(false, "This page is from an older sign-in. Close it and press Connect in SHUZEE again."));
        this.recent.delete(key);
        if (!code) {
          const why = u.searchParams.get("error_description") || u.searchParams.get("error") || "The sign-in was cancelled.";
          res.end(page(false, `${why} You can close this tab.`));
          return finish(new Error(why));
        }
        res.end(page(true, "You can close this tab and go back to SHUZEE."));
        finish(null, { code, used: mine.verifier });
      };
      const a = createServer(answer), b = createServer(answer); // "localhost" can mean either address
      const timer = setTimeout(() => finish(new Error("The sign-in timed out after 10 minutes.")), 600_000);
      let over = false;
      const finish = (e: Error | null, ok?: { code: string; used: string }) => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        b.close();
        a.close(() => closed());
        a.closeAllConnections?.();
        if (!a.listening) closed();
        this.pending = null;
        if (e) reject(e); else resolve(ok!);
      };
      b.on("error", () => undefined);
      a.once("error", (e: NodeJS.ErrnoException) => finish(new Error(e.code === "EADDRINUSE" ? "Another app is waiting for a sign-in on this computer (ShortReels Studio, maybe). Close it and try again." : e.message)));
      this.pending = { cancel: (e) => finish(e), closed: done };
      a.listen(REDIRECT_PORT, "127.0.0.1", () => { b.listen(REDIRECT_PORT, "::1"); open().catch((e: Error) => finish(e)); });
    });
  }
}
