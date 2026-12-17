"use client";

import PersonCell from "@/components/PersonCell";
import { EmptyState } from "@/components/DataStates";
import { shortDay } from "@/lib/months";
import { CoverageMeter, rate } from "./ReportCharts";

const REP_COLUMNS = ["Target", "Completed", "Missed", "Open"];

export function RepCoverageTable({ reps, labels }) {
  if (reps.length === 0) {
    return (
      <EmptyState
        icon="groups"
        title={`No ${labels.activities.toLowerCase()} yet`}
        text={`Assign ${labels.reps} to ${labels.accounts.toLowerCase()} and generate a plan.`}
      />
    );
  }
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">{labels.rep}</th>
            <th scope="col" className="num">{labels.accounts}</th>
            {REP_COLUMNS.map((c) => <th key={c} scope="col" className="num">{c}</th>)}
            <th scope="col">Coverage</th>
            <th scope="col" className="num">Approved</th>
          </tr>
        </thead>
        <tbody>
          {reps.map((rep) => (
            <tr key={rep.userId}>
              <td><PersonCell name={rep.userName} /></td>
              <td className="num">{rep.accounts}</td>
              <td className="num">{rep.target || rep.scheduled}</td>
              <td className="num">{rep.completed}</td>
              <td className={`num${rep.missed ? " wk-po-bad" : ""}`}>{rep.missed}</td>
              <td className="num">{rep.open}</td>
              <td className="wk-po-meter-cell">
                <CoverageMeter value={rep.coveragePercent} showLabel />
              </td>
              <td className="num">{rate(rep.approvalPercent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NotVisitedTable({ rows, labels }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon="verified"
        title="Everyone was visited"
        text={`Every assigned ${labels.account.toLowerCase()} has a completed `
          + `${labels.activity.toLowerCase()} this month.`}
      />
    );
  }
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">{labels.account}</th>
            <th scope="col">{labels.rep}</th>
            <th scope="col" className="num">Per month</th>
            <th scope="col">{`Last ${labels.activity.toLowerCase()}`}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.userId}-${row.accountId}`}>
              <td className="is-primary">{row.accountName}</td>
              <td><PersonCell name={row.userName} /></td>
              <td className="num">{row.visitsPerMonth ?? "—"}</td>
              <td>
                {row.lastVisitAt
                  ? <span className="wk-po-soft">{shortDay(row.lastVisitAt)}</span>
                  : <span className="wk-pill wk-pill--warn">Never</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
