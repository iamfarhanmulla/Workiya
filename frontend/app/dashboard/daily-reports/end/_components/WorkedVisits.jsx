import StatTile from "@/components/StatTile";
import { fmtMinutes, fmtTime } from "@/lib/workDays";
import { minutesSince } from "@/app/dashboard/_components/day/dayCardModel";

// Worked minutes: the server's figure once the day has ended, else start to now.
function worked(day, now) {
  if (day.workedMinutes !== null && day.workedMinutes !== undefined && day.endedAt) {
    return day.workedMinutes;
  }
  return minutesSince(day.startedAt, now);
}

// Hours worked and visits done (planned / extra) at the top of the end page.
export default function WorkedVisits({ day, labels, now = new Date() }) {
  const v = day.visits || {};
  const until = day.endedAt ? fmtTime(day.endedAt) : "now";
  const parts = [
    v.planned ? `${v.plannedDone ?? 0} of ${v.planned} planned` : null,
    v.extra ? `${v.extra} extra` : null,
  ].filter(Boolean);
  return (
    <div className="wk-rd-two">
      <StatTile
        label="Worked"
        value={fmtMinutes(worked(day, now))}
        note={`${fmtTime(day.startedAt)} – ${until}`}
      />
      <StatTile label={labels.activities} value={v.done ?? 0} note={parts.join(" · ") || null} />
    </div>
  );
}
