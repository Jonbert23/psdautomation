import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, X } from "lucide-react";
import { api } from "../lib/api";

/** How long after closing the reminder it comes back, while Photoshop is still missing. */
export const PHOTOSHOP_REMINDER_MS = 10 * 60 * 1000;

/**
 * "Photoshop was not found" as a popup: shown when the app opens without Photoshop, then again every 10 minutes
 * after it is closed, until Photoshop is set. Never over Studio (a reminder that comes due there waits until you
 * leave it) and not on Settings, where the location is set. It sits in the top-right corner over the page without
 * blocking it or taking the keyboard focus; the whole card opens Settings, × or Escape closes it.
 */
export function PhotoshopReminder({ paused }: { paused: boolean }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  /** When the reminder may show next; 0 = as soon as possible. */
  const [dueAt, setDueAt] = useState(0);

  useEffect(() => {
    if (!open || paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".dialog-backdrop")) close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (paused || open) return;
    let alive = true;
    const check = () => {
      api()
        .dashboard()
        .then((d) => alive && !d.photoshopReady && setOpen(true))
        .catch(() => undefined);
    };
    const wait = Math.max(0, dueAt - Date.now());
    const t = setTimeout(check, wait);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [paused, open, dueAt]);

  const close = () => {
    setOpen(false);
    setDueAt(Date.now() + PHOTOSHOP_REMINDER_MS);
  };
  if (!open || paused) return null;
  return createPortal(
    <div className="ps-reminder" role="alert">
      <button
        type="button"
        className="ps-reminder-main"
        onClick={() => {
          close();
          navigate("/settings#photoshop");
        }}
      >
        <AlertTriangle className="ps-reminder-icon" aria-hidden="true" />
        <span className="ps-reminder-body">
          <span className="ps-reminder-title">Photoshop was not found</span>
          <span className="ps-reminder-text">Click to set its location in Settings.</span>
        </span>
      </button>
      <button type="button" className="banner-close" aria-label="Close" onClick={close}>
        <X aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
