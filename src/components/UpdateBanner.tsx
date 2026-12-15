import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import type { AppUpdateStatus } from "@shared/appVersion";
import { api } from "../lib/api";

export function UpdateBanner() {
  const [status, setStatus] = useState<AppUpdateStatus | null>(null);
  const [hiddenFor, setHiddenFor] = useState("");

  useEffect(() => {
    if (!window.api?.updates) return;
    return window.api.updates.onStatus(setStatus);
  }, []);

  if (!status) return null;
  const key = `${status.phase}:${status.version}`;
  if (hiddenFor === key) return null;

  return (
    <div className="update-banner" role="status">
      <Download aria-hidden="true" />
      <span>
        {status.phase === "downloading"
          ? `Downloading SHUZEE ${status.version ?? ""} · ${status.percent}%`
          : `SHUZEE ${status.version} is ready. Save your work, then restart to finish updating.`}
      </span>
      {status.phase === "ready" ? (
        <button className="btn sm primary" type="button" onClick={() => void api().updates.restart()}>
          Restart now
        </button>
      ) : null}
      <button type="button" className="banner-close" aria-label="Hide update message" onClick={() => setHiddenFor(key)}>
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
