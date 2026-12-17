"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useCan } from "@/hooks/useCan";
import { useHasModule } from "@/hooks/useHasModule";
import { byRep, summarize } from "./dashboardStats";
import {
  REVIEW_PAGE_SIZE, TODAY_PAGE_SIZE, usePendingReviews, useStaffReports, useTodayActivities,
} from "./useDashboardData";
import DayCard from "./day/DayCard";
import DashboardHeader from "./staff/DashboardHeader";
import DashCard from "./staff/DashCard";
import FieldTimeline, { TimelineLegend } from "./staff/FieldTimeline";
import ReportTiles from "./staff/ReportTiles";
import ReviewQueue from "./staff/ReviewQueue";
import StaffHero from "./staff/StaffHero";
import StaffKpis from "./staff/StaffKpis";
import TeamTable from "./staff/TeamTable";

// Reports cards follow the same gating as the Reports menu entry.
function useShowReports() {
  const hasModule = useHasModule();
  const can = useCan();
  return hasModule("REPORTS") && can("REPORTS", "VIEW");
}

function headerDetail(today, reviews, people, plural) {
  if (today.loading || today.failed) return "";
  const who = `${people} ${people === 1 ? "person has" : "people have"} ${plural} today`;
  return reviews.loading || reviews.failed ? who : `${who}, ${reviews.total} waiting for review`;
}

function TopCards({ data, words, labels }) {
  const {
    today, stats, people, reviews, reports, showReports,
  } = data;
  if (today.loading) return <SkeletonRows rows={1} tiles />;
  return (
    <div className={`wk-sd-top${showReports ? "" : " wk-sd-top--4"}`}>
      <StaffHero
        label={labels.hero}
        stats={stats}
        items={today.items}
        people={people}
        plural={words.plural}
      />
      <StaffKpis stats={stats} people={people} reviewsTotal={reviews.total} />
      {showReports && <ReportTiles reports={reports} plural={words.plural} />}
    </div>
  );
}

function TodayCards({ data, words, labels }) {
  const { today, reps, reviews } = data;
  const more = reviews.total > REVIEW_PAGE_SIZE ? ` (showing newest ${REVIEW_PAGE_SIZE})` : "";
  const empty = <EmptyState icon="event_busy" title={`No ${words.plural} due today`} />;
  return (
    <>
      <div className="wk-sd-grid">
        <DashCard
          id="dash-timeline"
          title="Field timeline"
          sub={`Today, by person · each ${words.singular} when it was done or is due`}
          action={<TimelineLegend />}
        >
          {today.loading && <SkeletonRows rows={4} />}
          {!today.loading && (today.items.length
            ? <div className="wk-card-bd"><FieldTimeline items={today.items} words={words} /></div>
            : empty)}
        </DashCard>
        <DashCard
          id="dash-reviews"
          title="Waiting for review"
          sub={`Newest first${more}`}
          action={(
            <Link href="/dashboard/activities" className="wk-lnk">
              Open queue
              <Icon name="arrow_forward" size={16} />
            </Link>
          )}
        >
          <ReviewQueue reviews={reviews} />
        </DashCard>
      </div>
      <DashCard
        id="dash-reps"
        title={labels.team}
        sub="Planned, done and missed per person · best completion first"
      >
        {today.loading
          ? <SkeletonRows rows={4} />
          : <TeamTable reps={reps} plural={words.plural} repLabel={labels.rep} />}
      </DashCard>
    </>
  );
}

function dashWords(t, manager) {
  const words = {
    singular: t("activity.singular").toLowerCase(),
    plural: t("activity.plural").toLowerCase(),
  };
  const labels = {
    hero: manager ? `Team ${words.plural}` : `${t("activity.plural")} done`,
    team: manager ? "Your team today" : `${t("rep.plural")} today`,
    rep: t("rep.singular"),
  };
  return { words, labels };
}

// The Company Admin's and the Manager's dashboard: today's plan against the clock, KPI
// cards, the field timeline, the review queue and today per person. The API scopes every
// list (a Manager sees their team), so one component serves both roles.
export default function StaffDashboard({ t, roleCode, firstName }) {
  const hasModule = useHasModule();
  const showReports = useShowReports();
  const today = useTodayActivities();
  const reviews = usePendingReviews(true);
  const reports = useStaffReports(showReports);
  const manager = roleCode === "MANAGER";
  const { words, labels } = dashWords(t, manager);
  const reps = byRep(today.items);
  // People with work today; work nobody is assigned to is not a person.
  const people = reps.filter((r) => r.id !== "unassigned").length;
  const data = {
    today, stats: summarize(today.items), reps, people, reviews, reports, showReports,
  };

  return (
    <>
      <DashboardHeader
        crumb={manager ? "My team" : "Overview"}
        firstName={firstName}
        detail={headerDetail(today, reviews, people, words.plural)}
      >
        {showReports && (
          <Link href="/dashboard/reports" className="wk-btn wk-btn--soft">
            <Icon name="bar_chart" />
            Reports
          </Link>
        )}
      </DashboardHeader>
      {/* Managers do field work too, so they start, end and send their own day. */}
      {manager && hasModule("DAILY_REPORTS") && <DayCard t={t} />}
      {today.failed && <LoadError what={`today's ${words.plural}`} onRetry={today.reload} />}
      {!today.failed && (
        <>
          {today.total > today.items.length && (
            <div className="wk-banner wk-banner--info wk-sd-banner" role="status">
              <Icon name="info" size={20} />
              <div>{`Counts use the first ${TODAY_PAGE_SIZE} of ${today.total} due today.`}</div>
            </div>
          )}
          <TopCards data={data} words={words} labels={labels} />
          <TodayCards data={data} words={words} labels={labels} />
        </>
      )}
    </>
  );
}
