"use client";

import Icon from "@/components/Icon";
import { priceLabel, userLimitLabel } from "@/lib/plans";
import { companiesLabel } from "./usePlans";

// A steady look per card position (prototype: seedling, rocket, skyscraper, bank). The most
// used plan always gets the accent tile.
const LOOKS = Object.freeze([
  { icon: "eco", tone: "gr" },
  { icon: "rocket_launch", tone: "or" },
  { icon: "apartment", tone: "acc" },
  { icon: "account_balance", tone: "bl" },
]);

export function planLook(index, featured) {
  const look = LOOKS[index % LOOKS.length];
  return featured ? { ...look, tone: "acc" } : look;
}

function Feature({ on, children }) {
  return (
    <li className={on ? "" : "is-off"}>
      <Icon name={on ? "check" : "close"} size={16} />
      {children}
      <span className="wk-sr">{on ? " (included)" : " (not included)"}</span>
    </li>
  );
}

// One plan (prototype .plan): icon tile, price per person, companies on it, then the user
// limit and every optional module, ticked when included. featured: the most used plan.
export default function PlanCard({
  plan, modules, index = 0, featured, onEdit,
}) {
  const included = new Set(plan.modules);
  const optional = modules.filter((m) => !m.core);
  const look = planLook(index, featured);
  const classes = ["wk-card", "wk-ctl-plan", featured && "is-featured",
    !plan.isActive && "is-inactive"];
  return (
    <article className={classes.filter(Boolean).join(" ")} aria-labelledby={`plan-${plan.id}`}>
      {featured && (
        <span className="wk-ctl-plan-rib">
          {`Most used · ${companiesLabel(plan.companyCount)}`}
        </span>
      )}
      <span className={`wk-tile wk-tile--lg wk-tile--${look.tone}`} aria-hidden="true">
        <Icon name={look.icon} size={20} />
      </span>
      <h3 id={`plan-${plan.id}`}>
        {plan.name}
        {!plan.isActive && <span className="wk-tag">Hidden</span>}
      </h3>
      <p className="wk-ctl-plan-desc">{plan.description || " "}</p>
      <div className="wk-ctl-plan-price">
        {priceLabel(plan)}
        {plan.pricePerUser !== null && <small> / person / month</small>}
      </div>
      <p className="wk-ctl-plan-desc">{companiesLabel(plan.companyCount)}</p>
      <ul className="wk-ctl-plan-list">
        <li>
          <Icon name="check" size={16} />
          {userLimitLabel(plan)}
        </li>
        <li>
          <Icon name="check" size={16} />
          People, clients and visits
        </li>
        {optional.map((m) => (
          <Feature key={m.key} on={included.has(m.key)}>{m.name}</Feature>
        ))}
      </ul>
      <div className="wk-ctl-plan-foot">
        <button type="button" className="wk-btn wk-btn--secondary wk-btn--sm" onClick={onEdit}>
          <Icon name="edit" size={16} />
          Edit plan
        </button>
      </div>
    </article>
  );
}
