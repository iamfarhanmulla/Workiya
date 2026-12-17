"use client";

import PersonCell from "@/components/PersonCell";
import { EmptyState, Meter } from "@/components/DataStates";
import { avatarTone, completionTone } from "../dashboardStats";

function RepRow({ rep }) {
  const open = rep.planned - rep.done - rep.missed;
  return (
    <tr>
      <td>
        <PersonCell name={rep.name} sub={`${open} still to do`} tone={avatarTone(rep.id)} />
      </td>
      <td className="num">{rep.planned}</td>
      <td className="num"><b>{rep.done}</b></td>
      <td>
        <div className="wk-sd-meter">
          <Meter pct={rep.pct} tone={completionTone(rep.pct)} label={`${rep.pct}%`} showLabel />
        </div>
      </td>
      <td className="num">{rep.missed}</td>
    </tr>
  );
}

// Today per person (from byRep): planned, done, completion and missed, best first.
export default function TeamTable({ reps, plural, repLabel }) {
  if (!reps.length) {
    return (
      <EmptyState
        icon="event_busy"
        title={`No ${plural} due today`}
        text="Planned work for today will show here, person by person."
      />
    );
  }
  return (
    <div className="wk-table-wrap wk-sd-table">
      <table className="wk-table">
        <thead>
          <tr>
            <th>{repLabel}</th>
            <th className="num">Planned</th>
            <th className="num">Done</th>
            <th className="wk-sd-col-meter">Completion</th>
            <th className="num">Missed</th>
          </tr>
        </thead>
        <tbody>
          {reps.map((r) => <RepRow key={r.id} rep={r} />)}
        </tbody>
      </table>
    </div>
  );
}
