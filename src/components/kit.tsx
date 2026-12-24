import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, X, XCircle, type LucideIcon } from "lucide-react";

/* ---------------------------------------------------------------- Page header */

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  back?: { label: string; onClick: () => void };
}) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {back ? (
          <button type="button" className="back-link" onClick={back.onClick}>
            <ArrowLeft aria-hidden="true" />
            {back.label}
          </button>
        ) : eyebrow ? (
          <p className="eyebrow">{eyebrow}</p>
        ) : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

/* ---------------------------------------------------------------- Banner */

type Tone = "error" | "ok" | "warn" | "info";
const TONE_ICON: Record<Tone, LucideIcon> = { error: XCircle, ok: CheckCircle2, warn: AlertTriangle, info: Info };

export function Banner({
  tone,
  title,
  children,
  actions,
  onClose,
}: {
  tone: Tone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  onClose?: () => void;
}) {
  const Icon = TONE_ICON[tone];
  return (
    <div className={`banner ${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      <div className="banner-body">
        {title ? <strong>{title}</strong> : null}
        {children}
        {actions ? <div className="banner-actions">{actions}</div> : null}
      </div>
      {onClose ? (
        <button type="button" className="banner-close" aria-label="Dismiss message" onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** A message slot that clears itself after `ms` (success only) and can be dismissed. */
export function useNotice() {
  const [notice, setNotice] = useState<{ tone: Tone; text: ReactNode; title?: ReactNode } | null>(null);
  const timer = useRef<number | null>(null);

  const show = useCallback((tone: Tone, text: ReactNode, title?: ReactNode) => {
    if (timer.current) window.clearTimeout(timer.current);
    setNotice({ tone, text, title });
    if (tone === "ok") timer.current = window.setTimeout(() => setNotice(null), 6000);
  }, []);
  const clear = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    setNotice(null);
  }, []);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const node = notice ? (
    <Banner tone={notice.tone} title={notice.title} onClose={clear}>
      {notice.text}
    </Banner>
  ) : null;

  return { show, clear, node, notice };
}

/* ---------------------------------------------------------------- Empty / loading */

export function EmptyState({
  icon: Icon,
  title,
  children,
  actions,
  compact,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "empty compact" : "empty"}>
      {Icon ? (
        <span className="empty-icon" aria-hidden="true">
          <Icon />
        </span>
      ) : null}
      <h3>{title}</h3>
      {children ? <p>{children}</p> : null}
      {actions ? <div className="btn-row">{actions}</div> : null}
    </div>
  );
}

export function Skeleton({ width, height = 14, style }: { width?: number | string; height?: number; style?: React.CSSProperties }) {
  return <span className="skeleton" aria-hidden="true" style={{ display: "block", width: width ?? "100%", height, ...style }} />;
}

export function PageLoading({ label }: { label: string }) {
  return (
    <div className="page-loading" aria-busy="true" aria-label={label}>
      <Skeleton width={120} height={12} />
      <Skeleton width={260} height={26} />
      <Skeleton width="60%" height={14} />
      <div style={{ height: 12 }} />
      <Skeleton height={120} />
      <Skeleton height={120} />
    </div>
  );
}

/* ---------------------------------------------------------------- Status */

const STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "" },
  validated: { label: "Ready", tone: "active" },
  queued: { label: "Queued", tone: "active" },
  processing: { label: "Running", tone: "active" },
  running: { label: "Running", tone: "active" },
  completed: { label: "Done", tone: "ok" },
  failed: { label: "Failed", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "warn" },
  active: { label: "Active", tone: "ok" },
  archived: { label: "Archived", tone: "" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "" };
  return <span className={`badge ${s.tone}`}>{s.label}</span>;
}

/* ---------------------------------------------------------------- Dialog */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  title,
  children,
  footer,
  onClose,
  size,
  initialFocus,
  locked,
}: {
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  size?: "wide" | "medium" | "xl";
  /** CSS selector inside the dialog to focus first. */
  initialFocus?: string;
  /** Hide the close button and ignore Escape (for work that cannot be interrupted). */
  locked?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first =
      (initialFocus ? node?.querySelector<HTMLElement>(initialFocus) : null) ??
      node?.querySelector<HTMLElement>(".dialog-body " + FOCUSABLE) ??
      node?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        if (!lockedRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstEl) {
        event.preventDefault();
        lastEl.focus();
      } else if (!event.shiftKey && document.activeElement === lastEl) {
        event.preventDefault();
        firstEl.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      previous?.focus?.();
    };
  }, [initialFocus]);

  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(e) => !locked && e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`dialog${size ? ` ${size}` : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          {locked ? null : (
            <button type="button" className="banner-close" aria-label="Close" onClick={onClose}>
              <X aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="dialog-body" tabIndex={-1}>{children}</div>
        {footer ? <div className="dialog-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------- Confirm + toast */

interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface FeedbackApi {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  toast: (text: string, action?: Toast["action"]) => void;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (text: string, action?: Toast["action"]) => {
      const id = ++seq.current;
      setToasts((list) => [...list.slice(-2), { id, text, action }]);
      window.setTimeout(() => dismiss(id), action ? 8000 : 4000);
    },
    [dismiss],
  );

  function settle(ok: boolean) {
    pending?.resolve(ok);
    setPending(null);
  }

  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {pending ? (
        <Dialog
          title={pending.title}
          onClose={() => settle(false)}
          initialFocus=".dialog-foot .btn"
          footer={
            <>
              <button type="button" className="btn" onClick={() => settle(false)}>
                {pending.cancelLabel ?? "Cancel"}
              </button>
              <button
                type="button"
                className={pending.danger ? "btn danger-solid" : "btn primary"}
                onClick={() => settle(true)}
              >
                {pending.confirmLabel}
              </button>
            </>
          }
        >
          {pending.body ? <div>{pending.body}</div> : null}
        </Dialog>
      ) : null}
      {createPortal(
        <div className="toast-region" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              <span>{t.text}</span>
              {t.action ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    t.action?.run();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              ) : null}
              <button type="button" className="banner-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
                <X aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback must be used inside FeedbackProvider");
  return ctx;
}

/* ---------------------------------------------------------------- Help tip on table headers */

export function HeaderHelp({ text }: { text: string }) {
  return (
    <span className="th-help" title={text} aria-label={text} role="img">
      <Info aria-hidden="true" />
    </span>
  );
}
