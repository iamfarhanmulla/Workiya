"use client";

import { useState } from "react";
import { ChangePlanModal } from "@/app/dashboard/permissions/_components/PlanModals";
import { priceLabel, userLimitLabel } from "@/lib/plans";

function SeatMeter({ seats }) {
  if (seats.limit === null) {
    return <p className="wk-help">{`${seats.used} people · this plan has no user limit.`}</p>;
  }
  const share = Math.min(1, seats.used / seats.limit);
  return (
    <div className="wk-seat-meter">
      <div className="wk-seat-meter-top">
        <b>{`${seats.used} of ${seats.limit} users`}</b>
        <span>{seats.left === 0 ? "Full" : `${seats.left} places left`}</span>
      </div>
      <span className="wk-seats-bar wk-seats-bar--wide" aria-hidden="true">
        <span
          className={share >= 0.9 ? "is-near" : ""}
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </span>
    </div>
  );
}

// The plan, people against its limit, and Change plan. modules: useCompanyModules(...).
export default function PlanTab({ page, modules, onChanged }) {
  const [changing, setChanging] = useState(false);
  const plan = modules.view?.plan;
  return (
    <section className="wk-card" aria-labelledby="plan-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="plan-title">{plan ? `${plan.name} plan` : "Plan"}</h2>
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          disabled={!plan}
          onClick={() => setChanging(true)}
        >
          Change plan
        </button>
      </div>
      <div className="wk-card-bd wk-plan-tab">
        {plan && <p>{`${priceLabel(plan)} per user a month · ${userLimitLabel(plan)}`}</p>}
        <SeatMeter seats={page.seats} />
        <div className="wk-banner wk-banner--info" role="note">
          <span className="material-symbols-outlined" aria-hidden="true">info</span>
          <span>
            When the limit is reached, nobody can be added, invited, imported or switched back on
            until the plan changes. Switching someone off frees their place.
          </span>
        </div>
      </div>
      {changing && (
        <ChangePlanModal
          current={plan.code}
          busy={modules.busy}
          onClose={() => setChanging(false)}
          onSave={async (code) => {
            if (await modules.changePlan(code)) {
              setChanging(false);
              onChanged();
            }
          }}
        />
      )}
    </section>
  );
}
