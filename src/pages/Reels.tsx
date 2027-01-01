import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, Clapperboard, ExternalLink, Lightbulb, Loader2, Pause, Play, Plus, RotateCcw, Settings2, ShieldAlert, X } from "lucide-react";
import { newBrief, overallProgress, REEL_STEPS, SOCIAL, type Reel, type ReelIdea, type ReelPost } from "@shared/reels";
import { Banner, Dialog, EmptyState, PageLoading, useFeedback } from "../components/kit";
import { SheetHeader } from "../components/SheetHeader";
import { SocialMark } from "../components/reels/SocialMark";
import { usePhotoPrep } from "../lib/reelPhoto";
import { TemplatePicture } from "../components/home/TemplateShowcase";
import { api } from "../lib/api";
import { plural } from "../lib/format";
import { mediaUrl, postBadge, said, useAspectsOf, useReelLayouts, useReelLibrary, useReels, when } from "../lib/reels";
import { useTemplates } from "../studio/templates";
import "../styles/reels.css";

type Filter = "all" | "draft" | "ready" | "posted";

/** Template admin: vertical videos of SHUZEE, made on this computer and posted to the shop's accounts. */
export function ReelsPage() {
  const { canManage, edits, list } = useTemplates(), { state, error: loadError } = useReels();
  const navigate = useNavigate(), { toast } = useFeedback();
  const [error, setError] = useState(""), [filter, setFilter] = useState<Filter>("all"), [ideas, setIdeas] = useState(false);
  const layouts = useReelLayouts(), shown = layouts?.find((p) => p.name === state?.settings.defaults.layout) ?? layouts?.[0], aspects = useAspectsOf(shown);
  const loaded = useReelLibrary();
  const run = (p: Promise<unknown>) => p.catch((e) => setError(said(e)));

  if (!edits) return <PageLoading label="Loading Reels studio" />;
  if (!canManage) return <EmptyState icon={ShieldAlert} title="Only the template admin can open Reels studio">Sign in with the admin account to use it.</EmptyState>;
  if (!state) return loadError ? <Banner tone="error">{loadError}</Banner> : <PageLoading label="Loading Reels studio" />;

  const { reels, queue, posts, settings } = state, making = reels.find((r) => r.status === "making"), waiting = queue.map((id) => reels.find((r) => r.id === id)).filter((r): r is Reel => !!r && r.status === "queued");
  const posted = (r: Reel) => posts.some((p) => p.reelId === r.id && p.status === "published");
  const visible = reels.filter((r) => (filter === "draft" ? !r.video : filter === "ready" ? !!r.video && !posted(r) : filter === "posted" ? posted(r) : true));

  async function start(idea?: ReelIdea) {
    try {
      const t = idea ? list.find((x) => x.id === idea.templateId) : undefined, b = newBrief(settings, t);
      const r = await api().reels.create(idea?.title ?? "New reel", idea ? { ...b, hook: idea.hook, team: idea.team || b.team, tagline: idea.tagline || b.tagline, orderName: `${idea.team} order`.slice(0, 28), voice: { ...b.voice, lines: idea.lines } } : b);
      navigate(`/reels/${r.id}`);
    } catch (e) { setError(said(e)); }
  }

  return (
    <>
      <SheetHeader size="sm" title="Reels studio" description="Make a vertical video of SHUZEE from any template or jersey photo, then post it to your accounts." actions={
        <div className="btn-row">
          <button type="button" className="btn primary" onClick={() => void start()}><Plus aria-hidden="true" /> New reel</button>
          <button type="button" className="btn" onClick={() => setIdeas(true)}><Lightbulb aria-hidden="true" /> Get ideas</button>
          <Link className="btn ghost" to="/settings#social"><Settings2 aria-hidden="true" /> Accounts and settings</Link>
        </div>
      } />
      {error ? <Banner tone="error" title="That did not work" onClose={() => setError("")}>{error}</Banner> : null}

      {making || waiting.length ? (
        <section className="reel-queue" aria-label="Being made">
          {making ? <MakingRow r={making} onCancel={() => void run(api().reels.cancel(making.id))} /> : null}
          {waiting.map((r, i) => (
            <div className="reel-queue-row" key={r.id}>
              <span className="reel-queue-n">{i + 1}</span>
              <Link to={`/reels/${r.id}`}>{r.title}</Link><span className="hint">Waiting</span>
              <button type="button" className="btn sm ghost icon-btn" disabled={i === 0} aria-label={`Move ${r.title} up`} onClick={() => void run(api().reels.move(r.id, -1))}><ArrowUp aria-hidden="true" /></button>
              <button type="button" className="btn sm ghost icon-btn" disabled={i === waiting.length - 1} aria-label={`Move ${r.title} down`} onClick={() => void run(api().reels.move(r.id, 1))}><ArrowDown aria-hidden="true" /></button>
              <button type="button" className="btn sm ghost icon-btn" aria-label={`Take ${r.title} out of the queue`} onClick={() => void run(api().reels.cancel(r.id))}><X aria-hidden="true" /></button>
            </div>
          ))}
          {waiting.length ? (
            <button type="button" className="btn sm" onClick={() => void run(api().reels.saveSettings({ paused: !settings.paused }))}>
              {settings.paused ? <><Play aria-hidden="true" /> Continue the queue</> : <><Pause aria-hidden="true" /> Pause after this one</>}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="sheet-section">
        {reels.length ? <div className="sheet-section-head">
          <h2>{plural(reels.length, "reel")}</h2>
          <div className="segmented" role="group" aria-label="Show">
            {([["all", "All"], ["draft", "Drafts"], ["ready", "Ready to post"], ["posted", "Posted"]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
          </div>
        </div> : null}
        {visible.length ? (
          <ul className="reel-grid">
            {visible.map((r) => {
              const t = list.find((x) => x.id === r.brief.templateId), mine = posts.filter((p) => p.reelId === r.id && p.status !== "cancelled" && p.status !== "failed");
              return (
                <li key={r.id}>
                  <Link to={`/reels/${r.id}`} className="reel-card">
                    <span className="reel-card-pic">
                      {r.video ? <img src={mediaUrl(r, "cover.jpg")} alt="" loading="lazy" /> : r.brief.source === "photo" && r.brief.photo ? <img src={mediaUrl(r, r.brief.photo.file)} alt="" loading="lazy" /> : t ? <TemplatePicture t={t} profile={shown} aspects={aspects} width={180} height={190} /> : <Clapperboard aria-hidden="true" />}
                      {r.video ? <span className="reel-card-time">{Math.round(r.video.seconds)} s</span> : null}
                    </span>
                    <strong>{r.title}</strong>
                    <span className="reel-card-meta">
                      <ReelBadge r={r} />
                      {mine.map((p) => <span key={p.id} title={`${SOCIAL[p.platform].label}: ${postBadge(p)[0]}`} aria-label={`${SOCIAL[p.platform].label}: ${postBadge(p)[0]}`} role="img"><SocialMark platform={p.platform} size={15} /></span>)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={Clapperboard} title={reels.length ? "Nothing here yet" : "No reels yet"} actions={reels.length ? undefined : <button type="button" className="btn primary" onClick={() => void start()}><Plus aria-hidden="true" /> New reel</button>}>
            {reels.length ? "Reels show up here once they reach this step." : "Start from a template or a jersey photo and SHUZEE records itself: the design with its live 3D shirt, the order and the print files."}
          </EmptyState>
        )}
      </section>

      {posts.length ? (
        <section className="sheet-section">
          <div className="sheet-section-head"><h2>Posts</h2></div>
          <PostList posts={posts.slice(0, 40)} reels={reels} onError={setError} />
        </section>
      ) : null}

      {ideas ? <IdeasDialog ready={loaded} templates={list} onClose={() => setIdeas(false)} onUse={(i) => { setIdeas(false); toast("Idea added as a draft."); void start(i); }} /> : null}
    </>
  );
}

export function ReelBadge({ r }: { r: Reel }) {
  const prep = usePhotoPrep(r.id);
  const [label, tone] = prep ? ["Being made", "active"] : r.status === "making" ? ["Being made", "active"] : r.status === "queued" ? ["In the queue", "active"] : r.status === "failed" ? ["Stopped", "bad"] : r.video ? ["Ready", "ok"] : ["Draft", ""];
  return <span className={`badge ${tone}`}>{label}</span>;
}

function MakingRow({ r, onCancel }: { r: Reel; onCancel: () => void }) {
  const at = Math.round(overallProgress(r) * 100), step = REEL_STEPS.find((s) => s.id === r.step);
  return (
    <div className="reel-making">
      <Loader2 className="spin" aria-hidden="true" />
      <div><Link to={`/reels/${r.id}`}>{r.title}</Link><span className="hint">{step?.label ?? "Starting"} · {at}%</span>
        <div className="progress" role="progressbar" aria-label={`Making ${r.title}`} aria-valuenow={at} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${at}%` }} /></div></div>
      <button type="button" className="btn sm" onClick={onCancel}>Cancel</button>
    </div>
  );
}

export function PostList({ posts, reels, onError }: { posts: ReelPost[]; reels?: Reel[]; onError: (m: string) => void }) {
  const { confirm } = useFeedback();
  const act = (p: ReelPost, a: "cancel" | "retry") => api().reels.postAction(p.id, a).catch((e) => onError(said(e)));
  return (
    <ul className="reel-posts">
      {posts.map((p) => {
        const [label, tone] = postBadge(p), waits = p.status === "scheduled" || label === "Scheduled";
        return (
          <li key={p.id}>
            <SocialMark platform={p.platform} />
            <div className="reel-post-text">
              <strong>{reels ? reels.find((r) => r.id === p.reelId)?.title ?? "Deleted reel" : SOCIAL[p.platform].label}</strong>
              <span className="hint">{[p.targetName, when(p.liveAt ?? p.at)].filter(Boolean).join(" · ")}</span>
              {p.error ? <span className="field-error">{p.error}</span> : p.note ? <span className="hint">{p.note}</span> : null}
            </div>
            <span className={`badge ${tone}`}>{label}</span>
            {p.url ? <button type="button" className="btn sm" onClick={() => void api().reels.openLink(p.url!).catch((e) => onError(said(e)))}><ExternalLink aria-hidden="true" /> Open</button> : null}
            {waits ? <button type="button" className="btn sm ghost" onClick={() => void act(p, "cancel")}>Cancel</button> : null}
            {p.status === "failed" || p.status === "cancelled" ? <button type="button" className="btn sm" onClick={async () => { if (await confirm({ title: `Post to ${SOCIAL[p.platform].label} now?`, body: p.url ? "A copy may already be on the platform. Look there first, so it isn't posted twice." : "It goes out right away.", confirmLabel: "Post now" })) void act(p, "retry"); }}><RotateCcw aria-hidden="true" /> Try again</button> : null}
          </li>
        );
      })}
    </ul>
  );
}

function IdeasDialog({ ready, templates, onClose, onUse }: { ready: boolean; templates: readonly { id: string; name: string; group: string }[]; onClose: () => void; onUse: (i: ReelIdea) => void }) {
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [found, setFound] = useState<ReelIdea[]>([]);
  // A spread of styles, not just the newest ones.
  const some = useMemo(() => [...templates].map((t) => ({ id: t.id, name: t.name, group: t.group, k: Math.random() })).sort((a, b) => a.k - b.k).slice(0, 120).map(({ id, name, group }) => ({ id, name, group })), [templates]);
  async function ask() {
    setBusy(true); setError("");
    try { setFound(await api().reels.ideas({ count: 4, note, templates: some })); } catch (e) { setError(said(e)); } finally { setBusy(false); }
  }
  return (
    <Dialog title="Reel ideas" size="wide" onClose={onClose} initialFocus="textarea">
      <div className="field"><label htmlFor="idea-note">What should they be about? <span className="optional">(optional)</span></label>
        <textarea id="idea-note" className="textarea" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. basketball teams, or how fast an order is" /></div>
      <div className="btn-row reel-idea-bar">
        <button type="button" className="btn primary" disabled={busy || !ready} onClick={() => void ask()}>{busy ? <><Loader2 className="spin" aria-hidden="true" /> Thinking…</> : found.length ? "Write 4 more" : "Write 4 ideas"}</button>
        <span className="hint">Written by Claude with the Claude Code sign-in on this computer.</span>
      </div>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <ul className="reel-ideas" aria-live="polite">
        {found.map((i, n) => (
          <li key={n}><div><strong>{i.title}</strong><p>{i.why}</p><p className="hint">Opens with “{i.hook}” · {templates.find((t) => t.id === i.templateId)?.name ?? "Pick a template"} · {i.team}</p></div>
            <button type="button" className="btn sm" onClick={() => onUse(i)}>Use this</button></li>
        ))}
      </ul>
    </Dialog>
  );
}
