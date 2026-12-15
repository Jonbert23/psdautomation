/** SHUZEE mark: a folded garment pattern (two panels + a seam), drawn as a stroke icon. */
export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 3 4 6v4l3 1v10h10V11l3-1V6l-4-3" />
        <path d="M8 3c1 2 2.4 3 4 3s3-1 4-3" />
        <path d="M12 6v15" strokeDasharray="2 2.5" />
      </svg>
    </span>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <BrandMark />
      <span className="brand-name">SHUZEE</span>
    </div>
  );
}
