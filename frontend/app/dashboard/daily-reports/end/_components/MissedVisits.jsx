import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";
import { MISSED_REASONS, missedVisits } from "./endDayModel";

function MissedRow({ visit, entry, onChange }) {
  const id = `missed-${visit.activityId}`;
  const where = [visit.client?.typeName, visit.area].filter(Boolean).join(" · ");
  return (
    <li className="wk-rd-missed">
      <label htmlFor={id} className="wk-label">
        <b>{visit.client?.name || "Planned visit"}</b>
        {where && <small>{` · ${where}`}</small>}
      </label>
      <select
        id={id}
        className="wk-select"
        value={entry.choice}
        onChange={(e) => onChange({ ...entry, choice: e.target.value })}
      >
        <option value="">Why wasn&apos;t it done?</option>

        {MISSED_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {entry.choice === "Other" && (
        <input
          className="wk-input"
          aria-label={`Other reason for ${visit.client?.name || "this visit"}`}
          maxLength={200}
          value={entry.other}
          onChange={(e) => onChange({ ...entry, other: e.target.value })}
        />
      )}
    </li>
  );
}

// One reason per planned visit that was not done (only days with visits expected ask).
export default function MissedVisits({
  day, reasons, onChange, labels,
}) {
  const missed = missedVisits(day);
  if (missed.length === 0 || !day.dayType?.visitsExpected) return null;
  const word = lowerWord(missed.length === 1 ? labels.activity : labels.activities);
  const title = `${missed.length} planned ${word} not done`;
  return (
    <section className="wk-banner wk-banner--warning wk-rd-missed-box" aria-label={title}>
      <div className="wk-rd-grow">
        <strong>{title}</strong>
        <ul className="wk-rd-list">
          {missed.map((v) => (
            <MissedRow
              key={v.activityId}
              visit={v}
              entry={reasons[v.activityId] || { choice: "", other: "" }}
              onChange={(entry) => onChange({ ...reasons, [v.activityId]: entry })}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
