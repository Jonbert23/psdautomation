import { useEffect, useState } from "react";
import { CheckCircle2, Copy, ExternalLink, Loader2, RefreshCw, XCircle } from "lucide-react";
import { cleanTags, REEL_LIGHTS, REEL_MODELS, REEL_VOICES, SIGN_INS, SOCIAL, SOCIAL_IDS, type ReelHealth, type ReelSettings, type ReelsPatch, type SignInPlatform, type SocialAccount } from "@shared/reels";
import { Banner, Skeleton, useFeedback } from "../kit";
import { api } from "../../lib/api";
import { said, sizesOf, useReelLayouts, useReels, useSocialAccounts } from "../../lib/reels";
import { Field, Players, Switch } from "./fields";
import { SocialMark } from "./SocialMark";
import "../../styles/reels.css";

const HELP: Record<SignInPlatform, { name: string; site: string; url: string; id: string; secret: string; config?: string; steps: string[]; note: string }> = {
  youtube: {
    name: "YouTube", site: "Google Cloud", url: "https://console.cloud.google.com/apis/credentials", id: "Client ID", secret: "Client secret",
    steps: ["Make a project and turn on “YouTube Data API v3”.", "On the consent screen choose External and publish it “In production”. Left in testing, every sign-in ends after 7 days.", "Under Credentials, create an OAuth client ID of type “Web application” and add the return address below.", "Paste the client ID and secret here."],
    note: "Google keeps videos from a new, unchecked project private until it has passed their API audit.",
  },
  facebook: {
    name: "Facebook and Instagram", site: "Meta for Developers", url: "https://developers.facebook.com/apps", id: "App ID", secret: "App secret", config: "Configuration ID",
    steps: ["Make a Business app and add “Facebook Login for Business”.", "Add the return address below to its valid redirect addresses.", "Make a configuration with these permissions: pages_show_list, pages_read_engagement, pages_manage_posts, business_management, instagram_basic, instagram_content_publish.", "Paste the app ID, secret and configuration ID here. When you connect, tick both your Page and your Instagram account."],
    note: "Instagram has to be a professional account linked to your Facebook Page.",
  },
  tiktok: {
    name: "TikTok", site: "TikTok for Developers", url: "https://developers.tiktok.com/apps", id: "Client key", secret: "Client secret",
    steps: ["Make an app and add “Login Kit” (Desktop) and “Content Posting API”.", "Allow the scopes user.info.basic and video.upload.", "Add the return address below to Login Kit.", "Paste the client key and secret here."],
    note: "TikTok puts the video in your inbox. You add the text and post it from your phone.",
  },
};

/** Settings, admin only: the shop's social accounts, and how reels are made and posted. */
export function ReelsSettings() {
  const { state, error } = useReels(), social = useSocialAccounts();
  const canCopy = !!state?.shortReels && !!social.accounts?.some((a) => !a.configured);
  if (!state) return <section className="card" id="social"><div className="card-body">{error ? <Banner tone="error">{error}</Banner> : <Skeleton height={80} />}</div></section>;
  return (
    <>
      <section className="card" id="social">
        <div className="card-head">
          <div><h2>Social accounts</h2><p>Where Reels studio can post. You sign in on each platform's own page; SHUZEE never sees your password.</p></div>
          <button type="button" className="btn sm ghost" onClick={() => void social.reload()}><RefreshCw aria-hidden="true" /> Check again</button>
        </div>
        <div className="card-body social-list">
          {social.error ? <Banner tone="error">{social.error}</Banner> : null}
          {canCopy ? <CopySetup reload={social.reload} /> : null}
          {SIGN_INS.map((p) => <Account key={p} p={p} quiet={canCopy} accounts={social.accounts} redirect={state.redirectUri} reload={social.reload} />)}
        </div>
      </section>
      <Posting settings={state.settings} accounts={social.accounts} />
      <Defaults settings={state.settings} />
      <Tools settings={state.settings} />
    </>
  );
}

/** One press instead of three setups, for the owner's Mac where ShortReels Studio is already connected. */
function CopySetup({ reload }: { reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), { toast } = useFeedback();
  async function copy() {
    setBusy(true); setError("");
    try {
      const { ready, connect } = await api().reels.importShortReels(), names = (l: SignInPlatform[]) => l.map((p) => HELP[p].name).join(", ");
      await reload();
      toast([ready.length ? `Copied: ${names(ready)}.` : "", connect.length ? `Press Connect once for ${names(connect)}.` : ""].filter(Boolean).join(" "));
    } catch (e) { setError(said(e)); } finally { setBusy(false); }
  }
  return (
    <div className="social-copy">
      <div><strong>You already set this up in ShortReels Studio</strong><p className="hint">{busy ? "Your Mac is asking for permission. Type your Mac password and choose Allow." : "Copy it here. Your Mac asks for your permission first, and ShortReels keeps working as before."}</p></div>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void copy()}>{busy ? <><Loader2 className="spin" aria-hidden="true" /> Waiting…</> : "Use my ShortReels setup"}</button>
      {error ? <Banner tone="error" onClose={() => setError("")}>{error}</Banner> : null}
    </div>
  );
}

