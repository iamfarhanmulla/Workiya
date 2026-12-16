import Icon from "@/components/Icon";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import CardHead from "./CardHead";
import { fmtDayTime } from "./myDayStats";

function UpcomingItem({ activity }) {
  return (
    <li className="wk-tl-e">
      <span className="wk-tile wk-tile--sm wk-tile--acc" aria-hidden="true">
        <Icon name="event" />
      </span>
      <div className="wk-myday-tl-main">
        <small>{fmtDayTime(activity.dueAtUtc)}</small>
        <b>{activity.accountName || activity.title}</b>
        {activity.activityTypeName && <small>{activity.activityTypeName}</small>}
      </div>
    </li>
  );
}

function Body({ list, shown, plural }) {
  if (list.loading) return <SkeletonRows rows={4} />;
  if (list.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what={`upcoming ${plural}`} onRetry={list.reload} />
      </div>
    );
  }
  if (!list.data?.length) {
    return (
      <EmptyState
        icon="event_upcoming"
        title="Nothing planned yet"
        text={`No ${plural} are planned for you in the next 7 days.`}
      />
    );
  }
  return (
    <ul className="wk-card-bd wk-myday-list">
      {list.data.slice(0, shown).map((a) => <UpcomingItem key={a.id} activity={a} />)}
    </ul>
  );
}

function subtitle(list, plural) {
  if (!list.data?.length) return "Next 7 days";
  return `Next 7 days · ${list.data.length} ${plural}`;
}

// "Coming up": the person's next activities after today, as a timeline.
export default function ComingUp({ list, shown, labels }) {
  const plural = labels.activities.toLowerCase();
  return (
    <section className="wk-card" aria-labelledby="myday-up-title">
      <CardHead id="myday-up-title" title="Coming up" sub={subtitle(list, plural)} />
      <Body list={list} shown={shown} plural={plural} />
    </section>
  );
}
