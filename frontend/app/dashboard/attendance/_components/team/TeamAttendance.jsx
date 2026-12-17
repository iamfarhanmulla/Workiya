"use client";

import PageHeader from "@/components/PageHeader";
import Paged from "@/components/Paged";
import StatTile from "@/components/StatTile";
import Icon from "@/components/Icon";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useTerminology } from "@/hooks/useTerminology";
import {
  BranchSelect, CompanyGate, NotAvailable,
} from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useBranches from "@/components/days/useBranches";
import useModuleOff from "@/components/days/useModuleOff";
import dayWords from "@/components/days/dayWords";
import { downloadCsv, toCsv } from "@/components/days/csv";
import { monthOptions } from "@/components/days/dayFormat";
import AttendanceGrid from "./AttendanceGrid";
import AttendanceLegend from "./AttendanceLegend";
import useTeamAttendance from "./useTeamAttendance";
import { attendanceCsvColumns, kpiTiles } from "./attendanceModel";

const MONTHS = monthOptions();

function exportGrid(data) {
  const csv = toCsv(data.rows, attendanceCsvColumns(data.dates));
  downloadCsv(`attendance-${data.month}.csv`, csv);
}

function HeaderActions({ att, branches, t }) {
  return (
    <>
      <select
        className="wk-select wk-toolbar-select"
        aria-label="Month"
        value={att.month}
        onChange={(e) => att.setMonth(e.target.value)}
      >
        {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
      </select>
      <BranchSelect branches={branches} value={att.branchId} onChange={att.setBranchId} t={t} />
      <button
        type="button"
        className="wk-btn wk-btn--secondary"
        disabled={!att.data?.rows?.length}
        onClick={() => exportGrid(att.data)}
      >
        <Icon name="download" />
        Export CSV
      </button>
    </>
  );
}

function AttendanceBody({ att }) {
  const { data } = att;
  if (att.error) return <LoadError what="attendance" detail="" onRetry={att.reload} />;
  if (!data) return <SkeletonRows rows={4} tiles />;
  return (
    <>
      <div className="wk-kpis wk-day-kpis">
        {kpiTiles(data.kpis).map(({ key, ...tile }) => <StatTile key={key} {...tile} />)}
      </div>
      <section className="wk-card wk-field-list" aria-label="Team attendance">
        {data.rows.length === 0 ? <EmptyState icon="groups" title="Nobody in this team yet" /> : (
          <Paged items={data.rows} resetKey={data.month}>
            {(rows) => <AttendanceGrid rows={rows} dates={data.dates} />}
          </Paged>
        )}
        <AttendanceLegend />
      </section>
    </>
  );
}

const monthLabel = (month) => MONTHS.find((m) => m.value === month)?.label || month;

// Team attendance for a month, worked out from daily reports (managers, admins, Super Admin).
export default function TeamAttendance() {
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const words = dayWords(t);
  const moduleOff = useModuleOff("ATTENDANCE");
  const att = useTeamAttendance(scope, !moduleOff);
  const branches = useBranches(scope.ready && !moduleOff, scope.companyId);
  const sub = `${monthLabel(att.month)} · worked out from ${words.plural.toLowerCase()}`
    + " · rules set by your Company Admin";
  return (
    <div className="wk-app">
      <div className="wk-main">
        <PageHeader title="Team attendance" sub={sub}>
          {!moduleOff && scope.ready && <HeaderActions att={att} branches={branches} t={t} />}
        </PageHeader>
        {moduleOff ? <NotAvailable title="Attendance is not turned on" /> : (
          <CompanyGate scope={scope} what="attendance">
            <AttendanceBody att={att} />
          </CompanyGate>
        )}
      </div>
    </div>
  );
}
