import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Clapperboard, Copy, Download, FolderOpen, ImagePlus, Loader2, PenLine, Send, ShieldAlert, Trash2, X } from "lucide-react";
import { DEFAULT_COLORS } from "@shared/designTemplates";
import { fontForTemplate, layoutProblem, shirtFor } from "@shared/reelDesign";
import { briefProblem, cleanTags, linesFor, overallProgress, postOn, postText, REEL_LIGHTS, REEL_MODELS, REEL_STEPS, REEL_VOICES, SOCIAL, SOCIAL_IDS, type Reel, type ReelBrief, type ReelCaption, type ReelPost, type SocialPlatform } from "@shared/reels";
import { Banner, EmptyState, PageLoading, useFeedback } from "../components/kit";
import { Lock, PhotoDesign, useKit } from "../components/reels/PhotoDesign";
import { Field, Players, Switch } from "../components/reels/fields";
import { ReelTemplatePicker } from "../components/reels/ReelTemplatePicker";
import { SocialMark } from "../components/reels/SocialMark";
import { TemplatePicture } from "../components/home/TemplateShowcase";
import { api } from "../lib/api";
import { fileName } from "../lib/format";
import { coloursOf, makeReel, mediaUrl, said, sizesOf, useAspectsOf, useReelLayouts, useReelLibrary, useReels, useSocialAccounts } from "../lib/reels";
import { clearPhotoFailure, missingArt, needsReading, preparePhotoReel, stopPhotoPrep, usePhotoFailure, usePhotoPrep, type PhotoPrep } from "../lib/reelPhoto";
import { changeOf } from "../lib/photoArt";
import { useTemplates } from "../studio/templates";
import { PostList, ReelBadge } from "./Reels";
import "../styles/reels.css";

type Tab = "design" | "words" | "post";

export function ReelEditorPage() {
  const { id = "" } = useParams(), { canManage, edits } = useTemplates(), { state, error } = useReels(), r = state?.reels.find((x) => x.id === id);
  if (!edits) return <PageLoading label="Loading the reel" />;
  if (!canManage) return <EmptyState icon={ShieldAlert} title="Only the template admin can open Reels studio">Sign in with the admin account to use it.</EmptyState>;
  if (!state) return error ? <Banner tone="error">{error}</Banner> : <PageLoading label="Loading the reel" />;
  if (!r) return <EmptyState icon={Clapperboard} title="This reel was deleted" actions={<Link className="btn" to="/reels">Back to Reels studio</Link>} />;
  return <Editor key={r.id} r={r} posts={state.posts.filter((p) => p.reelId === r.id)} allTags={state.settings.posting.hashtags} usual={state.settings.defaults.model} />;
}

