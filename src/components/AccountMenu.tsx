import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BarChart3, CreditCard, LogOut, UserRound } from "lucide-react";
import { api } from "../lib/api";
import { initials } from "../lib/format";
import { useLicense, useLicenseStatus } from "../lib/LicenseContext";
import type { UserProfile } from "@shared/licenseGrant";
import type { DashboardPayload } from "../vite-env";
import { Dialog } from "./kit";

function expiryText(iso: string | null | undefined): string {
  if (!iso) return "No end date";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "No end date";
  const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
  if (days < 0) return "Ended";
  if (days <= 7) return `Ends in ${days} day${days === 1 ? "" : "s"}`;
  return `Renews ${date.toLocaleDateString()}`;
}

export function AccountMenu({ active, onNavigate }: { active: boolean; onNavigate: (to: string) => void }) {
  const license = useLicenseStatus();
  const { logout } = useLicense();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ left: 0, bottom: 0 });
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [usageOpen, setUsageOpen] = useState(false);

  useEffect(() => {
    let cancel = false;
    api()
      .auth.profile()
      .then((next) => !cancel && setProfile(next))
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>(".menu-item")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        anchorRef.current?.focus();
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const items = [...(menuRef.current?.querySelectorAll<HTMLElement>(".menu-item") ?? [])];
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = event.key === "ArrowDown" ? index + 1 : index - 1;
        items[(next + items.length) % items.length]?.focus();
        event.preventDefault();
      }
    }
    function onDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !anchorRef.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  function toggle() {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (rect) setPlace({ left: rect.right + 10, bottom: Math.max(12, window.innerHeight - rect.bottom) });
    setOpen((v) => !v);
  }

  function go(to: string) {
    setOpen(false);
    onNavigate(to);
  }

  const name = profile?.displayName || license.email?.split("@")[0] || "Account";
  const email = profile?.email || license.email || "";
  const planName = profile?.planName || license.planName || "No plan";
  const expiry = expiryText(profile?.expiresAt || license.expiresAt);
  const endingSoon = /Ends in|Ended/.test(expiry);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`nav-link account-trigger${active || open ? " active" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${name}`}
        onClick={toggle}
      >
        <span className="avatar" aria-hidden="true">
          {initials(name)}
        </span>
        <span className="account-trigger-text">
          <strong>{name}</strong>
          <span>{planName}</span>
        </span>
      </button>
      {open
        ? createPortal(
            <div ref={menuRef} className="popover" role="menu" aria-label="Account" style={{ left: place.left, bottom: place.bottom }}>
              <div className="popover-head">
                <strong>{name}</strong>
                {email ? <span>{email}</span> : null}
                <div className="plan-line">
                  <span className="badge plain">{planName}</span>
                  <span className={endingSoon ? "hint field-error" : "hint"}>{expiry}</span>
                </div>
              </div>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go("/account")}>
                <UserRound aria-hidden="true" />
                Account details
              </button>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go("/account#billing")}>
                <CreditCard aria-hidden="true" />
                Plan and billing
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setOpen(false);
                  setUsageOpen(true);
                }}
              >
                <BarChart3 aria-hidden="true" />
                Usage
              </button>
              <div className="menu-sep" role="separator" />
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setOpen(false);
                  void logout();
                }}
              >
                <LogOut aria-hidden="true" />
                Sign out
              </button>
            </div>,
            document.body,
          )
        : null}
      {usageOpen ? <UsageDialog onClose={() => setUsageOpen(false)} /> : null}
    </>
  );
}

function UsageDialog({ onClose }: { onClose: () => void }) {
  const [stats, setStats] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api()
      .dashboard()
      .then(setStats)
      .catch((err: Error) => setError(err.message));
  }, []);

  const rows: [string, number][] = stats
    ? [
        ["Layouts", stats.profileCount],
        ["Orders waiting", stats.pendingOrders],
        ["Runs finished", stats.completedJobs],
        ["Runs failed", stats.failedJobs],
      ]
    : [];

  return (
    <Dialog
      title="Usage on this PC"
      onClose={onClose}
      footer={
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      }
    >
      {error ? <p className="field-error">{error}</p> : null}
      {!stats && !error ? <p>Loading…</p> : null}
      {stats ? (
        <ul className="account-stats">
          {rows.map(([label, value]) => (
            <li key={label}>
              <span>{label}</span>
              <strong className="num">{value}</strong>
            </li>
          ))}
        </ul>
      ) : null}
    </Dialog>
  );
}
