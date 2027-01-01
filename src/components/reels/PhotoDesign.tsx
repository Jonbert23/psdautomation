import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Crop, ImagePlus, Loader2, Plus, ScanSearch, Trash2 } from "lucide-react";
import type { CropRect } from "@shared/crop";
import { sampleFieldValues } from "@shared/design";
import { itemWords, layoutFields, logoFor, READABLE_KIT, readableInk, type ItemRole, type PhotoItem, type PhotoView, type ReelPhoto } from "@shared/reelDesign";
import type { Reel, ReelBrief } from "@shared/reels";
import { mainParts } from "@shared/designTemplates";
import { renderArtwork } from "@shared/render";
import type { GarmentProfile } from "@shared/types";
import { api } from "../../lib/api";
import { bentLine, changeOf, kitColours, logoPicture, panelArt, placedItems, repaint, settle, under, type KitColour } from "../../lib/photoArt";
import { behind, itemLayer, loadPicture, readableLogo } from "../../lib/reelLettering";
import { readReelPhoto } from "../../lib/reelPhoto";
import { said } from "../../lib/reels";
import { CropPhotoDialog } from "../../studio/editor/CropPhotoDialog";
import { Banner } from "../kit";

const ROLES: [ItemRole, string][] = [["team", "Team name"], ["tagline", "Line under it"], ["name", "Player name"], ["number", "Player number"], ["text", "Other words"], ["logo", "Logo"]];
type Side = PhotoItem["side"];
const PLACES: [Side, "front" | "back", string][] = [["left", "front", "Left sleeve, front"], ["left", "back", "Left sleeve, back"], ["right", "front", "Right sleeve, front"], ["right", "back", "Right sleeve, back"]];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** One picture from the reel's folder, ready to draw. */
function usePicture(rid: string, file: string | undefined) {
  const [img, setImg] = useState<{ file: string; src: string; img: HTMLImageElement } | null>(null);
  useEffect(() => {
    let alive = true;
    if (file) void api().reels.picture(rid, file).then(async (src) => { const i = await loadPicture(src); if (alive) setImg({ file, src, img: i }); }).catch(() => undefined);
    return () => { alive = false; };
  }, [rid, file]);
  return img && img.file === file ? img : null;
}

/** Fields that can't be changed while the reel is being made. What only changes the view (Front, Back) stays outside. */
export const Lock = ({ on, children }: { on: boolean; children: ReactNode }) => <fieldset className="reel-lock" disabled={on}>{children}</fieldset>;

