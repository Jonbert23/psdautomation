/**
 * The sign-in screen's picture: SHUZEE's own templates (front and back, as on Home) in three columns that drift
 * slowly in opposite directions. The pictures are saved with the app (src/assets/auth), so the screen shows at once
 * before anything is loaded or signed in. Still for reduced motion.
 */
const pictures = Object.values(import.meta.glob("../assets/auth/jersey-*.webp", { eager: true, import: "default" })) as string[];

const columns = [0, 1, 2].map((c) => pictures.filter((_, i) => i % 3 === c));

export function JerseyWall() {
  return (
    <div className="jersey-wall" aria-hidden="true">
      {columns.map((col, c) => (
        <div key={c} className={`jw-col jw-col-${c}`}>
          {/* Two copies, so the loop has no seam. */}
          <div className="jw-track">
            {[...col, ...col].map((src, i) => (
              <span key={i} className="jw-card">
                <img src={src} alt="" decoding="async" draggable={false} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
