import { FormEvent, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Loader2, RefreshCw } from "lucide-react";
import { PlanPicker } from "../components/PlanPicker";
import { Banner, PageHeader, PageLoading, useFeedback } from "../components/kit";
import { api } from "../lib/api";
import { HeroBanner } from "../components/hero";
import { useLicense } from "../lib/LicenseContext";
import type { UserProfile } from "@shared/licenseGrant";
import type { BillingSubscription, Plan } from "@shared/plans";

function roleLabel(role: UserProfile["role"]): string {
  return role === "admin" ? "Administrator" : "Operator";
}

export function UserProfilePage() {
  const { hash } = useLocation();
  const { toast } = useFeedback();
  const { refresh, logout } = useLicense();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [subscription, setSubscription] = useState<BillingSubscription | null>(null);
  const [paymentPending, setPaymentPending] = useState(false);
  const [checking, setChecking] = useState(false);

  async function load() {
    const [next, billing] = await Promise.all([api().auth.profile(), api().billing.status()]);
    setProfile(next);
    setDisplayName(next.displayName);
    setSubscription(billing.subscription);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (profile && hash) requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }));
  }, [profile, hash]);

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const next = await api().auth.updateProfile({ displayName });
      setProfile(next);
      setDisplayName(next.displayName);
      toast("Name saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your name.");
    } finally {
      setSaving(false);
    }
  }

  async function subscribe(plan: Plan) {
    setError("");
    try {
      await api().billing.subscribe(plan.id);
      setPaymentPending(true);
      await refresh();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the payment page.");
    }
  }

  async function checkAgain() {
    setChecking(true);
    try {
      await refresh();
      await load();
    } finally {
      setChecking(false);
    }
  }

  if (!profile && !error) return <PageLoading label="Loading account" />;

  const expires = profile?.expiresAt ? new Date(profile.expiresAt) : null;
  const expiryLabel = expires ? expires.toLocaleDateString(undefined, { dateStyle: "long" }) : "No end date";
  const daysLeft = expires ? Math.ceil((expires.getTime() - Date.now()) / 86400000) : null;

  return (
    <>
      <PageHeader title="Account" />
      <HeroBanner
        compact
        art="account"
        eyebrow={profile?.planName ? `${profile.planName} plan` : "Account"}
        title={profile?.displayName ? `Hi, ${profile.displayName}` : "Your account"}
        actions={
          <button
            className="btn lg accent"
            type="button"
            onClick={() => document.getElementById("billing")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            Plan and billing
          </button>
        }
      >
        {expires ? (daysLeft !== null && daysLeft < 0 ? `Your plan ended on ${expiryLabel}.` : `Your plan runs until ${expiryLabel}.`) : "Pick a plan to keep producing after your free period."}
      </HeroBanner>
      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      <section className="card">
        <div className="card-head">
          <div>
            <h2>Profile</h2>
            <p>Signed in with Google as {profile?.email || "—"}.</p>
          </div>
        </div>
        <form className="card-body form-grid" onSubmit={(event) => void onSave(event)}>
          <div className="field">
            <label htmlFor="display-name">Display name</label>
            <input
              id="display-name"
              className="input"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="field">
            <span className="field-label">Account type</span>
            <span style={{ height: 32, display: "flex", alignItems: "center" }}>{profile ? roleLabel(profile.role) : "—"}</span>
          </div>
          <div className="btn-row span-2">
            <button className="btn primary" type="submit" disabled={saving || !profile || displayName.trim() === profile?.displayName}>
              {saving ? <Loader2 className="spin" aria-hidden="true" /> : null}
              Save name
            </button>
            <span className="spacer" style={{ flex: 1 }} />
            <button className="btn ghost" type="button" onClick={() => void logout()}>
              Sign out of this PC
            </button>
          </div>
        </form>
      </section>

      <section className="card" id="billing">
        <div className="card-head">
          <div>
            <h2>Plan and billing</h2>
            <p>
              {profile?.planName ? (
                <>
                  <strong>{profile.planName}</strong> · {daysLeft !== null && daysLeft <= 7 ? (
                    <span className="field-error">{daysLeft < 0 ? "ended" : `ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`} ({expiryLabel})</span>
                  ) : (
                    <>runs until {expiryLabel}</>
                  )}
                  . Paying adds time to the end of your current plan.
                </>
              ) : (
                "No plan yet. Pick one to keep producing after your free period."
              )}
            </p>
          </div>
        </div>
        <div className="card-body">
          {paymentPending ? (
            <Banner
              tone="info"
              title="Waiting for payment confirmation"
              onClose={() => setPaymentPending(false)}
              actions={
                <button className="btn sm" type="button" onClick={() => void checkAgain()} disabled={checking}>
                  {checking ? <Loader2 className="spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
                  Check again
                </button>
              }
            >
              After you pay in the browser it can take a minute for the new end date to show here.
            </Banner>
          ) : null}
          <PlanPicker currentPlanId={subscription?.status === "active" ? subscription.planId : null} onSelect={subscribe} />
        </div>
      </section>
    </>
  );
}
