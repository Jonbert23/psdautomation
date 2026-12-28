import { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { PlanPicker } from "../components/PlanPicker";
import { Brand } from "../components/BrandMark";
import { Banner } from "../components/kit";
import { useLicense } from "../lib/LicenseContext";
import { api } from "../lib/api";
import type { Plan } from "@shared/plans";

export function LicenseBlockedPage() {
  const { status, logout, refresh } = useLicense();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);

  async function subscribe(plan: Plan) {
    setError("");
    try {
      await api().billing.subscribe(plan.id);
      setPending(true);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the payment page. Try again.");
    }
  }

  async function check() {
    setChecking(true);
    try {
      await refresh();
    } finally {
      setChecking(false);
    }
  }

  if (status?.code === "suspended") {
    return (
      <div className="auth-card">
        <Brand />
        <h1 id="auth-overlay-title">This account is paused</h1>
        <p>
          {status.message || "Contact SHUZEE support to turn it back on."}
          {status.email ? (
            <>
              {" "}
              Signed in as <strong>{status.email}</strong>.
            </>
          ) : null}
        </p>
        <button className="btn" type="button" onClick={() => void check()} disabled={checking}>
          {checking ? <Loader2 className="spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
          {checking ? "Checking…" : "Check again"}
        </button>
        <div className="auth-foot">
          <span style={{ flex: 1 }}>Using another account?</span>
          <button className="link-btn" type="button" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-card wide">
      <Brand />
      <h1 id="auth-overlay-title">Choose a plan to keep using SHUZEE</h1>
      <p>
        {status?.message ||
          "Your free period has ended. Pick a plan to continue. Longer plans cost less per month."}
        {status?.email ? (
          <>
            {" "}
            Signed in as <strong>{status.email}</strong>.
          </>
        ) : null}
      </p>
      {error ? (
        <Banner tone="error" title="Payment did not start" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {pending ? (
        <Banner
          tone="info"
          title="Waiting for payment confirmation"
          actions={
            <button className="btn sm" type="button" onClick={() => void check()} disabled={checking}>
              {checking ? <Loader2 className="spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
              Check again
            </button>
          }
        >
          After you pay in the browser, it can take a minute for the payment to be confirmed. This screen unlocks as soon as it is.
        </Banner>
      ) : null}
      <PlanPicker onSelect={subscribe} />
      <div className="auth-foot">
        <span style={{ flex: 1 }}>Already paid on another device?</span>
        <button className="link-btn" type="button" onClick={() => void check()} disabled={checking}>
          {checking ? "Checking…" : "Refresh license"}
        </button>
        <span aria-hidden="true">·</span>
        <button className="link-btn" type="button" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
