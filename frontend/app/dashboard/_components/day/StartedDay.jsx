import Link from "next/link";
import Icon from "@/components/Icon";
import { fmtMinutes, fmtTime } from "@/lib/workDays";
import AddVisit from "./AddVisit";
import ProgressRing from "./ProgressRing";
import useNow from "./useNow";
import { dayKind, minutesSince } from "./dayCardModel";

function Counts({ visits, labels }) {
  const byType = visits?.byType || [];
  return (
    <ul className="wk-rd-counts" aria-label={`${labels.activities} done by type`}>
      {byType.map((b) => (
        <li key={b.code || b.plural}>
          <b>{b.count}</b>
          <small>{b.count === 1 ? b.singular : b.plural}</small>
        </li>
      ))}
      <li>
        <b>{visits?.extra ?? 0}</b>
        <small>Extra</small>
      </li>
    </ul>
  );
}

function Progress({ day, labels }) {
  const visits = day.visits || {};
  if (dayKind(day.dayType) !== "FIELD") {
    return day.meetingNote ? <p className="wk-rd-note">{day.meetingNote}</p> : null;
  }
  const planned = visits.planned || 0;
  return (
    <div className="wk-rd-progress">
      {planned > 0 && (
        <ProgressRing
          done={visits.plannedDone || 0}
          total={planned}
          label={`${visits.plannedDone || 0} of ${planned} planned done`}
        />
      )}
      <Counts visits={visits} labels={labels} />
    </div>
  );
}

// The day is running: time since the start (ticking), plan progress and the End day button.
export default function StartedDay({ day, labels }) {
  const now = useNow();
  const started = [`Started ${fmtTime(day.startedAt)}`, day.travelMode?.name, day.dayType?.name]
    .filter(Boolean).join(" · ");
  const where = dayKind(day.dayType) === "FIELD" ? "on the field" : "at work";
  return (
    <div className="wk-rd-body">
      <div className="wk-rd-live">
        <Icon name="timer" size={26} />
        <div className="wk-rd-grow">
          <strong>{`${fmtMinutes(minutesSince(day.startedAt, now))} ${where}`}</strong>
          <small>{started}</small>
        </div>
        <Link
          href={`/dashboard/daily-reports/end?id=${day.id}`}
          className="wk-btn wk-btn--secondary"
        >
          <Icon name="stop_circle" />
          End day
        </Link>
      </div>
      <Progress day={day} labels={labels} />
      {dayKind(day.dayType) === "FIELD" && (
        <div className="wk-rd-addvisit">
          <AddVisit />
        </div>
      )}
      {day.companions?.length > 0 && (
        <p className="wk-rd-muted">
          {`Working with ${day.companions.map((p) => p.name).join(", ")}`}
        </p>
      )}
    </div>
  );
}
