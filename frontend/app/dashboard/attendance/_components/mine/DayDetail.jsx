import Link from "next/link";
import Icon from "@/components/Icon";
import { DayStatusPill, pillClass } from "@/components/days/DayBits";
import {
  MARK_META, fmtDay, fmtMinutes, fmtTime,
} from "@/lib/workDays";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";

function times(mark) {
  if (!mark.startedAt) return null;
  return [`${fmtTime(mark.startedAt)} – ${fmtTime(mark.endedAt)}`,
    mark.workedMinutes !== null && mark.workedMinutes !== undefined
      ? fmtMinutes(mark.workedMinutes) : null,
    mark.dayType].filter(Boolean).join(" · ");
}

const toneOf = (meta) => (meta.tone === "today" ? "info" : meta.tone);

function emptyText(cell) {
  if (cell.future) return "Still to come.";
  if (cell.weekOff) return "Week off.";
  return "No report for this day.";
}

// The picked day: its mark, times, report status and a link to open the report.
export default function DayDetail({ cell, mark, words }) {
  if (!cell) return null;
  const meta = mark?.mark ? MARK_META[mark.mark] : null;
  const line = mark ? times(mark) : null;
  return (
    <section className="wk-card wk-rd-detail" aria-live="polite" aria-label="Selected day">
      <div className="wk-rd-detail-hd">
        <h2 className="wk-rd-h3">{fmtDay(cell.date, true)}</h2>
        {meta && <span className={pillClass(toneOf(meta))}>{meta.label}</span>}
      </div>
      <p className="wk-rd-muted">{line || emptyText(cell)}</p>
      {mark?.late && (
        <p className="wk-rd-muted">
          <Icon name="schedule" size={14} />
          {" Late start"}
        </p>
      )}
      {mark?.dayId && (
        <div className="wk-rd-detail-ft">
          {mark.status && <DayStatusPill status={mark.status} />}
          <Link href={`/dashboard/daily-reports/${mark.dayId}`} className="wk-lnk">
            {`Open ${lowerWord(words.singular)}`}
            <Icon name="arrow_forward" size={15} />
          </Link>
        </div>
      )}
    </section>
  );
}
