import { useState } from "react";
import { Loader2 } from "lucide-react";
import { GoogleIcon } from "../components/GoogleIcon";
import { Brand } from "../components/BrandMark";
import { Banner } from "../components/kit";
import { useLicense } from "../lib/LicenseContext";

export function LoginPage() {
  const { startWebLogin, error, status } = useLicense();
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const [dismissed, setDismissed] = useState(false);

  async function onGoogle() {
    setLocalError("");
    setDismissed(false);
    setBusy(true);
    try {
      await startWebLogin();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Sign-in did not finish. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const replaced = status?.code === "session_replaced";
  const message =
    localError ||
    error ||
    (replaced ? status?.message : "") ||
    (status && !status.usable && status.signedIn ? status.message : "");

  return (
    <div className="auth-card">
      <Brand />
      <h1 id="auth-overlay-title">Sign in to SHUZEE</h1>
      <p>Use the Google account your shop's plan is linked to. A sign-in window opens where you choose the account.</p>
      {message && !dismissed ? (
        <Banner
          tone={replaced ? "warn" : "error"}
          title={replaced ? "Signed out on this PC" : "Could not sign in"}
          onClose={() => setDismissed(true)}
        >
          {message}
        </Banner>
      ) : null}
      <button className="btn google" type="button" onClick={() => void onGoogle()} disabled={busy}>
        {busy ? <Loader2 className="spin" aria-hidden="true" /> : <GoogleIcon />}
        {busy ? "Waiting for the sign-in window…" : "Continue with Google"}
      </button>
      {busy ? <p className="hint">Finish in the sign-in window. This screen updates by itself.</p> : <p className="hint">Another Google account? Choose it in the sign-in window.</p>}
      <div className="auth-foot">
        <span>A new account includes 30 days to try SHUZEE.</span>
      </div>
    </div>
  );
}
