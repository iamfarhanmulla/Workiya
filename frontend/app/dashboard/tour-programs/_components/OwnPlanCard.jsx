import Link from "next/link";
import Icon from "@/components/Icon";
import { Meter } from "@/components/DataStates";
import { pillClass } from "@/components/days/DayBits";
import { TOUR_STATUS, fmtDayList, firstName } from "@/lib/tourPrograms";
import { jointByPerson } from "./reviewModel";

function JointDays({ days }) {
  const people = jointByPerson(days);
  if (!people.length) return null;
  const count = days.length;
  return (
    <div className="wk-tpr-joint">
      <span className="wk-tile wk-tile--sm wk-tile--acc" aria-hidden="true">
        <Icon name="group" />
      </span>
      <div>
        <b>{`${count} joint working ${count === 1 ? "day" : "days"}`}</b>
        {" from your team's plans"}
        <small className="wk-muted">
          {people.map((p) => `${firstName(p.user.name)} ${fmtDayList(p.dates)}`).join(" · ")}
        </small>
      </div>
    </div>
  );
}

// A Manager's own plan for the month: status, days planned and the joint working days their
// team planned with them, with a link to plan it. own: the list's `own`; singular: the word.
export default function OwnPlanCard({ own, singular }) {
  const meta = TOUR_STATUS[own.status] || { label: own.status, tone: "neutral" };
  const pct = own.workingDays ? Math.round((own.plannedDays / own.workingDays) * 100) : 0;
  const reviewer = own.reviewer
    ? `${own.reviewer.name}${own.reviewer.designation ? ` (${own.reviewer.designation})` : ""}`
    : "a company admin";
  return (
    <section className="wk-card" aria-labelledby="tpr-own-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="tpr-own-title">{`Your own ${singular}`}</h2>
          <div className="wk-card-sub">{`Goes to ${reviewer}`}</div>
        </div>
        <span className={pillClass(meta.tone)}>{meta.label}</span>
      </div>
      <div className="wk-card-bd wk-tpr-own">
        <div className="wk-tpr-own-row">
          <span>Days planned</span>
          <b>{`${own.plannedDays ?? 0} of ${own.workingDays ?? 0}`}</b>
        </div>
        <Meter
          pct={Math.min(100, pct)}
          label={`${own.plannedDays ?? 0} of ${own.workingDays ?? 0} days planned`}
        />
        <JointDays days={own.teamJointDays || []} />
        <Link href="/dashboard/tour-program" className="wk-btn wk-btn--secondary">
          <Icon name="calendar_month" />
          {`Open my ${singular}`}
        </Link>
      </div>
    </section>
  );
}
