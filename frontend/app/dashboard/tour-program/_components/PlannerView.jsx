"use client";

import { useState } from "react";
import TourCalendar from "@/components/tour/TourCalendar";
import TourKpis from "@/components/tour/TourKpis";
import CoveragePanel from "@/components/tour/CoveragePanel";
import ShortList from "@/components/tour/ShortList";
import DayChecks from "@/components/tour/DayChecks";
import HistoryList from "@/components/tour/HistoryList";
import ChangeRequestsCard from "@/components/tour/ChangeRequestsCard";
import MonthSoFar from "@/components/tour/MonthSoFar";
import PlanDayDrawer from "@/components/tour/PlanDayDrawer";
import {
  dayChecks, dayMode, firstOpenDay, stepDate,
} from "@/components/tour/tourModel";
import { currentMonth, firstName, shiftMonth } from "@/lib/tourPrograms";
import PlannerHeader from "./PlannerHeader";
import StatusBanner from "./StatusBanner";

const PAST_MONTHS = 12;
const FUTURE_MONTHS = 2;

function calendarSub(program) {
  if (program.status === "APPROVED") return "Done days show visits done of planned";
  const t = program.totals;
  const bits = [`${t.workingDays} working days`];
  if (t.holidays) bits.push(`${t.holidays} holiday${t.holidays === 1 ? "" : "s"}`);
  if (t.weekOffs) bits.push(`${t.weekOffs} week off${t.weekOffs === 1 ? "" : "s"}`);
  return bits.join(" · ");
}

function legendNote(p) {
  if (p.status === "SUBMITTED") return "Read only while waiting";
  if (p.status === "APPROVED") {
    if (p.canEditApprovedFreely) return "Click a future day to change it";
    return p.canRequestChange ? "Click a future day to ask for a change" : "Read only";
  }
  if (!p.canEdit) return "Read only";
  return p.status === "SENT_BACK" ? "Click a day to fix it" : "Click a day to plan it";
}

// The day to plan a short client on: the first empty plannable day, else the first
// plannable field day that does not have the client yet.
function dayForClient(program, accountId) {
  const open = program.days.filter((d) => dayMode(program, d) === "edit");
  const empty = open.find((d) => !d.planned);
  if (empty) return empty.date;
  const field = open.find((d) => d.dayType?.visitsExpected
    && !d.clients.some((c) => c.id === accountId));
  return field?.date || null;
}

function monthSteps(month, setMonth) {
  const now = currentMonth();
  return {
    onPrev: month > shiftMonth(now, -PAST_MONTHS) ? () => setMonth(shiftMonth(month, -1)) : null,
    onNext: month < shiftMonth(now, FUTURE_MONTHS) ? () => setMonth(shiftMonth(month, 1)) : null,
  };
}

// Drawer state and what its buttons do.
function useDrawer(planner, notify) {
  const { program } = planner.data;
  const [drawer, setDrawer] = useState(null);
  const openDay = (date, prefill = null) => {
    const day = program.days.find((d) => d.date === date);
    const mode = dayMode(program, day);
    if (mode) setDrawer({ date, mode, prefill });
  };
  const close = () => setDrawer(null);
  const after = (ok, next) => {
    if (!ok) return;
    if (next) openDay(next);
    else close();
  };
  return {
    drawer,
    openDay,
    close,
    onSave: async (body, goNext) => {
      const next = goNext ? stepDate(program, drawer.date, 1) : null;
      after(await planner.saveDay(drawer.date, body), next);
    },
    onClear: async () => after(await planner.clearDay(drawer.date), null),
    onRequestChange: async (body) => after(await planner.requestChange(body), null),
    planClient: (item) => {
      const date = dayForClient(program, item.account.id);
      if (!date) notify("There is no day left to plan this client on.", "warning");
      else openDay(date, { accountId: item.account.id, areaId: item.account.areaId });
    },
  };
}

function SidePanels({
  data, planner, d, reviewer,
}) {
  const { program } = data;
  const approved = program.status === "APPROVED";
  const editable = program.canEdit || program.canEditApprovedFreely;
  return (
    <div className="wk-tp-col">
      {approved && (
        <ChangeRequestsCard
          items={data.changeRequests}
          busy={planner.busy}
          onCancel={planner.cancelChange}
        />
      )}
      {approved && <MonthSoFar program={program} />}
      <CoveragePanel coverage={program.coverage}>
        <ShortList short={program.coverage?.short} onPlan={editable ? d.planClient : null} />
        {!approved && (
          <DayChecks
            checks={dayChecks(program)}
            onOpen={(date) => d.openDay(date)}
            reviewer={reviewer}
          />
        )}
      </CoveragePanel>
      <HistoryList history={data.history} />
    </div>
  );
}

function Drawer({
  data, planner, d, words, reviewer,
}) {
  const { program, rules } = data;
  return (
    <PlanDayDrawer
      program={program}
      date={d.drawer.date}
      mode={d.drawer.mode}
      prefill={d.drawer.prefill}
      singular={words.singular}
      dayTypes={data.dayTypes || []}
      clientsData={planner.clients}
      jointOptions={data.jointOptions}
      rules={rules}
      reviewer={reviewer || "your reviewer"}
      busy={planner.busy}
      onClose={d.close}
      onGo={(date) => d.openDay(date)}
      onSave={d.onSave}
      onClear={d.onClear}
      onRequestChange={d.onRequestChange}
    />
  );
}

// The planner once the plan has loaded: header, banner, KPIs, calendar, side panels and the
// Plan a day drawer.
export default function PlannerView({ planner, words, notify }) {
  const { data } = planner;
  const { program, rules } = data;
  const d = useDrawer(planner, notify);
  const reviewer = program.reviewer ? firstName(program.reviewer.name) : null;
  const actions = {
    ...planner,
    askChange: () => d.openDay(firstOpenDay(program)),
  };
  return (
    <>
      <PlannerHeader
        program={program}
        rules={rules}
        words={words}
        clientCount={planner.clients?.clients?.length}
        busy={planner.busy}
        actions={actions}
      />
      <StatusBanner program={program} rules={rules} />
      <TourKpis program={program} />
      <div className="wk-tp-grid">
        <TourCalendar
          program={program}
          sub={calendarSub(program)}
          legendNote={legendNote(program)}
          dayTypes={data.dayTypes}
          modeOf={(day) => dayMode(program, day)}
          onOpen={(date) => d.openDay(date)}
          selected={d.drawer?.date}
          {...monthSteps(program.month, planner.setMonth)}
        />
        <SidePanels data={data} planner={planner} d={d} reviewer={reviewer} />
      </div>
      {d.drawer && <Drawer data={data} planner={planner} d={d} words={words} reviewer={reviewer} />}
    </>
  );
}
