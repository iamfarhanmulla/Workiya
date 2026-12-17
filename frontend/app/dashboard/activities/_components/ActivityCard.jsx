"use client";

import Icon from "@/components/Icon";
import { PriorityTag, REVIEW_STATUS, StatusPill } from "@/components/status";
import RowButton from "@/components/RowButton";
import { fmtDate, initials, isOverdue } from "./activityConfig";
import StatusMoveButtons from "./StatusMoveButtons";

// The client (with an icon tile) and the activity type under it, like the prototype plan rows.
function CardClient({ activity }) {
  if (!activity.accountName && !activity.activityTypeName) return null;
  return (
    <div className="wk-act-card-client">
      <span className="wk-tile wk-tile--sm wk-tile--acc" aria-hidden="true">
        <Icon name={activity.accountName ? "storefront" : "category"} size={15} />
      </span>
      <div className="wk-field-name">
        <div className="wk-person-name">{activity.accountName || activity.activityTypeName}</div>
        {activity.accountName && activity.activityTypeName && (
          <div className="wk-person-meta">{activity.activityTypeName}</div>
        )}
      </div>
    </div>
  );
}

function CardFooter({ activity }) {
  const overdue = isOverdue(activity);
  return (
    <div className="wk-act-card-ft">
      {activity.dueAtUtc ? (
        <span className={`wk-act-card-due${overdue ? " is-overdue" : ""}`}>
          <Icon name="event" size={14} />
          {`${overdue ? "Overdue · " : ""}${fmtDate(activity.dueAtUtc)}`}
        </span>
      ) : <span />}
      <span className="wk-person" title={activity.assignedToName}>
        <span className="wk-avatar wk-avatar--xs" aria-hidden="true">
          {initials(activity.assignedToName)}
        </span>
        <span className="wk-person-meta">{activity.assignedToName}</span>
      </span>
    </div>
  );
}

export default function ActivityCard({
  activity, isStaff, moves, onView, onEdit, onDelete, onMove,
}) {
  const review = activity.latestSubmission?.reviewStatus;
  return (
    <article className="wk-card wk-act-card">
      <div className="wk-act-card-top">
        <span className="wk-mono wk-muted">{`#${activity.id}`}</span>
        <PriorityTag priority={activity.priority} />
      </div>
      <h3 className="wk-act-card-title">{activity.title}</h3>
      <CardClient activity={activity} />
      {review && <div><StatusPill status={review} map={REVIEW_STATUS} /></div>}
      <CardFooter activity={activity} />
      <div className="wk-act-card-actions">
        <RowButton icon="visibility" label="View" onClick={() => onView(activity)} />
        {isStaff && <RowButton icon="edit" label="Edit" onClick={() => onEdit(activity)} />}
        {isStaff && (
          <RowButton icon="delete" label="Delete" danger onClick={() => onDelete(activity)} />
        )}
        <StatusMoveButtons compact moves={moves} onMove={(status) => onMove(activity, status)} />
      </div>
    </article>
  );
}
