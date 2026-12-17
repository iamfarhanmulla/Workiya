import Link from "next/link";
import Icon from "@/components/Icon";
import { ownAction } from "./detailModel";

const sentBackBy = (day) => `Sent back${day.reviewedBy ? ` by ${day.reviewedBy.name}` : ""}`;

// The person's own report: the manager's note when it was sent back, and the link to fix,
// edit or send it.
export default function OwnReportNote({ day }) {
  const action = ownAction(day);
  const sentBack = day.status === "SENT_BACK";
  if (!action && !sentBack) return null;
  return (
    <div className={`wk-banner ${sentBack ? "wk-banner--warning" : "wk-banner--info"}`}>
      <Icon name={sentBack ? "undo" : "info"} size={18} />
      <div className="wk-dr-own">
        <div>
          <strong>{sentBack ? sentBackBy(day) : "You can still change this report"}</strong>
          {sentBack && day.reviewNote && <span>{day.reviewNote}</span>}
        </div>
        {action && (
          <Link href={action.href} className="wk-btn wk-btn--primary wk-btn--sm">
            <Icon name="edit" />
            {action.label}
          </Link>
        )}
      </div>
    </div>
  );
}
