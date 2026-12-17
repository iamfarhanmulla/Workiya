"use client";

import { useState } from "react";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { NotAvailable } from "@/components/days/DayBits";
import { monthOptions } from "@/components/days/dayFormat";
import dayWords from "@/components/days/dayWords";
import useModuleOff from "@/components/days/useModuleOff";
import useLoad from "@/hooks/useLoad";
import { DEFAULT_PAGE_SIZE } from "@/hooks/usePaged";
import { useTerminology } from "@/hooks/useTerminology";
import { getMyDays, monthKey } from "@/lib/workDays";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";
import MyReportsTable from "./MyReportsTable";

const ALL = "";

function MonthSelect({ value, onChange }) {
  return (
    <select
      className="wk-select wk-toolbar-select"
      aria-label="Month"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {monthOptions().map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
      <option value={ALL}>All months</option>
    </select>
  );
}

function List({ list, labels, onPage }) {
  const plural = lowerWord(labels.plural);
  if (list.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what={plural} onRetry={list.reload} />
      </div>
    );
  }
  if (!list.data) return <SkeletonRows rows={6} />;
  const { items = [], total = 0, page = 1 } = list.data;
  if (items.length === 0) {
    return (
      <EmptyState icon="description" title={`No ${plural} yet`} text="Days you start show here." />
    );
  }
  return (
    <>
      <MyReportsTable items={items} labels={labels} />
      <Pagination page={page} pageSize={DEFAULT_PAGE_SIZE} total={total} onPage={onPage} />
    </>
  );
}

// "My daily reports" for a field person: their own days, newest first, 15 per page.
export default function MyDailyReports() {
  const { t } = useTerminology();
  const words = dayWords(t);
  const moduleOff = useModuleOff("DAILY_REPORTS");
  const [month, setMonth] = useState(monthKey());
  const [page, setPage] = useState(1);
  const params = { page, pageSize: DEFAULT_PAGE_SIZE, ...(month ? { month } : {}) };
  const list = useLoad(() => getMyDays(params), `${month}:${page}`, "Could not load your reports.");
  const labels = { plural: words.plural, activities: t("activity.plural") };
  const plural = lowerWord(words.plural);
  const pickMonth = (value) => {
    setMonth(value);
    setPage(1);
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <PageHeader title={`My ${plural}`} sub="Every day you started, and where it is now">
          {!moduleOff && <MonthSelect value={month} onChange={pickMonth} />}
        </PageHeader>
        {moduleOff ? <NotAvailable title={`${words.plural} are not turned on`} /> : (
          <section className="wk-card" aria-label={`My ${plural}`}>
            <List list={list} labels={labels} onPage={setPage} />
          </section>
        )}
      </div>
    </div>
  );
}
