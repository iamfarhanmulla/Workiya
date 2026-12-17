"use client";

import { useEffect } from "react";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { ToastContainer, useToast } from "@/components/Toast";
import { DayStatusPill } from "@/components/days/DayBits";
import dayWords from "@/components/days/dayWords";
import useLoad from "@/hooks/useLoad";
import { fmtDay, getToday } from "@/lib/workDays";
import PendingDay, { LockedDays } from "./PendingDay";
import SentBackDay from "./SentBackDay";
import SentDay from "./SentDay";
import StartDay from "./StartDay";
import StartedDay from "./StartedDay";
import {
  cardView, reviewerName, lowerWord, splitPending,
} from "./dayCardModel";
import { takeDayFlash } from "./dayFlash";

function DayBody({
  today, view, ctx, reload,
}) {
  const { day, pending = [], date } = today;
  const { open, locked } = splitPending(pending);
  const reviewer = today.reviewer?.name || reviewerName(day);
  const common = { labels: ctx.labels, words: ctx.words };
  switch (view) {
    case "STARTED": return <StartedDay day={day} {...common} />;
    case "SENT":
    case "APPROVED": return <SentDay day={day} reviewer={reviewer} {...common} />;
    case "SENT_BACK": return <SentBackDay day={day} {...common} />;
    case "UNSENT":
      return <PendingDay pending={[day]} date={date} rules={today.rules} {...common} />;
    case "PENDING":
      return <PendingDay pending={open} date={date} rules={today.rules} blocking {...common} />;
    default:
      return (
        <>
          {open.length > 0 && (
            <PendingDay pending={open} date={date} rules={today.rules} {...common} />
          )}
          {locked.length > 0 && <LockedDays days={locked} />}
          <StartDay
            today={today}
            reviewer={reviewer}
            onStarted={(message) => {
              ctx.notify(message);
              reload();
            }}
            notify={ctx.notify}
            {...common}
          />
        </>
      );
  }
}

function useFlashToast(showToast) {
  useEffect(() => {
    const message = takeDayFlash();
    if (message) showToast(message);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival
}

// The employee's day at the top of the dashboard: start it, follow it, end and send it, see
// what the manager said. Everything comes from GET /days/today.
export default function DayCard({ t }) {
  const { toasts, showToast } = useToast();
  const today = useLoad(getToday, "today", "Could not load your day.");
  useFlashToast(showToast);
  const words = dayWords(t);
  const ctx = {
    labels: { activity: t("activity.singular"), activities: t("activity.plural") },
    words,
    notify: showToast,
  };
  const { data } = today;
  const title = `Today's ${lowerWord(words.singular)}`;
  return (
    <section className="wk-card wk-rd-card" aria-labelledby="my-day-card">
      <ToastContainer toasts={toasts} />
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="my-day-card">{title}</h2>
          {data?.date && <div className="wk-card-sub">{fmtDay(data.date, true)}</div>}
        </div>
        {data?.day && <DayStatusPill status={data.day.status} />}
      </div>
      {today.error && <LoadError what="your day" onRetry={today.reload} />}
      {!today.error && !data && <SkeletonRows rows={4} />}
      {data && <DayBody today={data} view={cardView(data)} ctx={ctx} reload={today.reload} />}
    </section>
  );
}
