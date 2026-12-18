"use client";

import { useParams } from "next/navigation";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import useStableNotify from "@/hooks/useStableNotify";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { CompanyGate } from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useReportNav from "@/components/days/useReportNav";
import dayWords from "@/components/days/dayWords";
import { tourWords } from "@/lib/tourPrograms";
import { inSentence } from "@/lib/tourReview";
import DetailHeader from "./_components/DetailHeader";
import DetailKpis from "./_components/DetailKpis";
import ThingsToCheck from "./_components/ThingsToCheck";
import VisitsCard from "./_components/VisitsCard";
import DayDetails from "./_components/DayDetails";
import ReviewCard, { ReviewDone } from "./_components/ReviewCard";
import HistoryCard from "./_components/HistoryCard";
import OwnReportNote from "./_components/OwnReportNote";
import useReportDetail from "./_components/useReportDetail";

// The company's word for many clients inside a sentence ("clients" while it is missing).
function clientsWord(t) {
  const word = t("account.plural");
  return word && word !== "account.plural" ? inSentence(word) : "clients";
}

// The report itself: KPIs, flags, visits on the left; details, review and history on the right.
function ReportBody({
  report, own, words, t,
}) {
  const day = report.data;
  return (
    <>
      <DetailHeader
        day={day}
        plural={words.plural}
        nav={own ? null : report.nav}
        busy={report.busy}
        onUnlock={!own && day.locked ? report.unlock : null}
      />
      {own && <OwnReportNote day={day} />}
      <DetailKpis day={day} />
      <div className="wk-dr-grid">
        <div className="wk-dr-col">
          <ThingsToCheck flags={day.flags} day={day} t={t} />
          <VisitsCard day={day} planWord={tourWords(t).singular} />
        </div>
        <div className="wk-dr-col">
          <DayDetails day={day} clients={clientsWord(t)} />
          {!own && day.canReview
            ? <ReviewCard key={day.id} day={day} busy={report.busy} onDecide={report.decide} />
            : <ReviewDone day={day} />}
          <HistoryCard history={day.history} />
        </div>
      </div>
    </>
  );
}

function ReportState({
  report, own, words, t,
}) {
  if (report.error) {
    return <LoadError what="this report" detail={` ${report.error}`} onRetry={report.reload} />;
  }
  if (!report.data) return <section className="wk-card"><SkeletonRows rows={8} /></section>;
  return <ReportBody report={report} own={own} words={words} t={t} />;
}

// /dashboard/daily-reports/[id]: a reviewer reviews it; the person who wrote it reads it.
export default function DailyReportPage() {
  const { id } = useParams();
  const user = useCurrentUser();
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const words = dayWords(t);
  const { toasts, notify } = useStableNotify(useToast());
  const nav = useReportNav(id);
  const report = { ...useReportDetail(id, scope, nav, notify), nav };
  const own = Boolean(user && report.data && report.data.user?.id === user.id);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <CompanyGate scope={scope} what={words.singular.toLowerCase()}>
          <ReportState report={report} own={own} words={words} t={t} />
        </CompanyGate>
      </div>
    </div>
  );
}