function Account({ p, quiet, accounts, redirect, reload }: { p: SignInPlatform; quiet: boolean; accounts: SocialAccount[] | null; redirect: string; reload: () => Promise<void> }) {
  const h = HELP[p], a = accounts?.find((x) => x.platform === p), ig = p === "facebook" ? accounts?.find((x) => x.platform === "instagram") : undefined;
  const { confirm, toast } = useFeedback();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const [id, setId] = useState(""), [secret, setSecret] = useState(""), [config, setConfig] = useState("");
  async function act(name: string, run: () => Promise<unknown>) { setBusy(name); setError(""); try { await run(); await reload(); } catch (e) { setError(said(e)); } finally { setBusy(""); } }
  const connect = () => act("connect", async () => { const name = await api().reels.connect(p); toast(`${name} is connected.`); });
  const signedIn = !!a && (a.connected || !!a.error);
  return (
    <div className="social-row">
      <div className="social-top">
        <span className="social-icons"><SocialMark platform={p} size={20} />{p === "facebook" ? <SocialMark platform="instagram" size={20} /> : null}</span>
        <div className="social-who"><strong>{h.name}</strong>
          {!a ? <Skeleton width={120} height={12} /> : a.error ? <span className="field-error">{a.error}</span> : a.connected ? <span className="hint">{[a.name, ig?.connected ? ig.name : null].filter(Boolean).join(" and ")}</span> : <span className="hint">{a.configured ? "Ready to connect" : "Needs a one-time setup"}</span>}
          {a?.connected && ig && !ig.connected && ig.error ? <span className="hint">{ig.error}</span> : null}
          {a?.connected && a.expiresAt && a.expiresAt - Date.now() < 14 * 86400e3 ? <span className="hint">This sign-in ends {new Date(a.expiresAt).toLocaleDateString()}. Press Reconnect before then.</span> : null}
        </div>
        {a?.connected && !a.error ? <span className="badge ok">Connected</span> : null}
        {busy === "connect" ? <><span className="hint"><Loader2 className="spin" aria-hidden="true" size={13} /> Finish in your browser…</span><button type="button" className="btn sm" onClick={() => void api().reels.cancelConnect()}>Cancel</button></> : a?.configured ? <button type="button" className={`btn sm${signedIn ? "" : " primary"}`} disabled={!!busy} onClick={() => void connect()}>{p === "youtube" && a.connected && !a.error ? "Add a channel" : signedIn ? "Reconnect" : "Connect"}</button> : null}
        <button type="button" className={`btn sm${a && !a.configured ? (quiet ? "" : " primary") : " ghost"}`} aria-expanded={open} disabled={!a} onClick={() => setOpen(!open)}>{open ? "Close" : a?.configured ? "Setup" : "Set up"}</button>
      </div>
      {error ? <Banner tone="error" onClose={() => setError("")}>{error}</Banner> : null}
      {a && a.targets.length > 1 ? (
        <Field label={p === "youtube" ? "Post to this channel" : "Post to this Page"} id={`target-${p}`}><select id={`target-${p}`} className="select" value={a.targetId ?? ""} onChange={(e) => void act("target", () => api().reels.saveSettings({ posting: p === "youtube" ? { youtubeChannelId: e.target.value } : { facebookPageId: e.target.value } }))}>{a.targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      ) : null}
      {open ? (
        <div className="social-setup">
          <ol>{h.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <p className="hint">{h.note} Already made one for ShortReels Studio? The same details work here.</p>
          <div className="btn-row"><button type="button" className="btn sm" onClick={() => void api().reels.openLink(h.url)}><ExternalLink aria-hidden="true" /> Open {h.site}</button></div>
          <Field label="Return address" id={`uri-${p}`}><div className="path-row"><input id={`uri-${p}`} className="input mono" readOnly value={redirect} /><button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(redirect).then(() => toast("Address copied."))}><Copy aria-hidden="true" /> Copy</button></div></Field>
          <form className="form-grid" onSubmit={(e) => { e.preventDefault(); void act("app", async () => { await api().reels.saveApp(p, id, secret, config); setSecret(""); setOpen(false); toast(`${h.name} is set up. Now press Connect.`); }); }}>
            <Field label={h.id} id={`id-${p}`}><input id={`id-${p}`} className="input mono" autoComplete="off" value={id} onChange={(e) => setId(e.target.value)} placeholder={a?.configured ? "Saved. Type to replace it" : ""} /></Field>
            <Field label={h.secret} id={`secret-${p}`} hint="Kept encrypted on this computer."><input id={`secret-${p}`} className="input mono" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} /></Field>
            {h.config ? <Field label={h.config} id={`config-${p}`}><input id={`config-${p}`} className="input mono" autoComplete="off" value={config} onChange={(e) => setConfig(e.target.value)} /></Field> : null}
            <div className="btn-row span-all"><button type="submit" className="btn primary" disabled={!id.trim() || (!secret.trim() && !a?.configured) || !!busy}>Save</button>
              {signedIn ? <button type="button" className="btn danger" disabled={!!busy} onClick={async () => { if (await confirm({ title: `Disconnect ${h.name}?`, body: "SHUZEE forgets this sign-in. Posts waiting for it will fail until you connect again.", confirmLabel: "Disconnect", danger: true })) void act("off", () => api().reels.disconnect(p, p === "youtube" ? a?.targetId ?? undefined : undefined)); }}>Disconnect{p === "youtube" && a && a.targets.length > 1 ? ` ${a.name}` : ""}</button> : null}</div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

/** Saves one change right away and says so only when it fails. */
function useSave() {
  const [error, setError] = useState("");
  const save = (p: ReelsPatch) => void api().reels.saveSettings(p).then(() => setError(""), (e) => setError(said(e)));
  return { save, node: error ? <Banner tone="error" onClose={() => setError("")}>{error}</Banner> : null };
}
/** A text box that saves when you leave it. */
function Text({ id, value, onSave, ...rest }: { id: string; value: string; onSave: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "id" | "onChange">) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input id={id} className="input" {...rest} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />;
}

function Posting({ settings, accounts }: { settings: ReelSettings; accounts: SocialAccount[] | null }) {
  const { save, node } = useSave(), p = settings.posting, { confirm } = useFeedback();
  return (
    <section className="card" id="reel-posting">
      <div className="card-head"><div><h2>Posting reels</h2><p>What happens when a reel is ready.</p></div></div>
      <div className="card-body reel-fields">{node}
        <div className="field"><span className="field-label">Post by itself to</span>
          <div className="reel-checks">{SOCIAL_IDS.map((x) => <label key={x}><input type="checkbox" checked={p.autoPost.includes(x)} onChange={async (e) => { const on = e.target.checked; if (on && !p.autoPost.length && !(await confirm({ title: "Post finished reels without asking?", body: "Every new reel goes out as soon as it's ready, with text written for it. You won't see it first.", confirmLabel: "Turn on" }))) return; save({ posting: { autoPost: on ? [...p.autoPost, x] : p.autoPost.filter((y) => y !== x) } }); }} /><SocialMark platform={x} size={16} /> {SOCIAL[x].label}</label>)}</div>
          <span className="hint">{p.autoPost.length ? accounts && p.autoPost.some((x) => !accounts.find((a) => a.platform === x)?.connected) ? "Some of these aren't connected yet; they are skipped." : "New reels go out without asking." : "Off. You post each reel yourself."}</span></div>
        <div className="form-grid">
          <Field label="Time between those posts" id="s-gap"><select id="s-gap" className="select" value={p.gapHours} onChange={(e) => save({ posting: { gapHours: Number(e.target.value) } })}>{[...new Set([0, 4, 8, 12, 20, 24, 48, p.gapHours])].sort((a, b) => a - b).map((g) => <option key={g} value={g}>{g ? `At least ${g} hours` : "No wait"}</option>)}</select></Field>
          <Field label="YouTube videos are" id="s-priv"><select id="s-priv" className="select" value={p.youtubePrivacy} onChange={(e) => save({ posting: { youtubePrivacy: e.target.value as ReelSettings["posting"]["youtubePrivacy"] } })}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></Field>
          <div className="span-all"><Field label="Usual hashtags" id="s-tags"><Text id="s-tags" value={p.hashtags.map((h) => `#${h}`).join(" ")} onSave={(v) => save({ posting: { hashtags: cleanTags(v) } })} /></Field></div>
        </div>
      </div>
    </section>
  );
}

function Defaults({ settings }: { settings: ReelSettings }) {
  const { save, node } = useSave(), d = settings.defaults, layouts = useReelLayouts(), [players, setPlayers] = useState(d.players);
  const set = (x: Partial<ReelSettings["defaults"]>) => save({ defaults: x });
  useEffect(() => { const t = window.setTimeout(() => { if (JSON.stringify(players) !== JSON.stringify(d.players) && players.every((p) => p.name.trim() && p.number)) set({ players }); }, 600); return () => window.clearTimeout(t); }, [players]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card" id="reel-defaults">
      <div className="card-head"><div><h2>New reels start with</h2><p>You can still change all of it in each reel.</p></div></div>
      <div className="card-body reel-fields">{node}
        <div className="form-grid">
          <Field label="Layout" id="s-layout"><select id="s-layout" className="select" value={d.layout} onChange={(e) => set({ layout: e.target.value })}>{!layouts?.some((p) => p.name === d.layout) ? <option>{d.layout}</option> : null}{layouts?.map((p) => <option key={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Shirt in 3D" id="s-model"><select id="s-model" className="select" value={d.model} onChange={(e) => set({ model: e.target.value })}>{REEL_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
          <Field label="Team name" id="s-team"><Text id="s-team" value={d.team} maxLength={24} onSave={(team) => set({ team })} /></Field>
          <Field label="Line under it" id="s-tagline"><Text id="s-tagline" value={d.tagline} maxLength={24} onSave={(tagline) => set({ tagline })} /></Field>
          <Field label="Closing line" id="s-closing"><Text id="s-closing" value={d.closing} maxLength={60} onSave={(closing) => set({ closing })} /></Field>
          <Field label="Light on the shirt" id="s-light"><select id="s-light" className="select" value={d.light} onChange={(e) => set({ light: Number(e.target.value) })}>{REEL_LIGHTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
        </div>
        <Players value={players} sizes={sizesOf(layouts?.find((p) => p.name === d.layout))} onChange={setPlayers} />
        <div>
          <Switch label="Voice-over" hint="Speak over the music in new reels." on={d.voiceOn} onChange={(voiceOn) => set({ voiceOn })} />
          <Switch label="Captions" hint="Show the spoken words." on={d.captions} onChange={(captions) => set({ captions })} />
        </div>
        <Field label="Voice" id="s-voice"><select id="s-voice" className="select" value={d.voiceId} onChange={(e) => set({ voiceId: e.target.value })}>{REEL_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></Field>
      </div>
    </section>
  );
}

function Tools({ settings }: { settings: ReelSettings }) {
  const { save, node } = useSave(), p = settings.paths, [health, setHealth] = useState<ReelHealth[] | null>(null), [error, setError] = useState("");
  const check = () => { setHealth(null); setError(""); api().reels.health().then(setHealth, (e) => setError(said(e))); };
  useEffect(check, [p.engine, p.voice, p.chrome]);
  const pick = async (key: keyof typeof p, folder: boolean) => { const f = folder ? await api().dialogs.openFolder() : await api().dialogs.openFile({ title: "Choose Google Chrome" }); if (f) save({ paths: { [key]: f } }); };
  const row = (key: keyof typeof p, label: string, folder: boolean) => <Field label={label} id={`p-${key}`}><div className="path-row"><Text id={`p-${key}`} className="input mono" value={p[key]} placeholder="Found automatically" onSave={(v) => save({ paths: { [key]: v } })} /><button type="button" className="btn" onClick={() => void pick(key, folder)}>Browse…</button></div></Field>;
  return (
    <section className="card" id="reel-tools">
      <div className="card-head"><div><h2>Reel maker on this computer</h2><p>Reels are made here, for free. These are the tools it uses.</p></div><button type="button" className="btn sm ghost" onClick={check}><RefreshCw aria-hidden="true" /> Check again</button></div>
      <div className="card-body reel-fields">{node}{error ? <Banner tone="error">{error}</Banner> : null}
        <ul className="reel-health" aria-busy={!health}>{health ? health.map((h) => <li key={h.id} className={`status-line ${h.ok ? "ok" : h.needed ? "bad" : ""}`}>{h.ok ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" />}<span><strong>{h.label}</strong> <span className="hint">{h.detail}</span></span></li>) : <Skeleton height={110} />}</ul>
        {row("engine", "Reel engine folder", true)}{row("voice", "Voice folder", true)}{row("chrome", "Google Chrome", false)}
        <Switch label="Tidy up after each reel" hint="Deletes the recorded screens, a few hundred MB, and keeps the video. Turn it off to change the voice or ending without recording again." on={settings.cleanUp} onChange={(cleanUp) => save({ cleanUp })} />
      </div>
    </section>
  );
}
