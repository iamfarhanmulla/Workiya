"use client";

import Link from "next/link";
import RowButton from "@/components/RowButton";
import PersonCell from "@/components/PersonCell";
import {
  HEALTH, INDUSTRY_LABELS, MODULE_SHORT, lastSeenLabel,
} from "@/lib/platform";
import { companyLocation, planLabel } from "./companyForm";

const SHOWN_MODULES = 3;

// actions: { onView, onEdit, onToggle, onDelete }; without them only Modules is offered (the
// dashboard's short list).
function CompanyActions({ company, actions }) {
  return (
    <div className="wk-row-actions">
      <Link
        href={`/dashboard/companies/${company.Id}`}
        className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
        aria-label={`Open ${company.Name}`}
        title="Open"
      >
        <span className="material-symbols-outlined" aria-hidden="true">open_in_new</span>
      </Link>
      <Link
        href={`/dashboard/companies/${company.Id}?tab=access`}
        className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
        aria-label={`Modules of ${company.Name}`}
        title="Modules & access"
      >
        <span className="material-symbols-outlined" aria-hidden="true">tune</span>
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
        <span className="wk-tag" title={modules.slice(SHOWN_MODULES).join(", ")}>
          {`+${extra}`}
        </span>
      )}
    </div>
  );
}

// People against the plan's limit: a bar that turns amber from 90%.
function Seats({ count = 0, limit }) {
  if (!limit) return <span>{count}</span>;
  const share = Math.min(1, count / limit);
  return (
    <div className="wk-seats">
      <span className="wk-seats-bar" aria-hidden="true">
        <span
          className={share >= 0.9 ? "is-near" : ""}
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </span>
      <span>{`${count} / ${limit}`}</span>
    </div>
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
      <table className="wk-table">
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
                  <PersonCell name={c.Name} sub={subline(c)} square />
                </Link>
              </td>
              <td>{c.PlanName || planLabel(c.Plan)}</td>
              <td><ModuleTags modules={c.Modules} /></td>
              <td><Seats count={c.SeatCount ?? c.TotalUsers} limit={c.UserLimit} /></td>
              <td className="wk-nowrap">{lastSeenLabel(c.LastSignInAt)}</td>
              <td><HealthPill health={c.Health} /></td>
              <td className="col-actions"><CompanyActions company={c} actions={actions} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
