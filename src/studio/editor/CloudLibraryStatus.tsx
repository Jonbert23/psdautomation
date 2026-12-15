import { RefreshCw, WifiOff } from "lucide-react";
import { syncCloudLibrary, useCloudLibrary } from "../cloudLibrary";

function ago(iso: string | null): string {
  if (!iso) return "not yet";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString();
}

/** One quiet line above a library panel: how fresh the online library is, and a way to check for new items. */
export function CloudLibraryStatus() {
  const s = useCloudLibrary();
  if (!s.loaded || (!s.assets.length && !s.templates.length && !s.offline)) return null;
  return (
    <p className={s.offline ? "cloud-status off" : "cloud-status"} role="status">
      {s.offline ? <WifiOff aria-hidden="true" /> : null}
      <span>{s.offline ? "Offline: new items show when you're back online." : s.syncing ? "Checking for new items…" : `New items checked ${ago(s.syncedAt)}`}</span>
      <button type="button" className="link-btn" onClick={() => void syncCloudLibrary()} disabled={s.syncing} aria-label="Check for new library items">
        <RefreshCw aria-hidden="true" className={s.syncing ? "spin" : undefined} />
      </button>
    </p>
  );
}
