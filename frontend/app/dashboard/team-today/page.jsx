"use client";

import { useMemo } from "react";
import PageHeader from "@/components/PageHeader";
import Paged from "@/components/Paged";
import Icon from "@/components/Icon";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import {
  BranchSelect, CompanyGate, NotAvailable,
} from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useBranches from "@/components/days/useBranches";
import dayWords from "@/components/days/dayWords";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useHasModule } from "@/hooks/useHasModule";
import { inSentence } from "@/lib/tourReview";
import useModuleOff from "@/components/days/useModuleOff";
import { fmtDay } from "@/lib/workDays";
import TeamTodayKpis from "./_components/TeamTodayKpis";
import TeamTodayTable from "./_components/TeamTodayTable";
import { StatusChips, TeamToolbar } from "./_components/TeamTodayFilters";
import useTeamToday from "./_components/useTeamToday";
import {
  chipCounts, chipsFor, designationsOf, filterRows,
} from "./_components/teamTodayModel";

const CRUMBS = [{ label: "Field work" }, { label: "Team today" }];

function HeaderFilters({ team, branches, t }) {
  const { filters, setFilter } = team;
  return (
    <>
      <select
        className="wk-select wk-toolbar-select"
        aria-label="Day"
        value={filters.day}
        onChange={(e) => setFilter("day", e.target.value)}
      >
        <option value="today">Today</option>
        <option value="yesterday">Yesterday</option>
      </select>
      <BranchSelect
        branches={branches}
        value={filters.branchId}
        onChange={(v) => setFilter("branchId", v)}
        t={t}
      />
    </>
  );
}

function TrackingNote() {
  return (
    <div className="wk-banner wk-banner--info">
      <Icon name="info" size={18} />
      <div>
        <b>Last activity</b>
        {" is the last thing the person did in WorKiya (start day, a visit or end day), with"
          + " its place. Tracking location all day in the background needs the mobile app,"
          + " which is planned for later."}
      </div>
    </div>
  );
}

// The Planned area column for a company with monthly plans, in the company's words; else null.
function usePlanColumn(t) {
  const on = useHasModule()("TOUR_PROGRAMS");
  if (!on) return null;
  const word = (key, fallback) => (t(key) && t(key) !== key ? t(key) : fallback);
  return {
    heading: `Planned ${inSentence(word("area.singular", "Area"))}`,
    clients: inSentence(word("account.plural", "Clients")),
  };
}

// KPIs, chips, the list card and the note, once the day has loaded.
function TeamBody({ team, words, plan }) {
  const { data, filters, setFilter } = team;
  const rows = useMemo(() => data?.rows || [], [data]);
  const counts = useMemo(() => chipCounts(rows, data?.kpis), [rows, data]);
  const designations = useMemo(() => designationsOf(rows), [rows]);
  const shown = filterRows(rows, filters);
  if (team.error) return <LoadError what="team today" detail="" onRetry={team.reload} />;
  if (!data) return <section className="wk-card"><SkeletonRows rows={6} /></section>;
  return (
    <>
      <TeamTodayKpis kpis={data.kpis} plural={words.plural} />
      <StatusChips
        chip={filters.chip}
        counts={counts}
        onChip={(c) => setFilter("chip", c)}
        chips={chipsFor(Boolean(plan))}
      />
      <section className="wk-card wk-field-list" aria-label="Team">
        <TeamToolbar filters={filters} setFilter={setFilter} designations={designations} />
        {shown.length === 0 ? <EmptyState icon="groups" title="Nobody matches" /> : (
          <Paged items={shown} resetKey={JSON.stringify(filters)}>
            {(page) => (
              <TeamTodayTable rows={page} sentLabel={`${words.singular} sent`} plan={plan} />
            )}
          </Paged>
        )}
      </section>
      <TrackingNote />
    </>
  );
}

function subLine(data) {
  if (!data) return "Who has started the day, where they are and what is done";
  return `${fmtDay(data.date, true)} · ${data.kpis.team} people in your team`;
}

// Team today (managers, admins, Super Admin with a company picked): who started, who has
// not, visits against plan and the last thing each person did.
export default function TeamTodayPage() {
  const user = useCurrentUser();
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const moduleOff = useModuleOff("DAILY_REPORTS");
  const words = dayWords(t);
  const plan = usePlanColumn(t);
  const blocked = !user || user.roleCode === "EMPLOYEE" || moduleOff;
  const team = useTeamToday(scope, !blocked);
  const branches = useBranches(scope.ready && !blocked, scope.companyId);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <PageHeader title="Team today" sub={subLine(team.data)} crumbs={CRUMBS}>
          {!blocked && scope.ready && <HeaderFilters team={team} branches={branches} t={t} />}
        </PageHeader>
        {user && blocked ? (
          <NotAvailable
            title="Team today is not available"
            text={`It needs ${words.plural.toLowerCase()} turned on and a team to look after.`}
          />
        ) : (
          <CompanyGate scope={scope} what="team today">
            <TeamBody team={team} words={words} plan={plan} />
          </CompanyGate>
        )}
      </div>
    </div>
  );
}
