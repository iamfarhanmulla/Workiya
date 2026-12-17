"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { getErrorMessage } from "@/lib/apiClient";
import { fmtTime, startDay } from "@/lib/workDays";
import ChoiceTiles from "./ChoiceTiles";
import LocationLine from "./LocationLine";
import PlanSummary from "./PlanSummary";
import { AwayFields, NoteField, WorkFields } from "./StartFields";
import useDayLocation from "./useDayLocation";
import useNow from "./useNow";
import {
  BLANK_START, dayKind, needsLocation, startBody, startProblem, lowerWord,
} from "./dayCardModel";

function AwayNote({ dayType, reviewer }) {
  const to = reviewer || "your manager";
  return (
    <p className="wk-banner wk-banner--info">
      <Icon name="info" size={18} />
      <span>{`${dayType.name} for today goes straight to ${to}. No location is needed.`}</span>
    </p>
  );
}

function buttonLabel(kind, dayType, now) {
  if (kind === "AWAY") return `Send ${lowerWord(dayType.name)} for today`;
  return `Start my day · ${fmtTime(now.toISOString())}`;
}

function KindFields({
  kind, form, set, dayType, today, reviewer,
}) {
  if (kind === "AWAY") {
    return <AwayFields form={form} set={set} dayType={dayType} reviewer={reviewer} />;
  }
  return (
    <>
      {kind === "OTHER" && <NoteField form={form} set={set} dayType={dayType} />}
      <WorkFields form={form} set={set} travelModes={today.travelModes || []} />
    </>
  );
}

function useStartForm(today, onStarted, notify) {
  const [form, setForm] = useState(BLANK_START);
  const [busy, setBusy] = useState(false);
  const dayType = (today.dayTypes || []).find((d) => d.id === form.dayTypeId) || null;
  const geo = useDayLocation(needsLocation(dayType, today.rules) || !dayType);
  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));
  async function submit() {
    const problem = startProblem(form, dayType, today.rules, geo.checkIn);
    if (problem) {
      notify(problem, "warning");
      return;
    }
    setBusy(true);
    try {
      await startDay(startBody(form, dayType, geo.checkIn));
      onStarted(dayKind(dayType) === "AWAY" ? "Sent for today." : "Your day has started.");
    } catch (err) {
      notify(getErrorMessage(err, "Could not start the day."), "error");
      setBusy(false);
    }
  }
  return {
    form, set, dayType, geo, busy, submit,
  };
}

// Not started yet: what kind of day, how they travel, who they work with, then start.
export default function StartDay({
  today, labels, reviewer, onStarted, notify,
}) {
  const now = useNow();
  const {
    form, set, dayType, geo, busy, submit,
  } = useStartForm(today, onStarted, notify);
  const kind = dayKind(dayType);
  const types = (today.dayTypes || []).map((d) => ({ value: d.id, label: d.name, icon: d.icon }));
  return (
    <div className="wk-rd-body">
      <PlanSummary plan={today.plan} labels={labels} />
      <ChoiceTiles
        name="day-type"
        legend="What kind of day is it?"
        options={types}
        value={form.dayTypeId}
        onChange={set("dayTypeId")}
      />
      {dayType && (
        <KindFields
          kind={kind}
          form={form}
          set={set}
          dayType={dayType}
          today={today}
          reviewer={reviewer}
        />
      )}
      {kind === "AWAY" && <AwayNote dayType={dayType} reviewer={reviewer} />}
      {kind !== "AWAY" && <LocationLine geo={geo} what="Your" />}
      <button
        type="button"
        className="wk-btn wk-btn--primary wk-btn--lg wk-btn--block"
        onClick={submit}
        disabled={busy}
        aria-busy={busy}
      >
        <Icon name={kind === "AWAY" ? "send" : "play_circle"} />
        {busy ? "Sending…" : buttonLabel(kind, dayType, now)}
      </button>
    </div>
  );
}
