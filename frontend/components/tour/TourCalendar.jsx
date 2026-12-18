"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import useMediaQuery from "@/hooks/useMediaQuery";
import {
  dayTone, inMonth, monthLabel, monthWeeks,
} from "@/lib/tourPrograms";
import DayCell from "./DayCell";
import DayList from "./DayList";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_SHORT = (date) => new Date(`${date}T00:00:00Z`)
  .toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });

// The day types the legend explains: those passed in, else those planned this month.
function legendTypes(program, dayTypes) {
  const list = dayTypes?.length ? dayTypes : program.days.map((d) => d.dayType).filter(Boolean);
  const seen = new Map();
  list.forEach((t) => !seen.has(t.id) && seen.set(t.id, t));
  return [...seen.values()];
}

function Legend({ program, dayTypes, note }) {
  return (
    <div className="wk-tp-legend">
      {legendTypes(program, dayTypes).map((t) => (
        <span key={t.id} className={`wk-tp-lg wk-tp-day--${dayTone(t)}`}>
          <i className="wk-tp-sw" aria-hidden="true" />
          {t.name}
        </span>
      ))}
      <span className="wk-tp-lg">
        <i className="wk-tp-sw wk-tp-sw--off" aria-hidden="true" />
        Week off
      </span>
      <span className="wk-tp-lg">
        <span className="wk-tp-ic wk-tp-ic--joint"><Icon name="group" size={13} /></span>
        Joint working
      </span>
      <span className="wk-tp-lg">
        <span className="wk-tp-ic wk-tp-ic--cmt"><Icon name="chat_bubble" size={13} /></span>
        Comment
      </span>
      <span className="wk-tp-lg">
        <span className="wk-tp-ic wk-tp-ic--warn"><Icon name="warning" size={13} /></span>
        Check this day
      </span>
      {note && <span className="wk-tp-legend-note">{note}</span>}
    </div>
  );
}

function Grid({
  program, modeOf, selected, highlight, onOpen,
}) {
  const byDate = new Map(program.days.map((d) => [d.date, d]));
  return (
    <div className="wk-tp-cal">
      {DOW.map((d) => <div key={d} className="wk-tp-dow" aria-hidden="true">{d}</div>)}
      {monthWeeks(program.month).flat().map((date) => {
        const day = byDate.get(date);
        if (!inMonth(date, program.month) || !day) {
          return (
            <div key={date} className="wk-tp-day wk-tp-day--out" aria-hidden="true">
              <span className="wk-tp-day-top">
                <span className="wk-tp-day-n">{Number(date.slice(8))}</span>
                <span className="wk-muted">{MONTH_SHORT(date)}</span>
              </span>
            </div>
          );
        }
        return (
          <DayCell
            key={date}
            day={day}
            mode={modeOf(day)}
            selected={selected === date}
            highlighted={Boolean(highlight?.has(date))}
            onOpen={onOpen}
          />
        );
      })}
    </div>
  );
}

function ViewToggle({ view, onView }) {
  return (
    <div className="wk-seg" role="group" aria-label="View">
      <button type="button" aria-pressed={view === "month"} onClick={() => onView("month")}>
        <Icon name="calendar_month" size={16} />
        Month
      </button>
      <button type="button" aria-pressed={view === "list"} onClick={() => onView("list")}>
        <Icon name="view_list" size={16} />
        List
      </button>
    </div>
  );
}

function MonthStep({ dir, onMonth }) {
  const label = dir < 0 ? "Previous month" : "Next month";
  return (
    <button
      type="button"
      className="wk-btn wk-btn--secondary wk-btn--icon wk-btn--sm"
      disabled={!onMonth}
      onClick={() => onMonth(dir)}
      title={label}
    >
      <Icon name={dir < 0 ? "chevron_left" : "chevron_right"} label={label} />
    </button>
  );
}

// The month card: title, previous / next month, Month / List, the days and the legend.
// Under 720 px the list is forced. modeOf(day): what clicking a day does (null = nothing);
// onOpen(date, element). onPrev / onNext: null hides or disables the step. bodyRef: the
// positioned box around the days (for a popover passed as children).
export default function TourCalendar({
  program, sub, legendNote, dayTypes, modeOf, onOpen, selected, highlight,
  onPrev, onNext, bodyRef, children,
}) {
  const [view, setView] = useState("month");
  const narrow = useMediaQuery("(max-width: 719px)");
  const shown = narrow ? "list" : view;
  const days = {
    program, modeOf, selected, highlight, onOpen,
  };
  return (
    <section className="wk-card" aria-labelledby="tp-cal-title">
      <div className="wk-tp-cal-hd">
        <div>
          <h2 className="wk-card-title" id="tp-cal-title">{monthLabel(program.month)}</h2>
          {sub && <div className="wk-card-sub">{sub}</div>}
        </div>
        <div className="wk-tp-cal-nav">
          {(onPrev !== undefined || onNext !== undefined) && (
            <>
              <MonthStep dir={-1} onMonth={onPrev} />
              <MonthStep dir={1} onMonth={onNext} />
            </>
          )}
          {!narrow && <ViewToggle view={view} onView={setView} />}
        </div>
      </div>
      <div className="wk-tp-cal-body" ref={bodyRef}>
        {shown === "list" ? <DayList {...days} /> : <Grid {...days} />}
        {children}
      </div>
      <Legend program={program} dayTypes={dayTypes} note={legendNote} />
    </section>
  );
}
