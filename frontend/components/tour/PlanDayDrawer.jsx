"use client";

import { useEffect } from "react";
import Icon from "@/components/Icon";
import { useDialogFocus } from "@/components/Modal";
import {
  fmtLongDate, fmtShortDate, monthLabel, TOUR_STATUS,
} from "@/lib/tourPrograms";
import DayView, { DayComments } from "./DayView";
import PlanForm from "./PlanForm";
import { stepDate } from "./tourModel";

// Gives focus back to the element that opened the drawer when it closes.
function useReturnFocus() {
  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        opener.focus();
      }
    };
  }, []);
}

const TITLES = { edit: "Plan a day", change: "Change a day", view: "Day" };

function StepButton({ date, dir, onGo }) {
  if (!date) return null;
  const short = fmtShortDate(date).split(" ").slice(0, 2).join(" ");
  return (
    <button
      type="button"
      className="wk-btn wk-btn--secondary wk-btn--sm"
      aria-label={`${dir < 0 ? "Previous" : "Next"} day, ${fmtShortDate(date)}`}
      onClick={() => onGo(date)}
    >
      {dir < 0 && <Icon name="chevron_left" />}
      {short}
      {dir > 0 && <Icon name="chevron_right" />}
    </button>
  );
}

function Head({
  program, day, mode, singular, onGo, onClose,
}) {
  const status = TOUR_STATUS[program.status]?.label || program.status;
  const what = day.planned ? day.dayType?.name : "Not planned yet";
  const sub = `${monthLabel(program.month, true)} ${singular.toLowerCase()} · ${status}`;
  return (
    <div className="wk-tp-drawer-hd">
      <div>
        <h2 id="tp-drawer-title">{`${TITLES[mode]} · ${fmtLongDate(day.date)}`}</h2>
        <p>{`${sub} · this day: ${what}`}</p>
      </div>
      <div className="wk-tp-daynav">
        <StepButton date={stepDate(program, day.date, -1)} dir={-1} onGo={onGo} />
        <StepButton date={stepDate(program, day.date, 1)} dir={1} onGo={onGo} />
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
          aria-label="Close"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}

function ViewBody({ day, onClose }) {
  return (
    <>
      <div className="wk-tp-drawer-bd">
        <DayComments comments={day.comments} />
        <DayView day={day} />
      </div>
      <div className="wk-tp-drawer-ft">
        <span className="wk-tp-sp" />
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Close</button>
      </div>
    </>
  );
}

// The Plan a day drawer (a full page under 720 px). mode: "edit" | "change" | "view".
// It is a modal dialog: focus moves in, Tab stays inside, Escape closes, and focus goes
// back to the day that opened it. onGo(date) moves to another day without saving; the
// form is rebuilt for each date. Other props go to PlanForm.
export default function PlanDayDrawer(props) {
  const {
    program, date, mode, singular, onClose, onGo,
  } = props;
  const dialogRef = useDialogFocus(onClose);
  useReturnFocus();
  const day = program.days.find((d) => d.date === date);
  if (!day) return null;
  return (
    <div
      className="wk-tp-drawer-wrap"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        className="wk-app wk-tp-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tp-drawer-title"
        tabIndex={-1}
      >
        <Head
          program={program}
          day={day}
          mode={mode}
          singular={singular}
          onGo={onGo}
          onClose={onClose}
        />
        {mode === "view"
          ? <ViewBody day={day} onClose={onClose} />
          : (
            <PlanForm
              key={`${date}-${mode}`}
              {...props}
              day={day}
              nextDate={stepDate(program, date, 1)}
            />
          )}
      </div>
    </div>
  );
}