function Editor({ r, posts, allTags, usual }: { r: Reel; posts: ReelPost[]; allTags: string[]; usual: string }) {
  const navigate = useNavigate(), { confirm, toast } = useFeedback(), { list } = useTemplates();
  const [title, setTitle] = useState(r.title), [b, setB] = useState(r.brief), [tab, setTab] = useState<Tab>(r.video ? "post" : "design");
  const [error, setError] = useState(""), [busy, setBusy] = useState(""), [picking, setPicking] = useState(false);
  const loaded = useReelLibrary(), layouts = useReelLayouts(), profile = layouts?.find((p) => p.name === b.layout), aspects = useAspectsOf(profile), sizes = sizesOf(profile);
  const t = list.find((x) => x.id === b.templateId), prep = usePhotoPrep(r.id), locked = !!prep || r.status === "making" || r.status === "queued";
  const colours = useMemo(() => (t && profile ? coloursOf(t, profile, aspects) : []), [t, profile, aspects]);

  /* Saved by itself, half a second after the last change (and before anything that uses it). */
  const draft = useRef<{ title?: string; brief?: ReelBrief } | null>(null), timer = useRef(0);
  async function save() {
    window.clearTimeout(timer.current);
    const d = draft.current;
    draft.current = null;
    if (d) await api().reels.update(r.id, d);
  }
  function later(d: { title?: string; brief?: ReelBrief }) {
    draft.current = { ...draft.current, ...d };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save().catch((e) => setError(said(e))), 500);
  }
  useEffect(() => () => void save().catch(() => undefined), []); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(b);
  const set = (p: Partial<ReelBrief>) => { const next = { ...latest.current, ...p }; latest.current = next; setB(next); later({ brief: next }); };
  async function act(name: string, run: () => Promise<unknown>) {
    setBusy(name); setError("");
    try { await save(); await run(); } catch (e) { setError(said(e)); } finally { setBusy(""); }
  }

  // While the photo is being prepared the fields are locked, so what comes in from there is always the newest.
  const took = useRef(false), stopped = usePhotoFailure(r.id), failure = stopped && stopped.file === b.photo?.file ? stopped : undefined;
  useEffect(() => {
    const take = (p: ReelBrief["photo"]) => { if (p) { latest.current = { ...latest.current, photo: p }; setB(latest.current); } };
    if (prep) { took.current = true; take(r.brief.photo); }
    else if (took.current) { took.current = false; void api().reels.state().then((s) => take(s.reels.find((x) => x.id === r.id)?.brief.photo ?? null), () => undefined); }
  }, [prep, r.brief.photo, r.id]);

  const photo = b.source === "photo", ready = photo || !!t, bad = profile ? layoutProblem(profile) : "";
  const problem = briefProblem(b, true) ?? (bad ? `The layout “${b.layout}” ${bad}. Pick another one, or complete it under Layouts.` : null) ?? (layouts && !profile ? `The layout “${b.layout}” isn't on this computer. Pick another one.` : null), changed = r.video?.brief && JSON.stringify(r.video.brief) !== JSON.stringify(b);
  const make = () => act("make", async () => {
    if (r.video && !(await confirm({ title: "Make this reel again?", body: "The new video replaces the one you have. Save a copy first if you want to keep it.", confirmLabel: "Make again" }))) return;
    if (!photo) return makeReel({ ...r, brief: b });
    await preparePhotoReel({ ...r, brief: latest.current }, profile?.name ?? "jersey", makeReel);
  });
  const kit = useKit(r, photo ? b.photo : null), kitHex = useMemo(() => kit.map((k) => k.hex), [kit]);
  const pieces = photo && b.photo ? missingArt(b.photo).length : 0, first = photo && !!b.photo && needsReading(b.photo);

  return (
    <div className="reel-edit">
      <header className="reel-edit-head">
        <Link to="/reels" className="back-link"><ArrowLeft aria-hidden="true" /> Reels studio</Link>
        <div className="reel-edit-title">
          <input className="reel-title" aria-label="Reel name" value={title} maxLength={80} onChange={(e) => { setTitle(e.target.value); later({ title: e.target.value }); }} />
          <ReelBadge r={r} />
          <button type="button" className="btn sm ghost" onClick={() => void act("copy", async () => { const c = await api().reels.duplicate(r.id); navigate(`/reels/${c.id}`); })}><Copy aria-hidden="true" /> Duplicate</button>
          <button type="button" className="btn sm ghost danger" disabled={r.status === "making" || !!prep} onClick={async () => { if (await confirm({ title: `Delete “${r.title}”?`, body: "The video, its cover and its text are deleted from this computer. Posts already online stay there.", confirmLabel: "Delete reel", danger: true })) void act("delete", async () => { draft.current = null; await api().reels.remove(r.id); navigate("/reels"); }); }}><Trash2 aria-hidden="true" /> Delete</button>
        </div>
      </header>
      {error ? <Banner tone="error" title="That did not work" onClose={() => setError("")}>{error}</Banner> : null}

      {failure && !prep ? <Banner tone="error" title="The reel stopped before it was recorded" onClose={() => clearPhotoFailure(r.id)}>{failure.why}{Object.keys(b.photo?.art ?? {}).length ? " The designs already made are kept, so trying again only makes the rest." : ""}</Banner> : null}

      <div className="reel-edit-cols">
        <div className="reel-form">
          <div className="segmented" role="tablist" aria-label="Reel">
            {([["design", "Design"], ["words", "Words and voice"], ["post", "Post"]] as const).map(([k, l]) => <button key={k} id={`tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls="reel-panel" onClick={() => setTab(k)}>{l}</button>)}
          </div>
          <div id="reel-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {locked && tab !== "post" ? <Banner tone="info">This reel is being made. Cancel it to change something.</Banner> : null}
            {tab === "post" ? <PostTab r={r} posts={posts} tags={allTags} onError={setError} /> : (
              <div className="reel-fields">
                {tab === "design" ? <>
                  <Group title="Start from">
                    <Lock on={locked}><div className="segmented" role="group" aria-label="Start from">{([["template", "A template"], ["photo", "A photo"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={b.source === v} onClick={() => set({ source: v })}>{l}</button>)}</div></Lock>
                    {photo ? <PhotoDesign r={r} b={b} profile={profile} aspects={aspects} set={set} save={save} locked={locked} kit={kit} manual={!!failure && !!b.photo && needsReading(b.photo)} /> : <Lock on={locked}><div className="reel-template">
                      <span className="reel-pick-pic">{t ? <TemplatePicture t={t} profile={profile} aspects={aspects} width={200} height={130} /> : <Clapperboard aria-hidden="true" />}</span>
                      <div><strong>{t?.name ?? (b.templateName || "No template yet")}</strong><span className="hint">{t?.group ?? (b.templateId && !loaded) ? t?.group ?? "Loading…" : "The reel opens it from the gallery."}</span>
                        <button type="button" className="btn sm" onClick={() => setPicking(true)}>{t ? "Change template" : "Pick a template"}</button></div>
                    </div></Lock>}
                    <Lock on={locked}><div className="form-grid">
                      <Field label="Layout" id="r-layout"><select id="r-layout" className="select" value={b.layout} onChange={(e) => { const s = sizesOf(layouts?.find((p) => p.name === e.target.value)); set({ layout: e.target.value, model: shirtFor(e.target.value, usual), players: b.players.map((p) => (s.includes(p.size) ? p : { ...p, size: s[Math.floor(s.length / 2)] ?? p.size })) }); }}>{!profile ? <option value={b.layout}>{b.layout} (not found)</option> : null}{layouts?.map((p) => { const why = layoutProblem(p); return <option key={p.id} value={p.name} disabled={!!why}>{p.name}{why ? ` (${why})` : ""}</option>; })}</select></Field>
                      <Field label="Shirt in 3D" id="r-model"><select id="r-model" className="select" value={b.model} onChange={(e) => set({ model: e.target.value })}>{REEL_MODELS.filter((m) => m.id !== "long-sleeve" || shirtFor(b.layout, usual) === m.id || b.model === m.id).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
                    </div>
                    <div className="field"><span className="field-label">Light on the shirt</span><div className="segmented" role="group" aria-label="Light on the shirt">{REEL_LIGHTS.map((l) => <button key={l.id} type="button" aria-pressed={b.light === l.id} onClick={() => set({ light: l.id })}>{l.label}</button>)}</div></div></Lock>
                  </Group>
                  <Lock on={locked}><Group title={photo ? "Your words and logos" : "Changes shown in the Studio"}>
                    <div className="form-grid">
                      <Field label="Team name" id="r-team" hint={photo ? undefined : "Use a name the template doesn't have yet, so the reel shows it being typed."}><input id="r-team" className="input" value={b.team} maxLength={24} onChange={(e) => set({ team: e.target.value })} /></Field>
                      <Field label="Line under it" id="r-tag"><input id="r-tag" className="input" value={b.tagline} maxLength={24} onChange={(e) => set({ tagline: e.target.value })} /></Field>
                    </div>
                    {!photo && t ? <p className="hint">Font: {fontForTemplate(t)}, chosen to suit this design. Lettering that would be hard to read gets a colour that stands out.</p> : null}
                    {photo && b.photo ? (b.photo.art.front
                      ? <ColourChange key="kit" none="Reading the design's colours…" keep="Keep the photo's colours" colours={kitHex} value={changeOf(b.color, b.photo.paint, kit)} onChange={(color) => set({ color, photo: { ...latest.current.photo!, paint: null } })} />
                      : <MainColour value={b.photo.paint ?? null} onChange={(paint) => set({ color: null, photo: { ...latest.current.photo!, paint } })} />) : null}
                    {photo ? null : <ColourChange keep="Keep the template's colours" none={!t ? "Pick a template to see its colours." : !profile ? "Pick a layout to see its colours." : "Reading the template's colours…"} colours={colours} value={b.color} onChange={(color) => set({ color })} />}
                    <div className="field"><span className="field-label">Logos</span><div className="reel-logos">{(["left", "right"] as const).map((side) => {
                      const l = b.logos.find((x) => x.side === side), name = side === "left" ? "Left logo" : "Right logo";
                      return l ? <div className="reel-logo" key={side}><img src={mediaUrl(r, l.file)} alt="" /><span><strong>{name}</strong><span className="hint">{l.standard ? "Standard logo" : l.name}</span></span><div className="btn-row"><button type="button" className="btn sm" aria-label={`${l.standard ? "Use another logo" : "Change the logo"}: ${name}`} onClick={() => void act("logo", async () => set({ logos: (await api().reels.addLogo(r.id, side)).brief.logos }))}>{l.standard ? "Use mine" : "Change"}</button><button type="button" className="btn sm ghost icon-btn" aria-label={l.standard ? `Leave empty: ${name}` : `Back to the standard logo: ${name}`} title={l.standard ? "Leave this place empty" : "Back to the standard logo"} onClick={() => (l.standard ? set({ logos: b.logos.filter((x) => x !== l) }) : void act("logo", async () => set({ logos: (await api().reels.resetLogo(r.id, side)).brief.logos })))}><X aria-hidden="true" /></button></div></div>
                        : <div className="reel-logo add" key={side}><ImagePlus aria-hidden="true" /><span><strong>{name}</strong><span className="hint">Empty</span></span><div className="btn-row"><button type="button" className="btn sm" aria-label={`Use my logo: ${name}`} onClick={() => void act("logo", async () => set({ logos: (await api().reels.addLogo(r.id, side)).brief.logos }))}>Use mine</button><button type="button" className="btn sm ghost" aria-label={`Use the standard logo: ${name}`} onClick={() => void act("logo", async () => set({ logos: (await api().reels.resetLogo(r.id, side)).brief.logos }))}>Standard</button></div></div>;
                    })}</div></div>
                  </Group>
                  <Group title="The order">
                    <Field label="Order name" id="r-order"><input id="r-order" className="input" value={b.orderName} maxLength={28} onChange={(e) => set({ orderName: e.target.value })} /></Field>
                    <Players value={b.players} sizes={sizes} onChange={(players) => set({ players })} />
                  </Group></Lock>
                </> : <Lock on={locked}>
                  <Group title="Words on screen">
                    <Field label="Opening words" optional id="r-hook" hint="Shown over the first 2.5 seconds."><input id="r-hook" className="input" value={b.hook} maxLength={60} onChange={(e) => set({ hook: e.target.value })} placeholder="Leave empty to show the app right away" /></Field>
                    <Field label="Closing line" id="r-close"><input id="r-close" className="input" value={b.closing} maxLength={60} onChange={(e) => set({ closing: e.target.value })} /></Field>
                  </Group>
                  <Group title="Voice-over">
                    <Switch label="Speak over the music" hint="Without it, the reel has music only." on={b.voice.on} onChange={(on) => set({ voice: { ...b.voice, on } })} />
                    {b.voice.on ? <>
                      <div className="form-grid">
                        <Field label="Voice" id="r-voice"><select id="r-voice" className="select" value={b.voice.id} onChange={(e) => set({ voice: { ...b.voice, id: e.target.value } })}>{REEL_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></Field>
                        <Field label="Speed" id="r-speed"><select id="r-speed" className="select" value={b.voice.speed} onChange={(e) => set({ voice: { ...b.voice, speed: Number(e.target.value) } })}>{[1, 1.1, 1.25, 1.4].concat([1, 1.1, 1.25, 1.4].includes(b.voice.speed) ? [] : [b.voice.speed]).map((s) => <option key={s} value={s}>{s}×</option>)}</select></Field>
                      </div>
                      <Switch label="Captions" hint="Shows the spoken words, for people watching without sound." on={b.captions} onChange={(captions) => set({ captions })} />
                      <div className="btn-row"><button type="button" className="btn sm" disabled={!!busy} onClick={() => void act("lines", async () => { const w = (await api().reels.writeLines(r.id)).brief; set({ hook: latest.current.hook || w.hook, voice: { ...latest.current.voice, on: true, lines: w.voice.lines } }); })}>{busy === "lines" ? <Loader2 className="spin" aria-hidden="true" /> : <PenLine aria-hidden="true" />} {Object.keys(b.voice.lines).length ? "Write them again" : "Write the lines for me"}</button></div>
                      <div className="reel-lines">{linesFor(b).map((l) => { const v = b.voice.lines[l.id] ?? "", words = v.trim() ? v.trim().split(/\s+/).length : 0, long = words / 3.4 > l.seconds; return (
                        <Field key={l.id} label={l.label} id={`l-${l.id}`} hint={long ? `${words} words: this part stays on screen longer to fit them.` : undefined}><textarea id={`l-${l.id}`} className="textarea" rows={4} maxLength={200} value={v} onChange={(e) => set({ voice: { ...b.voice, lines: { ...b.voice.lines, [l.id]: e.target.value } } })} /></Field>); })}</div>
                    </> : null}
                  </Group>
                </Lock>}
              </div>
            )}
          </div>
        </div>

        <aside className="reel-side" aria-label="Video">
          <div className="reel-screen">
            {r.video ? <video key={r.video.made} src={mediaUrl(r, "reel.mp4")} poster={mediaUrl(r, "cover.jpg")} controls playsInline preload="metadata" /> : photo ? (b.photo ? <img src={mediaUrl(r, b.photo.file)} alt="The jersey photo" /> : <span className="hint">Your reel will play here.</span>) : t ? <TemplatePicture t={t} profile={profile} aspects={aspects} width={260} height={260} /> : <span className="hint">Your reel will play here.</span>}
          </div>
          {r.status === "making" ? <Steps r={r} /> : prep ? <PrepSteps r={r} prep={prep} /> : null}
          {r.status === "failed" && r.error && !prep ? <Banner tone="error" title="The reel couldn't be made">{r.error}</Banner> : null}
          {r.video?.notes.length ? <Banner tone="warn">{r.video.notes.join(" ")}</Banner> : null}
          {changed && !locked ? <p className="hint">You changed something since this video was made.</p> : null}
          {prep ? <button type="button" className="btn lg" disabled={prep.stopping} onClick={() => stopPhotoPrep(r.id)}>{prep.stopping ? "Stopping after this step…" : "Cancel"}</button> : locked ? <button type="button" className="btn lg" onClick={() => void act("cancel", () => api().reels.cancel(r.id))}>{r.status === "queued" ? "Take out of the queue" : "Cancel"}</button>
            : <button type="button" className={`btn lg${r.video ? "" : " primary"}`} disabled={!!problem || !!busy || !ready} onClick={() => void make()}>{busy === "make" ? <Loader2 className="spin" aria-hidden="true" /> : <Clapperboard aria-hidden="true" />} {r.video ? "Make again" : "Make the reel"}</button>}
          {!locked && (problem || !ready) ? <p className="hint">{problem ?? (loaded ? "Pick the template again: this one isn't in the library anymore." : "Loading your templates…")}</p> : !locked && (first || pieces) ? <p className="hint">Takes about 6 to 12 minutes. You can keep working. Uses the image generator {first ? "once for each piece found in the photo: front, back and sleeve" : pieces === 1 ? "once" : `${pieces} times`}.</p> : !locked && !r.video ? <p className="hint">Takes about 4 to 6 minutes. You can keep working.</p> : null}
          {r.video ? <div className="btn-row">
            <button type="button" className="btn sm" onClick={() => void act("save", async () => { const p = await api().reels.saveVideo(r.id); if (p) toast(`Saved as ${fileName(p)}.`, { label: "Show", run: () => void api().system.showItem(p) }); })}><Download aria-hidden="true" /> Save video</button>
            <button type="button" className="btn sm ghost" onClick={() => void act("folder", () => api().reels.showFolder(r.id))}><FolderOpen aria-hidden="true" /> Folder</button>
          </div> : null}
          {r.logs.length ? <details className="reel-log"><summary>What happened</summary><pre>{r.logs.join("\n")}</pre></details> : null}
        </aside>
      </div>
      {picking ? <ReelTemplatePicker templates={list} profile={profile} aspects={aspects} value={b.templateId} onClose={() => setPicking(false)} onPick={(x) => { set({ templateId: x.id, templateName: x.name, color: null, font: fontForTemplate(x) }); if (title === "New reel") { setTitle(x.name); later({ title: x.name }); } setPicking(false); }} /> : null}
    </div>
  );
}

/** The photo's own steps, before the reel goes in the queue; then the usual ones. */
function PrepSteps({ r, prep }: { r: Reel; prep: PhotoPrep }) {
  const at = Math.round(prep.at * 100), own = [{ id: "read", label: "Read the photo" }, { id: "design", label: "Make the flat design" }], now = own.findIndex((s) => s.id === prep.step);
  return (
    <div className="reel-steps">
      <div className="progress" role="progressbar" aria-label="Preparing the photo" aria-valuenow={at} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${at}%` }} /></div>
      <ol>{[...own, ...REEL_STEPS.filter((s) => s.id !== "voice" || r.brief.voice.on)].map((s, i) => <li key={s.id} data-state={i < now ? "done" : i === now ? "now" : "next"} aria-current={i === now ? "step" : undefined}>{i < now ? <Check aria-hidden="true" /> : i === now ? <Loader2 className="spin" aria-hidden="true" /> : <i aria-hidden="true" />}<span>{s.label}{i === now ? <span className="hint" role="status">{prep.text}</span> : null}</span></li>)}</ol>
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="reel-group"><h2>{title}</h2>{children}</section>;
function Steps({ r }: { r: Reel }) {
  const now = REEL_STEPS.findIndex((s) => s.id === r.step), at = Math.round(overallProgress(r) * 100);
  return (
    <div className="reel-steps">
      <div className="progress" role="progressbar" aria-label="Making the reel" aria-valuenow={at} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${at}%` }} /></div>
      <ol>{REEL_STEPS.filter((s) => s.id !== "voice" || r.brief.voice.on).map((s) => { const i = REEL_STEPS.indexOf(s); return <li key={s.id} data-state={i < now ? "done" : i === now ? "now" : "next"} aria-current={i === now ? "step" : undefined}>{i < now ? <Check aria-hidden="true" /> : i === now ? <Loader2 className="spin" aria-hidden="true" /> : <i aria-hidden="true" />}<span>{s.label}{i === now ? <span className="hint">{s.hint}</span> : null}</span></li>; })}</ol>
    </div>
  );
}

/** Before the photo is read its colours aren't known: the kit's strongest one is found while the reel is made. */
function MainColour({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="field">
      <span className="field-label">New main colour <span className="optional">(optional)</span></span>
      <div className="reel-swatches one" role="group" aria-label="New main colour"><div>{DEFAULT_COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-pressed={value === c.toLowerCase()} aria-label={c} title={c} onClick={() => onChange(value === c.toLowerCase() ? null : c.toLowerCase())} />)}</div></div>
      {value ? <button type="button" className="link-btn" onClick={() => onChange(null)}>Keep the photo's colours</button> : <span className="hint">The kit's strongest colour changes into this one, on every piece. The reel shows the change.</span>}
    </div>
  );
}
function ColourChange({ none, keep, colours, value, onChange }: { none: string; keep: string; colours: string[]; value: ReelBrief["color"]; onChange: (v: ReelBrief["color"]) => void }) {
  const [from, setFrom] = useState(value?.from ?? "");
  const now = value?.from ?? from;
  return (
    <div className="field">
      <span className="field-label">Colour change <span className="optional">(optional)</span></span>
      {colours.length ? <>
        <div className="reel-swatches" role="group" aria-label="Colour to change"><span className="hint">Change</span><div>{colours.map((c) => <button key={c} type="button" style={{ background: c }} aria-pressed={now === c} aria-label={c} title={c} onClick={() => { setFrom(c); onChange(value && value.to !== c ? { from: c, to: value.to } : null); }} />)}</div></div>
        {now ? <div className="reel-swatches" role="group" aria-label="New colour"><span className="hint">into</span><div>{DEFAULT_COLORS.filter((c) => c.toLowerCase() !== now).map((c) => <button key={c} type="button" style={{ background: c }} aria-pressed={value?.to === c.toLowerCase()} aria-label={c} title={c} onClick={() => onChange({ from: now, to: c.toLowerCase() })} />)}</div></div> : null}
        {now ? <button type="button" className="link-btn" onClick={() => { setFrom(""); onChange(null); }}>{keep}</button> : null}
      </> : <span className="hint">{none}</span>}
    </div>
  );
}

/* ---------- posting ---------- */
/** A date and time for <input type="datetime-local">, in this computer's time. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function PostTab({ r, posts, tags, onError }: { r: Reel; posts: ReelPost[]; tags: string[]; onError: (m: string) => void }) {
  const { accounts, error } = useSocialAccounts(), { toast, confirm } = useFeedback();
  const [caps, setCaps] = useState<ReelCaption[]>(r.captions), [on, setOn] = useState<SocialPlatform[] | null>(null), [open, setOpen] = useState<SocialPlatform>("youtube");
  const [targets, setTargets] = useState<Partial<Record<SocialPlatform, string>>>({}), [at, setAt] = useState(""), [busy, setBusy] = useState("");
  const free = (p: SocialPlatform) => !!accounts?.find((a) => a.platform === p)?.connected && !postOn(posts, r.id, p);
  const picked = (on ?? SOCIAL_IDS).filter(free), cap = (p: SocialPlatform): ReelCaption => caps.find((c) => c.platform === p) ?? { platform: p, title: r.title, caption: "", hashtags: tags };
  const [tagText, setTagText] = useState<Partial<Record<SocialPlatform, string>>>({});
  const pending = useRef<ReelCaption[] | null>(null), timer = useRef(0);
  const flush = async () => { window.clearTimeout(timer.current); const c = pending.current; pending.current = null; if (c) await api().reels.update(r.id, { captions: c }); };
  useEffect(() => () => void flush().catch(() => undefined), []); // eslint-disable-line react-hooks/exhaustive-deps
  function edit(p: SocialPlatform, d: Partial<ReelCaption>) {
    const next = [...caps.filter((c) => c.platform !== p), { ...cap(p), ...d }];
    setCaps(next); pending.current = next;
    window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush().catch((e) => onError(said(e))), 500);
  }
  async function act(name: string, run: () => Promise<unknown>) { setBusy(name); onError(""); try { await flush(); await run(); } catch (e) { onError(said(e)); } finally { setBusy(""); } }
  if (!r.video) return <EmptyState icon={Send} title="Make the reel first" compact>Once it's ready you can write its text here and post it.</EmptyState>;
  const c = cap(open), missing = picked.filter((p) => !cap(p).caption.trim() || (SOCIAL[p].title && !cap(p).title.trim()));
  const names = picked.map((p) => SOCIAL[p].label).join(", ");
  return (
    <div className="reel-fields">
      {error ? <Banner tone="error">{error}</Banner> : null}
      {posts.length ? <Group title="Where it is"><PostList posts={posts} onError={onError} /></Group> : null}
      <Group title="Post to">
        {!accounts ? <p className="hint"><Loader2 className="spin" aria-hidden="true" size={13} /> Checking your accounts…</p> : (
          <div className="reel-targets">{accounts.map((a) => {
            const done = postOn(posts, r.id, a.platform), can = free(a.platform);
            return (
              <div key={a.platform} data-off={!can || undefined}>
                <label><input type="checkbox" checked={picked.includes(a.platform)} disabled={!can} onChange={(e) => setOn(e.target.checked ? [...picked, a.platform] : picked.filter((x) => x !== a.platform))} /><SocialMark platform={a.platform} /><span><strong>{SOCIAL[a.platform].label}</strong><span className="hint">{done ? "Already there or on its way" : a.connected ? a.name : a.error ?? "Not connected"}</span></span></label>
                {can && a.platform !== "instagram" && a.targets.length > 1 ? <select className="select" aria-label={`${SOCIAL[a.platform].label} account`} value={targets[a.platform] ?? a.targetId ?? ""} onChange={(e) => setTargets({ ...targets, [a.platform]: e.target.value })}>{a.targets.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select> : null}
                {!a.connected ? <Link className="btn sm" to="/settings#social">{a.error ? "Fix" : "Connect"}</Link> : null}
              </div>);
          })}</div>)}
      </Group>
      <Group title="Text">
        <div className="btn-row">
          <div className="segmented" role="group" aria-label="Text for">{SOCIAL_IDS.map((p) => <button key={p} type="button" aria-pressed={open === p} onClick={() => setOpen(p)}>{SOCIAL[p].label}</button>)}</div>
          <button type="button" className="btn sm" disabled={!!busy} onClick={() => void act("write", async () => { const x = await api().reels.writeCaptions(r.id, SOCIAL_IDS); setCaps(x.captions); setTagText({}); })}>{busy === "write" ? <Loader2 className="spin" aria-hidden="true" /> : <PenLine aria-hidden="true" />} Write all four for me</button>
        </div>
        {SOCIAL[open].title ? <Field label="Title" id="p-title"><input id="p-title" className="input" maxLength={100} value={c.title} onChange={(e) => edit(open, { title: e.target.value })} /></Field> : null}
        <Field label="Caption" id="p-cap"><textarea id="p-cap" className="textarea" rows={5} maxLength={SOCIAL[open].caption} value={c.caption} onChange={(e) => edit(open, { caption: e.target.value })} /></Field>
        <Field label="Hashtags" id="p-tags"><input id="p-tags" className="input" value={tagText[open] ?? c.hashtags.map((h) => `#${h}`).join(" ")} onChange={(e) => { setTagText({ ...tagText, [open]: e.target.value }); edit(open, { hashtags: cleanTags(e.target.value) }); }} onBlur={() => setTagText({ ...tagText, [open]: undefined })} /></Field>
        <div className="btn-row"><button type="button" className="btn sm ghost" disabled={!c.caption.trim()} onClick={() => void navigator.clipboard.writeText(postText(c, SOCIAL[open].caption)).then(() => toast("Text copied."), () => onError("The text couldn't be copied."))}><Copy aria-hidden="true" /> Copy text</button>
          {open === "tiktok" ? <span className="hint">TikTok gets the video only: paste this text when you post it from your TikTok inbox.</span> : null}</div>
      </Group>
      <Group title="When">
        <div className="reel-when"><div className="segmented" role="group" aria-label="When"><button type="button" aria-pressed={!at} onClick={() => setAt("")}>Now</button><button type="button" aria-pressed={!!at} onClick={() => setAt(at || local(new Date(Date.now() + 3 * 3600e3)))}>Later</button></div>
          {at ? <input type="datetime-local" className="input" aria-label="Date and time" value={at} min={local(new Date())} onChange={(e) => e.target.value && setAt(e.target.value)} /> : null}</div>
        {at ? <p className="hint">YouTube takes it now and publishes it itself. For the others, SHUZEE must be open at that time; if not, it posts the next time you open it.</p> : null}
        <div className="btn-row"><button type="button" className="btn primary" disabled={!picked.length || !!missing.length || !!busy || r.status === "making" || r.status === "queued"} onClick={async () => {
          if (at && Date.parse(at) < Date.now()) return onError("Pick a time that hasn't passed yet.");
          if (!(await confirm({ title: at ? "Schedule this reel?" : "Post this reel now?", body: `It goes to ${names}${at ? ` on ${new Date(at).toLocaleString()}` : ""}.`, confirmLabel: at ? "Schedule" : "Post now" }))) return;
          void act("post", async () => { await api().reels.schedule(r.id, picked.map((p) => ({ ...cap(p), targetId: targets[p] ?? null })), at ? new Date(at).toISOString() : null); toast(at ? "Scheduled." : "Posting. You'll see it above when it's done."); });
        }}>{busy === "post" ? <Loader2 className="spin" aria-hidden="true" /> : <Send aria-hidden="true" />} {at ? "Schedule" : "Post now"}</button>
          <span className="hint">{!accounts ? "" : !picked.length ? "Connect or tick an account first." : missing.length ? `Write the text for ${missing.map((p) => SOCIAL[p].label).join(", ")}.` : names}</span></div>
      </Group>
    </div>
  );
}
