"use client";

import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import Tabs, { tabPanelProps } from "@/components/Tabs";
import Icon from "@/components/Icon";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import useStableNotify from "@/hooks/useStableNotify";
import { useHasModule } from "@/hooks/useHasModule";
import useLoad from "@/hooks/useLoad";
import { useTerminology } from "@/hooks/useTerminology";
import { CompanyGate, FlagsLegend, NotAvailable } from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useBranches from "@/components/days/useBranches";
import useModuleOff from "@/components/days/useModuleOff";
import dayWords from "@/components/days/dayWords";
import { saveReportNav } from "@/components/days/reportNav";
import { getDayRules } from "@/lib/workDays";
import ReportsFilters from "./ReportsFilters";
import ReportsTable from "./ReportsTable";
import useReportsList from "./useReportsList";
import { PAGE_SIZE, TABS } from "./reportsQuery";

const TABS_ID = "dr";

function HeaderActions({ list }) {
  const toReview = list.tab === "TO_REVIEW";
  const n = list.selection.ids.length;
  return (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={list.exportCsv}>
        <Icon name="download" />
        Export CSV
      </button>
      {toReview && (
        <button
          type="button"
          className="wk-btn wk-btn--primary"
          disabled={n === 0}
          onClick={list.approve}
        >
          <Icon name="done_all" />
          {`Approve selected (${n})`}
        </button>
      )}
    </>
  );
}

function ListFooter({ list }) {
  const { data, page, selection } = list;
  const picked = list.tab === "TO_REVIEW" ? ` · ${selection.ids.length} selected` : "";
  if (data.total > PAGE_SIZE) {
    return <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={list.setPage} />;
  }
  return (
    <div className="wk-pagination">
      <span>{`${data.total} ${data.total === 1 ? "report" : "reports"}${picked}`}</span>
    </div>
  );
}

function ListBody({ list, t }) {
  const { data } = list;
  if (list.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what="reports" detail="" onRetry={list.reload} />
      </div>
    );
  }
  if (!data) return <SkeletonRows rows={6} />;
  if (data.items.length === 0) {
    return (
      <EmptyState icon="task_alt" title="Nothing here" text="No reports match these filters." />
    );
  }
  return (
    <>
      <ReportsTable
        items={data.items}
        selection={list.selection}
        checkable={list.tab === "TO_REVIEW"}
        onOpen={() => saveReportNav(data.items.map((d) => d.id))}
        t={t}
      />
      <ListFooter list={list} />
    </>
  );
}

function ReportsCard({
  list, branches, dayTypes, t,
}) {
  const counts = list.data?.counts || {};
  const tabs = TABS.map((tab) => ({ ...tab, count: counts[tab.key] || undefined }));
  return (
    <section className="wk-card wk-field-list" aria-label="Reports">
      <Tabs
        items={tabs}
        active={list.tab}
        onChange={list.setTab}
        label="Reports"
        idPrefix={TABS_ID}
      />
      <div {...tabPanelProps(TABS_ID, list.tab)}>
        <ReportsFilters
          filters={list.filters}
          setFilter={list.setFilter}
          branches={branches}
          dayTypes={dayTypes}
          t={t}
        />
        <ListBody list={list} t={t} />
      </div>
    </section>
  );
}

// The manager's, admin's or Super Admin's Daily reports: tabs by review state, filters,
// bulk approve of unflagged reports and a CSV export.
export default function TeamDailyReports() {
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const words = dayWords(t);
  const { toasts, notify } = useStableNotify(useToast());
  const moduleOff = useModuleOff("DAILY_REPORTS");
  const offPlan = useHasModule()("TOUR_PROGRAMS");
  const on = scope.ready && !moduleOff;
  const list = useReportsList(scope, notify, !moduleOff);
  const branches = useBranches(on, scope.companyId);
  const rules = useLoad(
    () => (on ? getDayRules(scope.companyId) : Promise.resolve(null)),
    on ? String(scope.companyId || "own") : "",
  );
  const sub = `Review your team's ${words.plural.toLowerCase()}. Anything unusual is flagged so`
    + " you can approve the rest quickly.";
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader title={words.plural} sub={sub}>
          {!moduleOff && scope.ready && <HeaderActions list={list} />}
        </PageHeader>
        {moduleOff ? <NotAvailable title={`${words.plural} are not turned on`} /> : (
          <CompanyGate scope={scope} what={words.plural.toLowerCase()}>
            <ReportsCard
              list={list}
              branches={branches}
              dayTypes={rules.data?.dayTypes || []}
              t={t}
            />
            <FlagsLegend t={t} offPlan={offPlan} />
          </CompanyGate>
        )}
      </div>
    </div>
  );
}
