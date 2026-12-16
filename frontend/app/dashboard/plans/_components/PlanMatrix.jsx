"use client";

import Icon from "@/components/Icon";
import { companiesLabel, modulesLabel } from "./usePlans";

// A read-only tick tile (prototype .ck); the words are for screen readers.
export function Tick({ on }) {
  return (
    <span className={`wk-ctl-ck${on ? "" : " is-off"}`}>
      <Icon name="check" size={13} />
      <span className="wk-sr">{on ? "Included" : "Not included"}</span>
    </span>
  );
}

// The optional modules of each group (the core group is in every plan, so it is left out).
export function moduleGroups(groups, modules) {
  return groups
    .filter((g) => g.key !== "CORE")
    .map((g) => ({ ...g, list: modules.filter((m) => m.group === g.key && !m.core) }))
    .filter((g) => g.list.length > 0);
}

function GroupRows({ group, plans }) {
  return (
    <>
      <tr className="wk-ctl-mx-group">
        <td colSpan={plans.length + 1}>
          <Icon name="folder" size={15} />
          {group.label}
          <span className="wk-ctl-mx-group-n">{` · ${modulesLabel(group.list.length)}`}</span>
        </td>
      </tr>
      {group.list.map((m) => (
        <tr key={m.key}>
          <th scope="row">{m.comingSoon ? `${m.name} (coming soon)` : m.name}</th>
          {plans.map((p) => (
            <td key={p.id}><Tick on={p.modules.includes(m.key)} /></td>
          ))}
        </tr>
      ))}
    </>
  );
}

// Modules by plan (prototype #planMx): one column per plan, one row per optional module.
// Read only; Edit plan on a card changes what a plan includes.
export default function PlanMatrix({ plans, modules, groups }) {
  const grouped = moduleGroups(groups, modules);
  if (plans.length === 0 || grouped.length === 0) return null;
  return (
    <section className="wk-card wk-ctl-card" aria-labelledby="plan-matrix-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="plan-matrix-title">Modules by plan</h2>
          <p className="wk-card-sub">What each plan includes. Edit a plan to change it.</p>
        </div>
      </div>
      <div className="wk-table-wrap">
        <table className="wk-table wk-ctl-mx">
          <thead>
            <tr>
              <th scope="col">Module</th>
              {plans.map((p) => (
                <th scope="col" key={p.id}>
                  {p.name}
                  <small>{companiesLabel(p.companyCount)}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grouped.map((g) => <GroupRows key={g.key} group={g} plans={plans} />)}
          </tbody>
        </table>
      </div>
    </section>
  );
}
