"use client";

import StatTile from "@/components/StatTile";
import { fmtDate } from "@/lib/format";
import { lastSeenLabel } from "@/lib/platform";
import { CHECKLIST_TEXT, doneCount } from "./checklist";

function Checklist({ steps }) {
  return (
    <section className="wk-card" aria-labelledby="checklist-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="checklist-title">Setup checklist</h2>
        <span className="wk-card-sub">{`${doneCount(steps)} of ${steps.length} done`}</span>
      </div>
      <ul className="wk-checklist">
        {steps.map((step) => {
          const [title, hint] = CHECKLIST_TEXT[step.key] || [step.key, ""];
          return (
            <li key={step.key} className={step.done ? "is-done" : ""}>
              <span className="material-symbols-outlined" aria-hidden="true">
                {step.done ? "check_circle" : "radio_button_unchecked"}
              </span>
              <span>
                <b>{title}</b>
                <small>{hint}</small>
              </span>
              <span className="wk-sr">{step.done ? "Done" : "Not done yet"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Details({ company, roles }) {
  const rows = [
    ["Contact email", company.ContactEmail],
    ["Contact phone", company.ContactPhone],
    ["Address", [company.Address, company.City, company.Country].filter(Boolean).join(", ")],
    ["Key", company.Key],
    ["People", `${roles.admins} admin · ${roles.managers} managers · ${roles.employees} employees`],
    ["Added", fmtDate(company.CreatedAtUtc)],
  ];
  return (
    <section className="wk-card" aria-labelledby="details-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="details-title">Company details</h2>
      </div>
      <dl className="wk-audit-facts wk-card-bd">
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>
        ))}
      </dl>
    </section>
  );
}

// Numbers, the setup checklist and the company's details.
export default function OverviewTab({ page }) {
  const { stats } = page;
  return (
    <>
      <div className="wk-kpis">
        <StatTile icon="group" label="People" value={stats.people} />
        <StatTile icon="storefront" label="Clients" value={stats.clients} />
        <StatTile icon="task_alt" label="Visits this month" value={stats.visitsThisMonth} />
        <StatTile icon="login" label="Last sign-in" value={lastSeenLabel(stats.lastSignInAt)} />
      </div>
      <div className="wk-dash-grid">
        <Checklist steps={page.checklist} />
        <Details company={page.company} roles={page.roles} />
      </div>
    </>
  );
}
