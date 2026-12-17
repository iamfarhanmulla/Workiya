import Link from "next/link";
import Icon from "@/components/Icon";
import { fmtDay } from "@/lib/workDays";

// The manager sent the day back: their note and a Fix and send again button.
export default function SentBackDay({ day, words }) {
  const who = day.reviewedBy?.name || "Your manager";
  return (
    <div className="wk-rd-body">
      <div className="wk-banner wk-banner--warning" role="status">
        <Icon name="undo" size={18} />
        <div className="wk-rd-grow">
          <strong>{`${words.singular} for ${fmtDay(day.date, true)} was sent back`}</strong>
          {day.reviewNote && (
            <p>
              <b>{`${who}: `}</b>
              {`"${day.reviewNote}"`}
            </p>
          )}
          <Link
            href={`/dashboard/daily-reports/end?id=${day.id}`}
            className="wk-btn wk-btn--secondary"
          >
            <Icon name="edit" />
            Fix and send again
          </Link>
        </div>
      </div>
    </div>
  );
}
