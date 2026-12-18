"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { getErrorMessage } from "@/lib/apiClient";
import { endDay, updateDay } from "@/lib/workDays";
import LocationLine from "@/app/dashboard/_components/day/LocationLine";
import useDayLocation from "@/app/dashboard/_components/day/useDayLocation";
import { setDayFlash } from "@/app/dashboard/_components/day/dayFlash";
import {
  dayKind, firstName, reviewerName, lowerWord,
} from "@/app/dashboard/_components/day/dayCardModel";
import AreasField from "./AreasField";
import KmField from "./KmField";
import MissedVisits from "./MissedVisits";
import OffPlanReason from "./OffPlanReason";
import StayHighlight from "./StayHighlight";
import WorkedVisits from "./WorkedVisits";
import useMyAreas from "./useMyAreas";
import {
  doneMessage, endBody, endProblem, initialForm, serverMessage, submitLabel,
} from "./endDayModel";

function useEndForm(day, ctx) {
  const router = useRouter();
  const [form, setForm] = useState(() => initialForm(day));
  const [busy, setBusy] = useState(false);
  const geo = useDayLocation(day.status === "IN_PROGRESS");
  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));
  async function submit() {
    const problem = endProblem(form, day, lowerWord(ctx.labels.activities), ctx.plan);
    if (problem) {
      ctx.notify(problem, "warning");
      return;
    }
    setBusy(true);
    const body = endBody(form, day, geo.checkIn);
    try {
      if (day.status === "SUBMITTED" || day.status === "SENT_BACK") await updateDay(day.id, body);
      else await endDay(day.id, body);
      setDayFlash(doneMessage(day, ctx.words.singular));
      router.push("/dashboard");
    } catch (err) {
      ctx.notify(serverMessage(getErrorMessage(err, "Could not send the day.")), "error");
      setBusy(false);
    }
  }
  return {
    form, set, geo, busy, submit,
  };
}

function WorkFields({
  day, form, set, ctx,
}) {
  const { areas } = useMyAreas();
  return (
    <section className="wk-card wk-rd-body">
      <KmField day={day} form={form} set={set} />
      <AreasField
        day={day}
        areas={areas}
        userId={ctx.userId}
        value={form.areaIds}
        onChange={set("areaIds")}
        labels={ctx.labels}
      />
      <StayHighlight form={form} set={set} />
    </section>
  );
}

// The end / send / fix form: what the day holds, reasons for missed visits, km, areas, stay
// and highlight, then one button that ends and sends (or saves) the day.
export default function EndDayForm({ day, ctx }) {
  const {
    form, set, geo, busy, submit,
  } = useEndForm(day, ctx);
  const working = dayKind(day.dayType) !== "AWAY";
  const label = submitLabel(day, firstName(reviewerName(day)));
  return (
    <div className="wk-rd-stack">
      {working && <WorkedVisits day={day} labels={ctx.labels} />}
      <MissedVisits
        day={day}
        reasons={form.reasons}
        onChange={set("reasons")}
        labels={ctx.labels}
      />
      <OffPlanReason
        day={day}
        value={form.offPlanReason}
        onChange={set("offPlanReason")}
        labels={ctx.labels}
        plan={ctx.plan}
      />
      {working && <WorkFields day={day} form={form} set={set} ctx={ctx} />}
      <button
        type="button"
        className="wk-btn wk-btn--primary wk-btn--lg wk-btn--block"
        onClick={submit}
        disabled={busy}
        aria-busy={busy}
      >
        <Icon name={day.status === "SUBMITTED" ? "save" : "send"} />
        {busy ? "Sending…" : label}
      </button>
      {day.status === "IN_PROGRESS" && <LocationLine geo={geo} what="Ending" />}
    </div>
  );
}
