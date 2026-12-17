import HeroCard from "@/components/HeroCard";
import { fmtTime, isOverdue } from "../../activities/_components/activityConfig";
import { summarize } from "../dashboardStats";
import { expectedByNow } from "./myDayStats";

function nextLine(next, planned, plural) {
  if (planned === 0) return `No ${plural} planned today.`;
  if (!next) return "Nothing left to do today.";
  const name = next.accountName || next.title;
  return [`Next: ${name}`, fmtTime(next.dueAtUtc), isOverdue(next) ? "overdue" : null]
    .filter(Boolean)
    .join(" · ");
}

function todayGoal(completion, expected, planned, plural) {
  return {
    label: (
      <>
        <b>Today&apos;s plan</b>
        {` ${planned} ${plural}`}
      </>
    ),
    right: `${completion}% done`,
    pct: completion,
    marker: expected,
    footRight: (
      <>
        {"Expected by now "}
        <b>{`${expected}%`}</b>
      </>
    ),
    ariaLabel: `${completion}% of today's plan done, ${expected}% expected by now`,
  };
}

const trackDelta = (onTrack) => (onTrack
  ? { value: "on track", dir: "up" }
  : { value: "behind", dir: "down" });

// The dark headline card: today's activities done of planned, the next one, a goal bar with
// an "expected by now" marker and completed-per-day bars (bars: null until they load).
export default function MyDayHero({
  items, next, bars, labels,
}) {
  const { byStatus, planned, completion } = summarize(items);
  const plural = labels.activities.toLowerCase();
  const expected = expectedByNow(items);
  const onTrack = completion >= expected;
  return (
    <HeroCard
      className="wk-myday-hero"
      label={`Today's ${plural}`}
      value={byStatus.Completed}
      unit={`of ${planned} done`}
      delta={planned > 0 ? trackDelta(onTrack) : null}
      compare={nextLine(next, planned, plural)}
      goal={planned > 0 ? todayGoal(completion, expected, planned, plural) : null}
      bars={bars}
      barsUnit={`${plural} done`}
    />
  );
}
