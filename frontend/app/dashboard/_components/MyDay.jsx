"use client";

import { useMemo } from "react";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { useCan } from "@/hooks/useCan";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useHasModule } from "@/hooks/useHasModule";
import { isOwnActivity } from "../activities/_components/activityConfig";
import { useTodayActivities } from "./useDashboardData";
import { byDue, nextUp } from "./employee/myDayStats";
import {
  RECENT_REPORTS, UPCOMING_SHOWN, useMyRecentReports, useMyStats, useMyUpcoming,
} from "./employee/useMyDayData";
import MyDayHeader from "./employee/MyDayHeader";
import MyDayHero from "./employee/MyDayHero";
import MyDayKpis from "./employee/MyDayKpis";
import PlanToday from "./employee/PlanToday";
import RecentReports from "./employee/RecentReports";
import ComingUp from "./employee/ComingUp";
import DayCard from "./day/DayCard";

// Today's hero and plan list share one load of today's activities.
function TodayBlocks({
  today, mine, next, stats, labels,
}) {
  const plural = labels.activities.toLowerCase();
  if (today.failed) {
    return <LoadError what={`today's ${plural}`} onRetry={today.reload} />;
  }
  if (today.loading) {
    return <div className="wk-card wk-myday-hero"><SkeletonRows rows={5} /></div>;
  }
  return (
    <MyDayHero items={mine} next={next} bars={stats.data?.bars ?? null} labels={labels} />
  );
}

// A field person's own dashboard: today's plan and progress, their month and review totals,
// their latest reports and what is coming up. Every number is their own (API scoped).
export default function MyDay({ t }) {
  const user = useCurrentUser();
  const can = useCan();
  const hasModule = useHasModule();
  const today = useTodayActivities();
  const stats = useMyStats(user?.id);
  const recent = useMyRecentReports(user?.id);
  const upcoming = useMyUpcoming(user?.id);
  const labels = { activity: t("activity.singular"), activities: t("activity.plural") };
  const mine = useMemo(
    () => today.items.filter((a) => isOwnActivity(a, user)).sort(byDue),
    [today.items, user],
  );
  const next = nextUp(mine);
  const done = mine.filter((a) => a.status === "Completed").length;
  const planned = mine.filter((a) => a.status !== "Cancelled").length;
  const ready = !today.loading && !today.failed;

  return (
    <>
      <MyDayHeader
        firstName={user?.firstName}
        labels={labels}
        next={ready ? next : null}
        canAdd={can("VISITS", "ADD") && !user?.viewAs}
      />
      {hasModule("DAILY_REPORTS") && <DayCard t={t} />}
      <div className="wk-myday-top">
        <TodayBlocks today={today} mine={mine} next={next} stats={stats} labels={labels} />
        <MyDayKpis stats={stats} labels={labels} />
      </div>
      <div className="wk-myday-lists">
        {ready ? (
          <PlanToday
            items={mine}
            done={done}
            planned={planned}
            nextId={next?.id}
            labels={labels}
          />
        ) : today.loading && <div className="wk-card"><SkeletonRows rows={5} /></div>}
        <RecentReports list={recent} count={RECENT_REPORTS} />
        <ComingUp list={upcoming} shown={UPCOMING_SHOWN} labels={labels} />
      </div>
    </>
  );
}
