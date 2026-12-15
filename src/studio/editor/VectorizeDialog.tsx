import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Wand2, X } from "lucide-react";
import { vectorLayer } from "@shared/design";
import { renderArtwork } from "@shared/render";
import { vectorBytes, type VectorArt, type VectorBackground, type VectorCleanup, type VectorDetail } from "@shared/vectorize";
import { loadPixels, traceImage } from "../vectorizeClient";

type Backdrop = "checker" | "light" | "dark";

/**
 * "Convert to vector": traces an uploaded PNG/JPG into flat colour shapes, live, with the few
 * choices that matter (colours, detail, background), then hands the result to the editor.
 */
export function VectorizeDialog({ src, dataUrl, onCancel, onDone }: { src: string; dataUrl: string; onCancel: () => void; onDone: (art: VectorArt) => void }) {
  const [colors, setColors] = useState<number | "auto">("auto");
  const [erase, setErase] = useState<{ x: number; y: number }[]>([]);
  const [detail, setDetail] = useState<VectorDetail>("medium");
  const [background, setBackground] = useState<VectorBackground>("edges");
  const [cleanup, setCleanup] = useState<VectorCleanup>("normal");
  const [art, setArt] = useState<VectorArt | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [transparent, setTransparent] = useState(false);
  const [upscaled, setUpscaled] = useState(1);
  const [backdrop, setBackdrop] = useState<Backdrop>("checker");
  const preview = useRef<HTMLCanvasElement>(null);
  const run = useRef(0);
  const dialog = useRef<HTMLDivElement>(null);

  // Trace again (debounced) whenever a setting changes; only the newest result is shown.
  useEffect(() => {
    const ticket = ++run.current;
    setBusy(true);
    setError("");
    const t = setTimeout(async () => {
      try {
        const pixels = await loadPixels(dataUrl, detail);
        if (ticket !== run.current) return;
        setTransparent(pixels.hasTransparency);
        setUpscaled(pixels.upscaled);
        const result = await traceImage(pixels, { colors, detail, background, cleanup, erase });
        if (ticket !== run.current) return;
        setArt(result);
        if (!result.groups.length) setError("Nothing was left to trace. Set Background to “Keep” or use more colours.");
      } catch (e) {
        if (ticket === run.current) setError((e as Error).message || "This picture could not be traced.");
      } finally {
        if (ticket === run.current) setBusy(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [dataUrl, colors, detail, background, cleanup, erase]);

  // Draw the result with the same renderer the export uses.
  useEffect(() => {
    const canvas = preview.current;
    if (!canvas || !art) return;
    const box = canvas.parentElement!.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const size = Math.max(10, Math.min(box.width, box.height) - 24);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    renderArtwork(ctx, { background: null, layers: [vectorLayer(art, { x: 0, y: 0, w: 1, h: 1 })] }, { w: size, h: size }, { w: size, h: size }, {}, () => undefined);
  }, [art]);

  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const heavy = art ? vectorBytes(art) > 1_500_000 : false;
  const name = src.startsWith("data:") ? "your picture" : src.split(/[\\/]/).pop() || "your picture";

  // A stray click outside must not throw away the settings and erased spots: close with Cancel, × or Esc.
  return (
    <div className="cv-scrim">
      <div ref={dialog} className="cv-dialog vz" role="dialog" aria-modal="true" aria-label="Convert to vector">
        <header>
          <h2>
            <Wand2 aria-hidden="true" /> Convert to vector
          </h2>
          <button type="button" className="cv-tool" aria-label="Close" onClick={onCancel}>
            <X aria-hidden="true" />
          </button>
        </header>
        <p className="cv-hint">
          Turns <strong>{name}</strong> into clean colour shapes. You can then change every colour, and it prints sharp at any size.
        </p>
        <div className="vz-compare">
          <figure>
            <figcaption>
              Original
              {upscaled > 1 ? <span className="vz-badge" title="Small picture: enlarged before tracing so the edges come out smooth">Enlarged {upscaled}× for smooth edges</span> : null}
            </figcaption>
            <div className="vz-frame checker">
              <img src={dataUrl} alt="Original picture" />
            </div>
          </figure>
          <figure>
            <figcaption>
              Vector {busy ? <Loader2 className="spin" aria-label="Tracing" /> : null}
              <span className="vz-backdrops" role="radiogroup" aria-label="Preview background">
                {(["checker", "light", "dark"] as const).map((b) => (
                  <button key={b} type="button" role="radio" aria-checked={backdrop === b} aria-label={`${b} background`} className={`vz-bd ${b}${backdrop === b ? " on" : ""}`} onClick={() => setBackdrop(b)} />
                ))}
              </span>
            </figcaption>
            <div className={`vz-frame ${backdrop}${busy ? " busy" : ""}`}>
              <canvas
                ref={preview}
                role="img"
                aria-label="Vector result. Click a spot to erase that patch."
                className="vz-erasable"
                title="Click a spot to erase it"
                onClick={(e) => {
                  if (!art || busy) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const s = Math.min(r.width / art.vw, r.height / art.vh);
                  const x = (e.clientX - r.left - (r.width - art.vw * s) / 2) / (art.vw * s);
                  const y = (e.clientY - r.top - (r.height - art.vh * s) / 2) / (art.vh * s);
                  if (x >= 0 && x <= 1 && y >= 0 && y <= 1) setErase((list) => [...list, { x, y }]);
                }}
              />
            </div>
          </figure>
        </div>

        <div className="vz-erase">
          <span className="cv-hint">White spot left over, or the inside of an O? Click it in the vector to erase just that patch.</span>
          {erase.length ? (
            <>
              <button type="button" className="cv-tool text" onClick={() => setErase((l) => l.slice(0, -1))}>
                Undo erase
              </button>
              <button type="button" className="cv-tool text" onClick={() => setErase([])}>
                Bring all back ({erase.length})
              </button>
            </>
          ) : null}
        </div>

        <div className="vz-controls">
          <div className="cv-slider">
            <span className="cv-slider-head">
              <span>Colours</span>
              <label className="vz-auto">
                <input type="checkbox" checked={colors === "auto"} onChange={(e) => setColors(e.target.checked ? "auto" : (art?.found ?? 6))} />
                Auto
              </label>
              <strong>{colors === "auto" ? (art ? `${art.found} found` : "…") : colors}</strong>
            </span>
            <input
              data-autofocus
              type="range"
              min={2}
              max={16}
              value={colors === "auto" ? (art?.found ?? 6) : colors}
              onChange={(e) => setColors(Number(e.target.value))}
              aria-label="Number of colours"
              aria-valuetext={colors === "auto" ? `Auto, ${art?.found ?? ""} colours found` : undefined}
            />
            <span className="vz-scale">
              <span>Flat logo</span>
              <span>Detailed art</span>
            </span>
          </div>
          <div className="vz-row">
            <span>Detail</span>
            <div className="seg small" role="radiogroup" aria-label="Detail">
              {(
                [
                  ["low", "Smooth"],
                  ["medium", "Balanced"],
                  ["high", "Fine"],
                ] as const
              ).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={detail === v} className={detail === v ? "on" : ""} onClick={() => setDetail(v)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="vz-row">
            <span>Background</span>
            <Choice
              label="Background"
              value={background}
              onChange={setBackground}
              options={[
                ["keep", "Keep"],
                ["edges", "Around the edges"],
                ["all", "Everywhere"],
              ]}
            />
            {art?.background && !transparent ? <span className="swatch-chip mini" style={{ background: art.background }} title={`Background colour ${art.background}`} /> : null}
            <span className="cv-hint">
              {background === "all" ? "Also inside letters like O and A, and in gaps." : transparent ? "See-through areas are always left out." : "Removes the colour framing the picture."}
            </span>
          </div>
          <div className="vz-row">
            <span>Clean up</span>
            <Choice
              label="Clean up specks"
              value={cleanup}
              onChange={setCleanup}
              options={[
                ["light", "Light"],
                ["normal", "Normal"],
                ["strong", "Strong"],
              ]}
            />
            <span className="cv-hint">Removes white spots and specks. Use Strong for blurry or low-quality pictures.</span>
          </div>
          {art && art.groups.length ? (
            <div className="vz-colors" aria-label="Colours found">
              {art.groups.map((g, i) => (
                <span key={i} className="swatch-chip mini" style={{ background: g.color }} title={`${g.color} · ${Math.round(g.share * 100)}%`} />
              ))}
              <span className="cv-hint">
                {art.groups.length} colour{art.groups.length === 1 ? "" : "s"} you can change after adding
              </span>
            </div>
          ) : null}
          {error ? (
            <p className="prop-warn" role="alert">
              <AlertTriangle aria-hidden="true" /> {error}
            </p>
          ) : null}
          {heavy ? (
            <p className="prop-warn" role="status">
              <AlertTriangle aria-hidden="true" /> Very detailed result, which makes the design slow. Try “Smooth” or fewer colours.
            </p>
          ) : null}
        </div>

        <footer className="vz-foot">
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={busy || !art || !art.groups.length} onClick={() => art && onDone(art)}>
            Add to design
          </button>
        </footer>
      </div>
    </div>
  );
}

function Choice<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="seg small" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}
