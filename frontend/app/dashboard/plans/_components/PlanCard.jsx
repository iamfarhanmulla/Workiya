"use client";

import { priceLabel, userLimitLabel } from "@/lib/plans";

// One plan: price, user limit, every optional module (ticked when included) and how many
// companies use it. featured: the most used plan.
export default function PlanCard({
  plan, modules, featured, onEdit,
}) {
  const included = new Set(plan.modules);
  const optional = modules.filter((m) => !m.core);
  const companies = plan.companyCount === 1 ? "1 company" : `${plan.companyCount} companies`;
  const classes = ["wk-plan-card", featured && "is-featured", !plan.isActive && "is-inactive"];
  return (
    <article className={classes.filter(Boolean).join(" ")} aria-labelledby={`plan-${plan.id}`}>
      {featured && <span className="wk-plan-badge">Most used</span>}
      <h3 id={`plan-${plan.id}`}>
        {plan.name}
        {!plan.isActive && <span className="wk-tag" style={{ marginLeft: 8 }}>Hidden</span>}
      </h3>
      <p>{plan.description || " "}</p>
      <div className="wk-plan-price">
        {priceLabel(plan)}
        {plan.pricePerUser !== null && <small> / user / month</small>}
      </div>
      <div className="wk-plan-limit">{userLimitLabel(plan)}</div>
      <ul className="wk-plan-list">
        <li>
          <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
          People, clients and visits
        </li>
        {optional.map((m) => (
          <li key={m.key} className={included.has(m.key) ? "" : "is-off"}>
            <span className="material-symbols-outlined" aria-hidden="true">
              {included.has(m.key) ? "check_circle" : "remove"}
            </span>
            {m.name}
            <span className="wk-visually-hidden">
              {included.has(m.key) ? " (included)" : " (not included)"}
            </span>
          </li>
        ))}
      </ul>
      <div className="wk-plan-foot">
        <span>{companies}</span>
        <button type="button" className="wk-btn wk-btn--secondary wk-btn--sm" onClick={onEdit}>
          Edit plan
        </button>
      </div>
    </article>
  );
}
