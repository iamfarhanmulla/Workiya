"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import RowButton from "@/components/RowButton";
import {
  HEALTH, INDUSTRY_LABELS, MODULE_SHORT, lastSeenLabel,
} from "@/lib/platform";
import { CompanyCell } from "./CompanyBadge";
import { companyLocation, planLabel } from "./companyForm";

const SHOWN_MODULES = 2;
const NEAR_LIMIT = 0.9;

// actions: { onView, onEdit, onToggle, onDelete }; without them only Open and Modules are
// offered (the dashboard's short list).
function CompanyActions({ company, actions }) {
  return (
    <div className="wk-row-actions">
      <Link
        href={`/dashboard/companies/${company.Id}`}
        className="wk-btn wk-btn--secondary wk-btn--sm"
        aria-label={`Open ${company.Name}`}
      >
        Open
      </Link>
      <Link
        href={`/dashboard/companies/${company.Id}?tab=access`}
        className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
        aria-label={`Modules of ${company.Name}`}
        title="Modules & access"
      >
        <Icon name="tune" size={17} />
      </Link>
      {actions && (
        <>
          <RowButton icon="visibility" label="View" onClick={() => actions.onView(company)} />
          <RowButton icon="edit" label="Edit" onClick={() => actions.onEdit(company)} />
          <RowButton
            icon={company.IsActive ? "block" : "check_circle"}
            label={company.IsActive ? "Deactivate" : "Activate"}
            onClick={() => actions.onToggle(company)}
          />
          <RowButton
            icon="delete"
            label="Delete"
            danger
            onClick={() => actions.onDelete(company.Id)}
          />
        </>
      )}
    </div>
  );
}

function ModuleTags({ modules = [] }) {
  if (modules.length === 0) return <span className="wk-muted">Core only</span>;
  const extra = modules.length - SHOWN_MODULES;
  return (
    <div className="wk-tag-row">
      {modules.slice(0, SHOWN_MODULES).map((m) => (
        <span key={m} className="wk-tag">{MODULE_SHORT[m] || m}</span>
      ))}
      {extra > 0 && (
        <span
          className="wk-tag"
          title={modules.slice(SHOWN_MODULES).map((m) => MODULE_SHORT[m] || m).join(", ")}
        >
          {`+${extra}`}
        </span>
      )}
    </div>
  );
}

// People against the plan's limit: a meter that turns amber from 90%.
function SeatMeterCell({ count, limit }) {
  const used = Number(count) || 0;
  if (!limit) return <span className="wk-co-meter">{`${used} · no limit`}</span>;
  const share = Math.min(1, used / limit);
  return (
    <span className={`wk-co-meter${share >= NEAR_LIMIT ? " is-hot" : ""}`}>
      <span className="wk-co-meter-bar" aria-hidden="true">
        <i style={{ width: `${Math.round(share * 100)}%` }} />
      </span>
      {`${used} / ${limit}`}
    </span>
  );
}

function HealthPill({ health }) {
  const info = HEALTH[health] || HEALTH.ACTIVE;
  return <span className={`wk-pill wk-pill--${info.tone}`}>{info.label}</span>;
}

function subline(company) {
  return [INDUSTRY_LABELS[company.Industry], companyLocation(company) || company.Key]
    .filter(Boolean).join(" · ");
}

export default function CompaniesTable({ companies, actions }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-co-table">
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col">Plan</th>
            <th scope="col">Modules</th>
            <th scope="col">Users</th>
            <th scope="col">Last sign-in</th>
            <th scope="col">Status</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {companies.map((c) => (
            <tr key={c.Id}>
              <td>
                <Link href={`/dashboard/companies/${c.Id}`} className="wk-row-link">
                  <CompanyCell id={c.Id} name={c.Name} sub={subline(c)} />
                </Link>
              </td>
              <td>
                <span className="wk-pill wk-pill--neutral wk-pill--plain">
                  {c.PlanName || planLabel(c.Plan)}
                </span>
              </td>
              <td><ModuleTags modules={c.Modules} /></td>
              <td><SeatMeterCell count={c.SeatCount ?? c.TotalUsers} limit={c.UserLimit} /></td>
              <td className="wk-muted">{lastSeenLabel(c.LastSignInAt)}</td>
              <td><HealthPill health={c.Health} /></td>
              <td className="col-actions"><CompanyActions company={c} actions={actions} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
