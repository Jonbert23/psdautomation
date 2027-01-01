import fs from "node:fs";
import path from "node:path";
import { postText, type ReelPost } from "../../shared/reels";
import { GRAPH, okJson, type SocialAccounts } from "./accounts";
import { run } from "./run";

/** Sends a finished reel to one platform. Each upload goes straight from this computer to the platform. */

export interface Uploaded { url: string | null; note?: string; liveAt?: string }
interface Job { post: ReelPost; file: string; cover: string; coverAt: number; accounts: SocialAccounts; wait?: (ms: number) => Promise<void> }
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** YouTube posts due later than this go up now and YouTube publishes them itself, even with this computer off. */
export const YT_EARLY_MS = 15 * 60_000;
export const goesEarly = (p: Pick<ReelPost, "platform" | "privacy" | "at">, now = Date.now()) => p.platform === "youtube" && p.privacy === "public" && Date.parse(p.at) > now + YT_EARLY_MS;

/** The Shorts feed shows a frame of the video, not the cover: YouTube's copy opens on the cover for 0.4 s. */
async function withCover(file: string, cover: string): Promise<string> {
  const out = path.join(path.dirname(file), "youtube.mp4"), age = (f: string) => fs.statSync(f).mtimeMs;
  if (fs.existsSync(out) && age(out) > Math.max(age(file), age(cover))) return out;
  const part = `${out}.part.mp4`;
  await run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", file, "-loop", "1", "-t", "0.4", "-i", cover, "-filter_complex", "[1:v]scale=1080:1920,setsar=1[t];[0:v][t]overlay=0:0:enable='lt(t,0.4)':eof_action=pass,format=yuv420p[o]", "-map", "[o]", "-map", "0:a", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-c:a", "copy", "-movflags", "+faststart", part], { timeoutMs: 15 * 60_000 });
  fs.renameSync(part, out);
  return out;
}

async function youtube({ post, file, cover, accounts }: Job): Promise<Uploaded> {
  const t = await accounts.token("youtube", post.targetId), notes: string[] = [];
  const video = await withCover(file, cover).catch(() => { notes.push("The Shorts feed will show a frame YouTube picks."); return file; });
  const early = goesEarly(post), size = fs.statSync(video).size;
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { authorization: `Bearer ${t}`, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(size) },
    body: JSON.stringify({ snippet: { title: post.title.slice(0, 100), description: postText(post, 5000), tags: post.hashtags, categoryId: "28" }, status: { selfDeclaredMadeForKids: false, ...(early ? { privacyStatus: "private", publishAt: new Date(post.at).toISOString() } : { privacyStatus: post.privacy }) } }),
  });
  const to = init.headers.get("location");
  if (!init.ok || !to) { await okJson(init, "YouTube"); throw new Error("YouTube didn't open an upload."); }
  const j = await okJson(await fetch(to, { method: "PUT", headers: { "content-type": "video/mp4" }, body: await fs.openAsBlob(video) }), "YouTube upload");
  // A channel without custom thumbnails still keeps the video.
  await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${j.id}&uploadType=media`, { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "image/jpeg" }, body: await fs.openAsBlob(cover) })
    .then((r) => okJson(r, "cover")).catch(() => notes.push("YouTube didn't take the cover picture. Verify the channel at youtube.com/verify to allow it."));
  return { url: `https://youtube.com/shorts/${j.id}`, note: notes.join(" ") || undefined, liveAt: early ? new Date(post.at).toISOString() : undefined };
}

async function facebook({ post, file, cover, accounts, wait = pause }: Job): Promise<Uploaded> {
  const page = await accounts.page(post.targetId, true);
  const phase = async (fields: Record<string, string | Blob>) => {
    for (let n = 1; ; n++) {
      const f = new FormData();
      f.set("access_token", page.access_token);
      for (const [k, v] of Object.entries(fields)) if (typeof v === "string") f.set(k, v); else f.set(k, v, k === "thumb" ? "cover.jpg" : "part.mp4");
      try { return await okJson(await fetch(`https://graph-video.facebook.com/v26.0/${page.id}/videos`, { method: "POST", body: f }), "Facebook"); }
      // "finish" isn't repeated: a lost answer could mean the video is already posted.
      catch (e) { if (n >= 3 || fields.upload_phase === "finish" || /permission|token|OAuth/i.test((e as Error).message)) throw e; await wait(3000 * n); }
    }
  };
  const blob = await fs.openAsBlob(file), s = await phase({ upload_phase: "start", file_size: String(blob.size) });
  let from = Number(s.start_offset), to = Number(s.end_offset);
  while (from < to) {
    const r = await phase({ upload_phase: "transfer", upload_session_id: String(s.upload_session_id), start_offset: String(from), video_file_chunk: blob.slice(from, to, "video/mp4") });
    if (Number(r.start_offset) <= from) throw new Error("Facebook: the upload stopped moving.");
    from = Number(r.start_offset); to = Number(r.end_offset);
  }
  await phase({ upload_phase: "finish", upload_session_id: String(s.upload_session_id), title: post.title.slice(0, 100), description: postText(post, 2000), thumb: await fs.openAsBlob(cover, { type: "image/jpeg" }) });
  return { url: `https://www.facebook.com/watch/?v=${s.video_id}` };
}

