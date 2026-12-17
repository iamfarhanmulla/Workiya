"use client";

import Icon from "@/components/Icon";
import CopyButton from "@/components/CopyButton";
import { fmtDate } from "@/lib/format";
import { HEALTH, INDUSTRY_LABELS, lastSeenLabel } from "@/lib/platform";
import CompanyBadge from "../../_components/CompanyBadge";
import { planLabel } from "../../_components/companyForm";

const num = (n) => (typeof n === "number" ? n.toLocaleString("en-IN") : n ?? "—");

// Viewing needs a Company Admin who has joined and an active company.
const canViewAs = (company) => company.AdminState === "ACTIVE" && Boolean(company.IsActive);

export function ViewAsButton({ company, onClick }) {
  const canView = canViewAs(company);
  return (
    <button
      type="button"
      className="wk-btn wk-btn--secondary"
      onClick={onClick}
      disabled={!canView}
      title={canView ? undefined : "The company needs an active Company Admin who has joined"}
    >
      <Icon name="visibility" />
      View as admin
    </button>
  );
}

// Users against the plan's limit, and this month's activities.
function MiniStats({ data, t }) {
  const { seats, stats } = data;
  return (
    <div className="wk-boxes wk-co-boxes">
      <div>
        <b>{num(seats.used)}</b>
        <small>{seats.limit == null ? "users · no limit" : `of ${num(seats.limit)} users`}</small>
      </div>
      <div>
        <b>{num(stats.visitsThisMonth)}</b>
        <small>{`${t("activity.plural")} this month`}</small>
      </div>
    </div>
  );
}

// The code people type with their username or email to sign in (the company Key).
function CompanyCode({ code }) {
  if (!code) return null;
  return (
    <span className="wk-co-code">
      <span className="wk-mono">{code}</span>
      <CopyButton text={code} label="Copy company code" compact />
    </span>
  );
}

function detailRows({ company, stats, roles }, t) {
  return [
    ["Contact email", company.ContactEmail],
    ["Contact phone", company.ContactPhone],
    ["Address", [company.Address, company.City, company.Country].filter(Boolean).join(", ")],
    ["Company code", company.Key && <CompanyCode code={company.Key} />],
    ["People", `${roles.admins} admin · ${roles.managers} managers · ${roles.employees} employees`],
    [t("account.plural"), num(stats.clients)],
    ["Last sign-in", lastSeenLabel(stats.lastSignInAt)],
    ["Customer since", fmtDate(company.CreatedAtUtc)],
  ];
}

function Details({ data, t }) {
  return (
    <>
      <h3 className="wk-co-kv-title">Details</h3>
      <dl className="wk-co-kv">
        {detailRows(data, t).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

// The left column: badge, name, plan and status, two numbers, details, Edit and (de)activate.
// data: GET /companies/:id/overview; t: the company's terminology.
export default function CompanyProfile({
  data, t, busy, onEdit, onToggle,
}) {
  const { company } = data;
  const health = HEALTH[company.Health] || HEALTH.ACTIVE;
  const sub = [INDUSTRY_LABELS[company.Industry], company.City].filter(Boolean).join(" · ");
  return (
    <section className="wk-card wk-co-profile" aria-labelledby="company-name">
      <span className={`wk-co-profile-badge${company.IsActive ? " is-active" : ""}`}>
        <CompanyBadge id={company.Id} name={company.Name} size="xl" />
      </span>
      <h2 className="wk-co-profile-name" id="company-name">{company.Name}</h2>
      {sub && <p className="wk-co-profile-sub">{sub}</p>}
      <div className="wk-co-pills">
        <span className="wk-pill wk-pill--accent wk-pill--plain">
          {company.PlanName || planLabel(company.Plan)}
        </span>
        <span className={`wk-pill wk-pill--${health.tone}`}>{health.label}</span>
      </div>
      <MiniStats data={data} t={t} />
      <Details data={data} t={t} />
      <div className="wk-co-profile-actions">
        <button type="button" className="wk-btn wk-btn--primary wk-btn--sm" onClick={onEdit}>
          <Icon name="edit" size={16} />
          Edit
        </button>
        <button
          type="button"
          className={`wk-btn wk-btn--secondary wk-btn--sm${company.IsActive ? " wk-co-bad" : ""}`}
          onClick={onToggle}
          disabled={busy}
        >
          <Icon name={company.IsActive ? "block" : "check_circle"} size={16} />
          {company.IsActive ? "Deactivate" : "Activate"}
        </button>
      </div>
    </section>
  );
}
