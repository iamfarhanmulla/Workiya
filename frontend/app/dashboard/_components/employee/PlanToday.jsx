import Icon from "@/components/Icon";
import { StatusPill } from "@/components/status";
import { EmptyState } from "@/components/DataStates";
import { fmtTime, isOverdue } from "../../activities/_components/activityConfig";
import CardHead from "./CardHead";

// One row of today's checklist. The tick box is decorative: the status pill says it in words.
function PlanItem({ activity, isNext }) {
  const done = activity.status === "Completed";
  const late = isOverdue(activity);
  const meta = [activity.activityTypeName, fmtTime(activity.dueAtUtc), isNext ? "next" : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="wk-li">
      <span className={`wk-myday-ck${done ? "" : " wk-myday-ck--off"}`} aria-hidden="true">
        <Icon name="check" size={13} stroke={3} />
      </span>
      <div className="wk-li-main">
        <b className={done ? "wk-myday-done" : undefined}>
          {activity.accountName || activity.title}
        </b>
        <small>
          {meta}
          {late && <span className="wk-myday-late">{meta ? " · overdue" : "overdue"}</span>}
        </small>
      </div>
      <StatusPill status={activity.status} />
    </li>
  );
}

// "My plan today": every activity due today in time order (items arrive sorted).
export default function PlanToday({
  items, done, planned, nextId, labels,
}) {
  const plural = labels.activities.toLowerCase();
  return (
    <section className="wk-card" aria-labelledby="myday-plan-title">
      <CardHead
        id="myday-plan-title"
        title="My plan today"
        sub={`${done} of ${planned} done`}
        href="/dashboard/activities"
        linkLabel={`All my ${plural}`}
      />
      {items.length ? (
        <ul className="wk-card-bd wk-myday-list">
          {items.map((a) => <PlanItem key={a.id} activity={a} isNext={a.id === nextId} />)}
        </ul>
      ) : (
        <EmptyState
          icon="event_available"
          title={`No ${plural} planned today`}
          text="Your manager hasn't planned anything for today yet."
        />
      )}
    </section>
  );
}
