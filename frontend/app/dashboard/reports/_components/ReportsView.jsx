"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import TeamScopeNote from "@/components/people/TeamScopeNote";
import Paged from "@/components/Paged";
import { SkeletonRows, LoadError } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanyChoice } from "@/hooks/useCompanyChoice";
import { api, getErrorMessage } from "@/lib/apiClient";
import { currentMonth, monthOptions } from "@/lib/months";
import useReports from "./useReports";
import { RepCoverageTable, NotVisitedTable } from "./ReportTables";
import { CoverageKpis, TrendBars, TrendLegend } from "./ReportCharts";

const MONTHS = monthOptions([-5, -4, -3, -2, -1, 0, 1]).reverse();

// action: optional node on the right of the header (a legend).
function Card({
  title, sub, action, children,
}) {
  return (
    <section className="wk-card wk-results">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title">{title}</h2>
          {sub && <p className="wk-card-sub">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Filters({
  month, setMonth, company, canRunJob, onRunJob, busy,
}) {
  return (
    <>
      {company.isSuper && (
        <select
          className="wk-select"
          aria-label="Company"
          value={company.companyId}
          onChange={(e) => company.setCompanyId(e.target.value)}
        >
          <option value="">Choose a company</option>
          {company.companies.map((c) => <option key={c.Id} value={c.Id}>{c.Name}</option>)}
        </select>
      )}
      <select
        className="wk-select"
        aria-label="Month"
        value={month}
        onChange={(e) => setMonth(e.target.value)}
      >
        {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
      </select>
      {canRunJob && (
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          onClick={onRunJob}
          disabled={busy}
        >
          <Icon name="event_busy" />
          {busy ? "Checking…" : "Run missed check now"}
        </button>
      )}
    </>
  );
}

function ReportBody({ report, labels }) {
  const { coverage, trend } = report;
  return (
    <>
      <CoverageKpis totals={coverage.totals} trend={trend} />
      <Card
        title={`Last ${trend.length} weeks`}
        sub={`Completed and missed ${labels.activities.toLowerCase()} per week`}
        action={<TrendLegend />}
      >
        <TrendBars weeks={trend} noun={labels.activities.toLowerCase()} />
      </Card>
      <Card
        title={`Coverage by ${labels.rep}`}
        sub={`Completed ${labels.activities.toLowerCase()} against each `
          + `${labels.rep}'s monthly target`}
      >
        <Paged items={coverage.byRep}>
          {(rows) => <RepCoverageTable reps={rows} labels={labels} />}
        </Paged>
      </Card>
      <Card
        title={`${labels.accounts} not visited`}
        sub={`Assigned, but no completed ${labels.activity.toLowerCase()} this month`}
      >
        <Paged items={coverage.notVisited}>
          {(rows) => <NotVisitedTable rows={rows} labels={labels} />}
        </Paged>
      </Card>
    </>
  );
}

function useMissedCheck(company, report, showToast) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const res = await api.post("/visit-plans/mark-missed", company.params);
      showToast(res.data.message);
      report.reload();
    } catch (err) {
      showToast(getErrorMessage(err, "The missed check failed."), "error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export default function ReportsView() {
  const user = useCurrentUser();
  const { t } = useTerminology();
  const { toasts, showToast } = useToast();
  const company = useCompanyChoice(user);
  const [month, setMonth] = useState(currentMonth());
  const report = useReports({ month, params: company.params, ready: company.ready });
  const missed = useMissedCheck(company, report, showToast);
  const labels = {
    account: t("account.singular"),
    accounts: t("account.plural"),
    rep: t("rep.singular"),
    reps: t("rep.plural"),
    activity: t("activity.singular"),
    activities: t("activity.plural"),
  };
  const title = user?.roleCode === "EMPLOYEE" ? "My coverage" : "Reports";
  const canRunJob = ["SUPER_ADMIN", "ADMIN"].includes(user?.roleCode);
  const showBody = company.ready && !report.loading && !report.error && report.coverage;
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title={title}
          sub={`Planned versus completed ${labels.activities.toLowerCase()}, missed `
            + `${labels.activities.toLowerCase()} and coverage`}
          crumbs={[{ label: "Insights" }, { label: title }]}
        >
          <Filters
            {...{
              month, setMonth, company, canRunJob,
            }}
            busy={missed.busy}
            onRunJob={missed.run}
          />
        </PageHeader>
        <TeamScopeNote />
        {!company.ready && <p className="wk-muted">Choose a company to see its reports.</p>}
        {company.ready && report.loading && <SkeletonRows rows={6} tiles />}
        {company.ready && !report.loading && report.error && (
          <LoadError what="reports" detail={` ${report.error}`} onRetry={report.reload} />
        )}
        {showBody && <ReportBody report={report} labels={labels} />}
      </div>
    </div>
  );
}