/** The second way to start a reel: a photo of a jersey, its flat design, and every text and logo where the photo has it. */
export function PhotoDesign({ r, b, profile, aspects, set, save, locked, manual, kit }: { r: Reel; b: ReelBrief; profile?: GarmentProfile; aspects?: Record<string, number>; set: (p: Partial<ReelBrief>) => void; save: () => Promise<void>; locked: boolean; kit: KitColour[]; /** The photo couldn't be read by itself: offer to mark it by hand. */ manual?: boolean }) {
  const p = b.photo, latest = useRef(p), picker = useRef<HTMLInputElement>(null);
  latest.current = p;
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [view, setView] = useState<"front" | "back" | "sleeves">("front"), [on, setOn] = useState(""), [crop, setCrop] = useState<PhotoView | null>(null), [over, setOver] = useState(false);
  const photo = usePicture(r.id, p?.file), side = view === "back" ? "back" : "front", art = usePicture(r.id, p?.art[view === "sleeves" ? "sleeve" : view]?.file);
  const put = (x: Partial<ReelPhoto>) => { const next = { ...latest.current!, ...x }; latest.current = next; set({ photo: next }); };
  const change = (id: string, x: Partial<PhotoItem>) => put({ items: latest.current!.items.map((i) => (i.id === id ? { ...i, ...x } : i)) });
  async function act(name: string, run: () => Promise<void>) { setBusy(name); setError(""); try { await save(); await run(); } catch (e) { setError(said(e)); } finally { setBusy(""); } }

  const add = (f: File | undefined) => f && act("Adding the photo…", async () => {
    const src = URL.createObjectURL(f), img = await loadPicture(src).catch(() => { throw new Error("That file isn't a picture the app can read. Use a PNG, JPG or WebP."); });
    // Phone photos are far larger than the redraw needs.
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), c = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) }), x = c.getContext("2d")!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(src);
    set({ photo: (await api().reels.addPhoto(r.id, { dataUrl: c.toDataURL("image/jpeg", 0.94), name: f.name, w: c.width, h: c.height })).brief.photo });
    setView("front"); setOn("");
  });
  const read = () => act("Finding the design, texts and logos…", async () => { put({ ...(await readReelPhoto(r.id, latest.current!, () => setBusy("Matching the fonts…"))).brief.photo! }); });
  function cropped(v: PhotoView, c: CropRect) {
    const cur = latest.current!, was = cur.crops[v], artNow = { ...cur.art };
    setCrop(null);
    if (was && JSON.stringify(was) === JSON.stringify(c)) return;
    delete artNow[v];
    // The texts and logos stay where they are on the photo.
    const items = was && v !== "sleeve" ? cur.items.map((i) => (v === "front" && (i.side === "left" || i.side === "right") ? { ...i, w: (i.w * was.w) / c.w, h: (i.h * was.h) / c.h } : i.side !== v ? i : { ...i, x: (was.x + i.x * was.w - c.x) / c.w, y: (was.y + i.y * was.h - c.y) / c.h, w: (i.w * was.w) / c.w, h: (i.h * was.h) / c.h })) : cur.items;
    put({ crops: { ...cur.crops, [v]: c }, art: artNow, items });
  }
  const drop = (v: PhotoView) => { const c = { ...latest.current!.crops }, a = { ...latest.current!.art }; delete c[v]; delete a[v]; put({ crops: c, art: a, items: latest.current!.items.filter((i) => i.side !== v) }); if (v === "back") setView("front"); };
  const more = (role: "text" | "logo") => { const id = `n${Date.now().toString(36)}`; put({ items: [...latest.current!.items, { id, role, seen: "", ...(view === "sleeves" ? { side: "left" as const, facing: "front" as const, text: "left", x: 0, y: 0, w: 0.16, h: 0.12 } : { side, text: role === "text" ? "NEW TEXT" : "", x: 0.35, y: 0.45, w: 0.3, h: role === "text" ? 0.05 : 0.15 }), rotation: 0, color: "#ffffff", font: latest.current!.items.find((i) => i.role !== "logo")?.font ?? "Anton" }] }); setOn(id); };

  const pick = <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} />;
  const status = busy ? <p className="reel-photo-busy" role="status"><Loader2 className="spin" aria-hidden="true" /> {busy}</p> : null;
  if (!p) return (
    <>{pick}{error ? <Banner tone="error">{error}</Banner> : null}
      <Lock on={locked}><button type="button" className={`reel-photo-drop${over ? " over" : ""}`} disabled={!!busy} onClick={() => picker.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files[0]); }}>
        <ImagePlus aria-hidden="true" /><strong>Add a photo of the jersey</strong><span className="hint">PNG, JPG or WebP. A straight view of the front works best; the back can be in the same picture.</span>
      </button></Lock>{status}</>
  );
  const onSleeve = (i: PhotoItem) => i.side === "left" || i.side === "right", items = p.items.filter((i) => (view === "sleeves" ? onSleeve(i) : i.side === view)), c = p.crops[side];
  const panel = (s: Side, label: string) => <Result r={r} b={b} side={s} profile={profile} aspects={aspects} kit={kit} art={art?.img} photo={photo?.img} label={label} />;
  return (
    <>{pick}{error ? <Banner tone="error">{error}</Banner> : null}
      <div className="reel-photo-top">
        {photo ? <img src={photo.src} alt="The jersey photo" /> : <span />}
        <div><strong>{p.name || "Jersey photo"}</strong>
          <span className="hint">{!p.read ? (manual || p.crops.front ? "Mark the front of the jersey yourself below, then press Make the reel." : "Ready. Press Make the reel: the design, texts and logos are found in the photo for you.") : "Every text and logo goes in the same place as in the photo. The photo's own words are replaced with yours and SHUZEE's; change any of them below."}</span>
          <Lock on={locked}><div className="btn-row">
            <button type="button" className="btn sm" disabled={!!busy} onClick={() => picker.current?.click()}>Change photo</button>
            {p.read ? <button type="button" className="btn sm ghost" disabled={!!busy || !photo} onClick={() => void read()}><ScanSearch aria-hidden="true" /> Find the texts again</button> : null}
          </div></Lock></div>
      </div>
      {status}
      {p.crops.front || p.read || manual ? <>
        <div className="reel-photo-bar">
          <div className="segmented" role="group" aria-label="Side">{([["front", "Front"], ["back", "Back"], ["sleeves", "Sleeves"]] as const).map(([s, l]) => <button key={s} type="button" aria-pressed={view === s} onClick={() => { setView(s); setOn(""); }}>{l}</button>)}</div>
          <Lock on={locked}>{view === "sleeves" ? null : <button type="button" className="btn sm" disabled={!!busy || !photo} onClick={() => setCrop(side)}><Crop aria-hidden="true" /> {c ? `Adjust the ${side}` : `Mark the ${side}`}</button>}
          <button type="button" className="btn sm" disabled={!!busy || !photo} onClick={() => setCrop("sleeve")}><Crop aria-hidden="true" /> {p.crops.sleeve ? "Adjust the sleeve" : "Mark a sleeve"}</button>
          {p.crops.sleeve ? <button type="button" className="btn sm ghost" disabled={!!busy} onClick={() => drop("sleeve")}>Leave out the sleeve</button> : null}
          {view === "back" && c ? <button type="button" className="btn sm ghost" disabled={!!busy} onClick={() => drop("back")}>Leave out the back</button> : null}</Lock>
        </div>
        {view === "sleeves" ? <div className="reel-photo-pair">
          <figure>{panel("left", "The left sleeve with your logos")}<figcaption className="hint">Left sleeve (the wearer's left)</figcaption></figure>
          <figure>{panel("right", "The right sleeve with your logos")}<figcaption className="hint">Right sleeve</figcaption></figure>
        </div> : c && photo ? <div className="reel-photo-pair">
          <figure><Lock on={locked}><Boxes img={photo.img} crop={c} items={items} on={on} setOn={setOn} change={change} remove={(id) => put({ items: p.items.filter((i) => i.id !== id) })} /></Lock><figcaption className="hint">{locked ? "The photo." : "Photo: drag a box to move it, its corner to resize it."}</figcaption></figure>
          <figure>{panel(side, `The ${side} with your words and logos`)}<figcaption className="hint">{art ? "On the jersey panel." : "On the jersey panel. The design appears here while the reel is being made."}</figcaption></figure>
        </div> : <p className="hint">{side === "back" ? "No back in this photo: the front's design goes on the back too, without texts." : "Mark the front of the jersey in the photo."}</p>}
        {c || view === "sleeves" ? <Lock on={locked}><div className="field"><span className="field-label">{view === "sleeves" ? "Logos on the sleeves" : `Texts and logos on the ${side}`}</span>
          {items.length ? <ul className={view === "sleeves" ? "reel-items on-sleeves" : "reel-items"}>{items.map((i) => (
            <li key={i.id} data-on={i.id === on || undefined} onFocus={() => setOn(i.id)}>
              {onSleeve(i) ? <select className="select" aria-label="Where on the sleeves" value={`${i.side} ${i.facing ?? "front"}`} onChange={(e) => { const [s, f] = e.target.value.split(" "); change(i.id, { side: s as Side, facing: f as "front" | "back" }); }}>{PLACES.map(([s, f, l]) => <option key={l} value={`${s} ${f}`}>{l}</option>)}</select>
              : <select className="select" aria-label={`What “${i.seen || "logo"}” is`} value={i.role} onChange={(e) => { const role = e.target.value as ItemRole; change(i.id, { role, text: role === "text" ? i.seen : "" }); }}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
              {i.role === "logo" ? <select className="select" aria-label="Which logo" value={logoFor(i)} onChange={(e) => change(i.id, { text: e.target.value })}><option value="left">Your left logo</option><option value="right">Your right logo</option><option value="none">Leave empty</option></select>
                : i.role === "text" ? <input className="input" aria-label={i.seen ? `Words in place of “${i.seen}”` : "Words"} title={i.seen ? `In the photo: ${i.seen}` : undefined} value={i.text} maxLength={40} onChange={(e) => change(i.id, { text: e.target.value })} />
                : <span className="reel-item-words">{itemWords(i, b) || "—"}{i.seen ? <span className="hint">photo: {i.seen}</span> : null}</span>}
              <span className="hint reel-item-font">{i.role === "logo" ? (i.badge ? "On a shield" : "") : i.font}</span>
              <button type="button" className="btn sm ghost icon-btn" aria-label={`Remove ${i.role === "logo" ? "this logo" : i.text || i.seen || "this text"}`} onClick={() => put({ items: p.items.filter((x) => x.id !== i.id) })}><Trash2 aria-hidden="true" /></button>
            </li>))}</ul> : <span className="hint">{view === "sleeves" ? "None on the sleeves." : "None on this side."}</span>}
          <div className="btn-row">{view === "sleeves" ? null : <button type="button" className="btn sm ghost" onClick={() => more("text")}><Plus aria-hidden="true" /> Add a text</button>}<button type="button" className="btn sm ghost" onClick={() => more("logo")}><Plus aria-hidden="true" /> Add a logo</button></div>
          {view === "sleeves" ? null : <span className="hint">Fonts are matched to the letters in the photo.</span>}
        </div></Lock> : null}
      </> : null}
      {crop && photo ? <CropPhotoDialog src={photo.src} name={p.name} crop={p.crops[crop] ?? null} strokes={[]} brush={false} onDone={(x) => cropped(crop, x)} onClose={() => setCrop(null)} /> : null}
    </>
  );
}

function Boxes({ img, crop, items, on, setOn, change, remove }: { img: HTMLImageElement; crop: CropRect; items: PhotoItem[]; on: string; setOn: (id: string) => void; change: (id: string, x: Partial<PhotoItem>) => void; remove: (id: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), frame = useRef<HTMLDivElement>(null), drag = useRef<{ i: PhotoItem; x: number; y: number; size: boolean } | null>(null);
  useEffect(() => { const c = canvas.current!; c.width = 640; c.height = Math.round((640 * crop.h) / crop.w); const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height); }, [img, crop]);
  const move = (e: PointerEvent) => {
    const d = drag.current, f = frame.current!.getBoundingClientRect();
    if (!d) return;
    const dx = (e.clientX - d.x) / f.width, dy = (e.clientY - d.y) / f.height;
    change(d.i.id, d.size ? { w: clamp(d.i.w + dx, 0.02, 1), h: clamp(d.i.h + dy, 0.01, 1) } : { x: clamp(d.i.x + dx, -0.1, 1.1 - d.i.w), y: clamp(d.i.y + dy, -0.1, 1.1 - d.i.h) });
  };
  const key = (e: KeyboardEvent, i: PhotoItem) => {
    const s = e.shiftKey ? 0.02 : 0.004, at = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(i.id); }
    if (!at) return;
    e.preventDefault();
    change(i.id, e.altKey ? { w: clamp(i.w + at[0], 0.02, 1), h: clamp(i.h + at[1], 0.01, 1) } : { x: clamp(i.x + at[0], -0.1, 1.1 - i.w), y: clamp(i.y + at[1], -0.1, 1.1 - i.h) });
  };
  return (
    <div ref={frame} className="reel-boxes" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
      <canvas ref={canvas} role="img" aria-label="The jersey in the photo" />
      {items.map((i) => (
        <button key={i.id} type="button" className="reel-box" aria-pressed={on === i.id} aria-label={`${ROLES.find(([v]) => v === i.role)![1]}${i.seen ? `: ${i.seen}` : ""}. Arrow keys move it, Alt and arrow keys resize it.`} style={{ left: `${i.x * 100}%`, top: `${i.y * 100}%`, width: `${i.w * 100}%`, height: `${i.h * 100}%`, rotate: `${i.rotation}deg` }}
          onFocus={() => setOn(i.id)} onKeyDown={(e) => key(e, i)} onPointerDown={(e) => { setOn(i.id); drag.current = { i, x: e.clientX, y: e.clientY, size: (e.target as HTMLElement).dataset.size === "1" }; frame.current!.setPointerCapture(e.pointerId); }}><i data-size="1" aria-hidden="true" /></button>
      ))}
    </div>
  );
}

