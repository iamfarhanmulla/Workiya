"use client";

import Link from "next/link";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import PageHeader from "@/components/PageHeader";
import { ToastContainer, useToast } from "@/components/Toast";
import { NotAvailable } from "@/components/days/DayBits";
import dayWords from "@/components/days/dayWords";
import { tourWords } from "@/lib/tourPrograms";
import { inSentence } from "@/lib/tourReview";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { fmtDay } from "@/lib/workDays";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";
import EndDayForm from "./EndDayForm";
import useEndDay from "./useEndDay";
import { editable } from "./endDayModel";

function titleFor(day, words) {
  if (!day) return "End your day";
  if (day.status === "AUTO_CLOSED") return `Check & send ${fmtDay(day.date, true)}`;
  if (day.status === "SENT_BACK") return "Fix and send again";
  if (day.status === "SUBMITTED") return `Edit ${lowerWord(words.singular)}`;
  return "End your day";
}

function Body({ load, ctx }) {
  const day = load.data;
  if (load.error) return <LoadError what="the day" onRetry={load.reload} />;
  if (load.loading && !day) return <section className="wk-card"><SkeletonRows rows={6} /></section>;
  if (!day) {
    return (
      <NotAvailable
        icon="event_busy"
        title="You haven't started a day yet"
        text="Start it from the dashboard."
      />
    );
  }
  if (!editable(day)) {
    return (
      <NotAvailable
        icon="lock"
        title="This day can't be changed now"
        text="It has been reviewed, or the time to send it is over."
      />
    );
  }
  return <EndDayForm key={day.id} day={day} ctx={ctx} />;
}

// /dashboard/daily-reports/end?id=: end today's day, send a day closed automatically, fix a
// day sent back, or edit a sent day until it is reviewed. id: the work day (null: today's).
export default function EndDayPage({ id }) {
  const { t } = useTerminology();
  const user = useCurrentUser();
  const { toasts, showToast } = useToast();
  const load = useEndDay(id);
  const words = dayWords(t);
  const ctx = {
    labels: {
      activity: t("activity.singular"),
      activities: t("activity.plural"),
      area: t("area.singular"),
      areas: t("area.plural"),
    },
    words,
    plan: inSentence(tourWords(t).singular),
    userId: user?.id,
    notify: showToast,
  };
  const title = titleFor(load.data, words);
  const crumbs = [{ label: "Dashboard", href: "/dashboard" }, { label: title }];
  return (
    <div className="wk-app">
      <div className="wk-main wk-rd-page">
        <ToastContainer toasts={toasts} />
        <PageHeader title={title} crumbs={crumbs}>
          <Link href="/dashboard" className="wk-btn wk-btn--secondary">Back</Link>
        </PageHeader>
        <Body load={load} ctx={ctx} />
      </div>
    </div>
  );
}