async function instagram({ post, file, coverAt, accounts, wait = pause }: Job): Promise<Uploaded> {
  const page = await accounts.page(post.targetId, true), ig = page.instagram_business_account, auth = { authorization: `OAuth ${page.access_token}` };
  if (!ig) throw new Error(`No Instagram account is linked to ${page.name}.`);
  const c = await okJson(await fetch(`${GRAPH}/${ig.id}/media`, { method: "POST", headers: auth, body: new URLSearchParams({ media_type: "REELS", upload_type: "resumable", caption: postText(post, 2200), thumb_offset: String(Math.round(coverAt * 1000)) }) }), "Instagram");
  await okJson(await fetch(c.uri || `https://rupload.facebook.com/ig-api-upload/v26.0/${c.id}`, { method: "POST", headers: { ...auth, offset: "0", file_size: String(fs.statSync(file).size) }, body: await fs.openAsBlob(file) }), "Instagram upload");
  for (let i = 0; ; i++) {
    const s = await okJson(await fetch(`${GRAPH}/${c.id}?fields=status_code,status`, { headers: auth }), "Instagram");
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram couldn't process the video: ${s.status || s.status_code}`);
    if (i >= 40) throw new Error("Instagram is taking too long to process the video. Try again later.");
    await wait(10_000);
  }
  const m = await okJson(await fetch(`${GRAPH}/${ig.id}/media_publish`, { method: "POST", headers: auth, body: new URLSearchParams({ creation_id: c.id }) }), "Instagram");
  const link = await fetch(`${GRAPH}/${m.id}?fields=permalink`, { headers: auth }).then((r) => okJson(r, "Instagram")).catch(() => ({}) as Record<string, any>);
  return { url: link.permalink ?? (ig.username ? `https://www.instagram.com/${ig.username}/reels/` : null) };
}

async function tiktok({ file, accounts, wait = pause }: Job): Promise<Uploaded> {
  const t = await accounts.token("tiktok"), head = { authorization: `Bearer ${t}`, "content-type": "application/json; charset=UTF-8" }, blob = await fs.openAsBlob(file);
  const MB = 1024 * 1024, size = blob.size, chunk = size <= 64 * MB ? size : 10 * MB, count = Math.max(1, Math.floor(size / chunk));
  const init = await okJson(await fetch("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/", { method: "POST", headers: head, body: JSON.stringify({ source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunk, total_chunk_count: count } }) }), "TikTok");
  for (let i = 0; i < count; i++) {
    const a = i * chunk, b = i === count - 1 ? size : a + chunk;
    const r = await fetch(init.data.upload_url, { method: "PUT", headers: { "content-type": "video/mp4", "content-range": `bytes ${a}-${b - 1}/${size}` }, body: blob.slice(a, b) });
    if (!r.ok) throw new Error(`TikTok upload: HTTP ${r.status}`);
  }
  for (let i = 0; i < 40; i++) {
    await wait(6000);
    const s = (await okJson(await fetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/", { method: "POST", headers: head, body: JSON.stringify({ publish_id: init.data.publish_id }) }), "TikTok")).data;
    if (s?.status === "FAILED") throw new Error(`TikTok refused the video: ${s.fail_reason || "no reason given"}`);
    if (s?.status === "SEND_TO_USER_INBOX" || s?.status === "PUBLISH_COMPLETE") return { url: null, note: "It's in your TikTok inbox. Open TikTok on your phone, tap the notification, paste the caption and post it." };
  }
  return { url: null, note: "Uploaded. TikTok is still processing it; it will show up in your TikTok inbox." };
}

export const upload = (j: Job): Promise<Uploaded> => ({ youtube, facebook, instagram, tiktok })[j.post.platform](j);
/** Takes the go-live time off a waiting YouTube video: it stays private on the channel. */
export async function unscheduleYouTube(post: ReelPost, accounts: SocialAccounts) {
  const id = post.url?.split("/").pop();
  if (!id) throw new Error("The YouTube video wasn't found.");
  await okJson(await fetch("https://www.googleapis.com/youtube/v3/videos?part=status", { method: "PUT", headers: { authorization: `Bearer ${await accounts.token("youtube", post.targetId)}`, "content-type": "application/json" }, body: JSON.stringify({ id, status: { privacyStatus: "private", selfDeclaredMadeForKids: false } }) }), "YouTube");
}
