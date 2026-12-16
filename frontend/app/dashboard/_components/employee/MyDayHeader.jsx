import Link from "next/link";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import { fmtTime } from "../../activities/_components/activityConfig";
import { greeting } from "../dashboardStats";

const CRUMBS = [{ label: "Dashboards" }, { label: "My day" }];
const TODAY_FORMAT = { weekday: "long", day: "numeric", month: "long" };

function nextNote(next, activity, now) {
  if (!next) return null;
  const word = activity.toLowerCase();
  const time = fmtTime(next.dueAtUtc);
  return new Date(next.dueAtUtc) < now
    ? `next ${word} was due at ${time}`
    : `next ${word} at ${time}`;
}

// "Good morning, Priya" with the name highlighted, today's date and when the next
// activity is due. canAdd: the person may create activities (Role access).
export default function MyDayHeader({
  firstName, labels, next, canAdd,
}) {
  const now = new Date();
  const title = (
    <>
      {greeting(now.getHours())}
      {firstName && (
        <>
          {", "}
          <span className="wk-hl">{firstName}</span>
        </>
      )}
    </>
  );
  const sub = [now.toLocaleDateString("en-IN", TODAY_FORMAT), nextNote(next, labels.activity, now)]
    .filter(Boolean)
    .join(" · ");
  return (
    <PageHeader title={title} sub={sub} crumbs={CRUMBS}>
      {canAdd && (
        <Link href="/dashboard/activities" className="wk-btn wk-btn--secondary">
          <Icon name="add" />
          {`New ${labels.activity}`}
        </Link>
      )}
    </PageHeader>
  );
}
