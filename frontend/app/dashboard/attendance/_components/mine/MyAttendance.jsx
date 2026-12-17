"use client";

import { useState } from "react";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import PageHeader from "@/components/PageHeader";
import { NotAvailable } from "@/components/days/DayBits";
import dayWords from "@/components/days/dayWords";
import useModuleOff from "@/components/days/useModuleOff";
import useLoad from "@/hooks/useLoad";
import { useTerminology } from "@/hooks/useTerminology";
import { getMyAttendance, monthKey } from "@/lib/workDays";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";
import AttendanceCalendar from "./AttendanceCalendar";
import AttendanceTotals from "./AttendanceTotals";
import DayDetail from "./DayDetail";
import MarkLegend from "./MarkLegend";
import MonthSwitcher from "./MonthSwitcher";
import { firstSelected } from "./attendanceModel";

function Month({ data, words }) {
  const [picked, setPicked] = useState(null);
  const selected = picked || firstSelected(data);
  const cell = data.dates?.find((d) => d.date === selected) || null;
  const mark = data.marks?.find((m) => m.date === selected) || null;
  return (
    <>
      <AttendanceTotals totals={data.totals} />
      <section className="wk-card wk-rd-cal-card" aria-label="Calendar">
        <AttendanceCalendar
          dates={data.dates}
          marks={data.marks}
          selected={selected}
          onSelect={setPicked}
        />
      </section>
      <DayDetail cell={cell} mark={mark} words={words} />
      <MarkLegend />
    </>
  );
}

function Body({ month, words }) {
  const load = useLoad(() => getMyAttendance(month), month, "Could not load your attendance.");
  if (load.error) return <LoadError what="your attendance" onRetry={load.reload} />;
  if (!load.data) return <section className="wk-card"><SkeletonRows rows={6} /></section>;
  return <Month key={month} data={load.data} words={words} />;
}

// "My attendance" for a field person: a month calendar built from their daily reports.
export default function MyAttendance() {
  const { t } = useTerminology();
  const words = dayWords(t);
  const moduleOff = useModuleOff("ATTENDANCE");
  const [month, setMonth] = useState(monthKey());
  return (
    <div className="wk-app">
      <div className="wk-main wk-rd-page">
        <PageHeader
          title="My attendance"
          sub={`Comes from starting and ending your day; your ${lowerWord(words.plural)} count`}
        />
        {moduleOff ? <NotAvailable title="Attendance is not turned on" /> : (
          <div className="wk-rd-stack">
            <MonthSwitcher month={month} onChange={setMonth} />
            <Body month={month} words={words} />
          </div>
        )}
      </div>
    </div>
  );
}
