"use client";

import Link from "next/link";
import { HEALTH, INDUSTRY_LABELS } from "@/lib/platform";
import { initials } from "@/lib/format";

// The company's name, plan and status, with Edit and (de)activate.
export default function CompanyHero({
  company, onEdit, onToggle, busy,
}) {
  const health = HEALTH[company.Health] || HEALTH.ACTIVE;
  const plan = `${company.PlanName || company.Plan} plan`;
  const sub = [INDUSTRY_LABELS[company.Industry], company.City, plan].filter(Boolean).join(" · ");
  return (
    <div className="wk-company-hero">
      <Link href="/dashboard/companies" className="wk-back-link">
        <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
        Companies
      </Link>
      <div className="wk-company-hero-main">
        <span className="wk-company-avatar" aria-hidden="true">{initials(company.Name)}</span>
        <div className="wk-company-hero-text">
          <h1 className="wk-page-title">
            {company.Name}
            <span className={`wk-pill wk-pill--${health.tone}`}>{health.label}</span>
          </h1>
          <p className="wk-page-sub">{sub}</p>
        </div>
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn--secondary" onClick={onEdit}>
            <span className="material-symbols-outlined" aria-hidden="true">edit</span>
            Edit
          </button>
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            onClick={onToggle}
            disabled={busy}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              {company.IsActive ? "block" : "check_circle"}
            </span>
            {company.IsActive ? "Deactivate" : "Activate"}
          </button>
        </div>
      </div>
    </div>
  );
}
