"use client";

import Link from "next/link";
import { HEALTH, INDUSTRY_LABELS } from "@/lib/platform";
import { initials } from "@/lib/format";

// View as admin, Edit, Activate / Deactivate.
function HeroActions({
  company, canView, busy, onEdit, onToggle, onViewAs,
}) {
  return (
    <div className="wk-actions">
      <button
        type="button"
        className="wk-btn wk-btn--secondary"
        onClick={onViewAs}
        disabled={!canView}
        title={canView ? undefined : "The company needs an active Company Admin who has joined"}
      >
        <span className="material-symbols-outlined" aria-hidden="true">visibility</span>
        View as admin
      </button>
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
  );
}

// The company's name, plan and status, with Edit and (de)activate.
export default function CompanyHero({
  company, onEdit, onToggle, onViewAs, busy,
}) {
  // Viewing needs a Company Admin who has joined and an active company.
  const canView = company.AdminState === "ACTIVE" && company.IsActive;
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
        <HeroActions
          company={company}
          canView={canView}
          busy={busy}
          onEdit={onEdit}
          onToggle={onToggle}
          onViewAs={onViewAs}
        />
      </div>
    </div>
  );
}
