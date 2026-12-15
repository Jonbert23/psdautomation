import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { PLANS, formatPeso, planPayLabel, type Plan } from "@shared/plans";
import { api } from "../lib/api";

export function PlanPicker({
  currentPlanId,
  onSelect,
}: {
  currentPlanId?: string | null;
  onSelect: (plan: Plan) => Promise<void>;
}) {
  const [busyId, setBusyId] = useState("");
  const [plans, setPlans] = useState<Plan[]>(PLANS);

  useEffect(() => {
    let cancel = false;
    api()
      .billing.plans()
      .then((next) => {
        if (!cancel && Array.isArray(next) && next.length > 0) setPlans(next);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);

  async function choose(plan: Plan) {
    setBusyId(plan.id);
    try {
      await onSelect(plan);
    } finally {
      setBusyId("");
    }
  }

  // Feature the plan with the biggest discount instead of a hard-coded id.
  const featuredId = [...plans].sort((a, b) => b.discountPercent - a.discountPercent)[0]?.id;

  return (
    <div className="plan-grid">
      {plans.map((plan) => {
        const current = currentPlanId === plan.id;
        const busy = busyId === plan.id;
        const monthly = formatPeso(Math.round(plan.amount / plan.months));
        const featured = plan.id === featuredId && plan.discountPercent > 0;
        return (
          <article key={plan.id} className={`plan-card${featured ? " featured" : ""}${current ? " current" : ""}`}>
            <div className="plan-heading">
              <p className="eyebrow">{plan.name}</p>
              {current ? (
                <span className="badge ok">Current plan</span>
              ) : plan.discountPercent > 0 ? (
                <span className="badge active plain">Save {plan.discountPercent}%</span>
              ) : null}
            </div>
            <h3>{formatPeso(plan.amount)}</h3>
            {plan.months > 1 ? (
              <p className="plan-compare">
                <s>{formatPeso(plan.compareAmount)}</s>
                {monthly} per month
              </p>
            ) : (
              <p className="plan-compare">One payment, 1 month</p>
            )}
            {plan.blurb ? <p className="muted">{plan.blurb}</p> : null}
            <ul className="plan-features">
              {plan.features.map((feature) => (
                <li key={feature}>
                  <Check aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
            <button
              className={featured ? "btn primary" : "btn"}
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void choose(plan)}
            >
              {busy ? <Loader2 className="spin" aria-hidden="true" /> : null}
              {busy ? "Opening payment…" : current ? "Extend this plan" : planPayLabel(plan)}
            </button>
          </article>
        );
      })}
    </div>
  );
}