/** The kit's colours, from the front's flat design; empty until there is one. */
export function useKit(r: Reel, p: ReelPhoto | null): KitColour[] {
  const a = p?.art.front, pic = usePicture(r.id, a?.file);
  return useMemo(() => (a && pic ? kitColours(pic.img, a.colours) : []), [a, pic]);
}

/** The panel as the reel will show it: the flat design laid as in the photo, the reel's own words and logos in the photo's places, the new colour. */
function Result({ r, b, side, profile, aspects, kit, art, photo, label }: { r: Reel; b: ReelBrief; side: Side; profile?: GarmentProfile; aspects?: Record<string, number>; kit: KitColour[]; art?: HTMLImageElement; photo?: HTMLImageElement; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), left = usePicture(r.id, b.logos.find((l) => l.side === "left")?.file), right = usePicture(r.id, b.logos.find((l) => l.side === "right")?.file), p = b.photo!;
  const of = (s: Side) => { const part = profile ? (s === "front" || s === "back" ? mainParts(profile)[s] : profile.parts.find((x) => x.enabled && /sleeve/i.test(x.name) && x.name.toLowerCase().includes(s))?.id) : undefined; return (part && aspects?.[part]) || (s === "front" || s === "back" ? 0.737 : 1.77); };
  const aspect = of(side), key = JSON.stringify([p.items, p.crops, p.marks, p.paint, b.color, b.team, b.tagline, b.players[0], b.model, b.logos, aspect]);
  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      const W = 640, H = Math.round(W / aspect), size = { w: W, h: H }, off = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = off.getContext("2d")!, fields = profile ? layoutFields(profile) : { name: "name", number: "number" };
      const change = changeOf(b.color, p.paint, kit), body = side === "front" || side === "back";
      x.fillStyle = "#d9d6d0"; x.fillRect(0, 0, W, H);
      if (art && photo && (!body || p.crops[side])) x.drawImage(repaint(panelArt({ view: body ? side : "sleeve", art, photo, p, aspect, kit, width: W }), change, kit), 0, 0, W, H);
      const values = { ...(profile ? sampleFieldValues(profile) : {}), [fields.name ?? "name"]: b.players[0]?.name ?? "", [fields.number ?? "number"]: b.players[0]?.number ?? "" };
      // What the design looks like without lettering: the reel chooses colours and logo lines from it, and so does this.
      const bare = Object.assign(document.createElement("canvas"), { width: W, height: H }), bx = bare.getContext("2d", { willReadFrequently: true })!, colours = kit.map((k) => (change && k.hex === change.from ? change.to : k.hex));
      bx.drawImage(off, 0, 0);
      const items = placedItems(p, b.model, { front: of("front"), back: of("back"), left: of("left"), right: of("right") }, change, kit).filter((i) => i.side === side);
      for (const at of items) {
        const i = art ? settle({ c: bare, x: bx }, at) : at;
        const on = behind({ c: bare, x: bx }, i);
        if (i.role === "logo") {
          const want = logoFor(i), pic = want === "none" ? null : want === "left" ? left : right;
          if (!pic) continue;
          const l = art ? await loadPicture((await logoPicture(pic.src, !!b.logos.find((q) => q.side === want)?.standard, i, on, colours)) ?? (await readableLogo(pic.src, on, colours))) : pic.img;
          const k = Math.min((i.w * W) / (l.naturalWidth || 1), (i.h * H) / (l.naturalHeight || 1)), w = l.naturalWidth * k, h = l.naturalHeight * k;
          x.save(); x.translate((i.x + i.w / 2) * W, (i.y + i.h / 2) * H); x.rotate((i.rotation * Math.PI) / 180); x.drawImage(l, -w / 2, -h / 2, w, h); x.restore();
        } else {
          const l = await itemLayer(i, b, aspect, fields, values, 1, p.items, true);
          if (!l) continue;
          const ink = art ? readableInk(l.color, i.rotation ? on : under({ c: bare, x: bx }, i), colours, READABLE_KIT) : { color: l.color, outline: null }, done = { ...l, color: ink.color, ...(ink.outline ? { strokeWidth: 0.07, strokeColor: ink.outline } : i.edge ? {} : { strokeColor: ink.color }) };
          renderArtwork(x, { background: null, layers: i.arc || i.caps ? bentLine(done, i.arc ?? 0, aspect, i.id, i.caps) : [done] }, size, size, values, () => undefined);
        }
      }
      const c = canvas.current;
      if (alive && c) { c.width = W; c.height = H; c.getContext("2d")!.drawImage(off, 0, 0); }
    }, 60);
    return () => { alive = false; window.clearTimeout(t); };
  }, [key, art, photo, left, right, profile, kit, side]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={canvas} className="reel-result" role="img" aria-label={label} style={{ aspectRatio: aspect }} />;
}
