"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { CompanyGate, NotAvailable } from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useModuleOff from "@/components/days/useModuleOff";
import useStableNotify from "@/hooks/useStableNotify";
import { useTerminology } from "@/hooks/useTerminology";
import TourKpis from "@/components/tour/TourKpis";
import CoveragePanel from "@/components/tour/CoveragePanel";
import HistoryList from "@/components/tour/HistoryList";
import { tourWords } from "@/lib/tourPrograms";
import ReviewHeader from "./_components/ReviewHeader";
import ReviewChecks from "./_components/ReviewChecks";
import ReviewCalendar from "./_components/ReviewCalendar";
import ReviewDecision, { ReviewOutcome } from "./_components/ReviewDecision";
import useTourReview from "./_components/useTourReview";

function scrollToCalendar() {
  const el = document.getElementById("tp-cal-title");
  if (el && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// The plan with the reviewer's tools: checks and calendar on the left; coverage, review and
// history on the right. Without canReview it is read only.
function ReviewBody({ review, words }) {
  const program = review.data;
  const [highlight, setHighlight] = useState(null);
  const show = (dates) => {
    setHighlight(new Set(dates));
    scrollToCalendar();
  };
  const reviewing = program.status === "SUBMITTED" && program.canReview;
  return (
    <>
      <ReviewHeader program={program} plural={words.plural} />
      <TourKpis program={program} reviewer />
      <div className="wk-tp-grid">
        <div className="wk-tp-col">
          <ReviewChecks program={program} onShow={show} />
          <ReviewCalendar program={program} review={review} highlight={highlight} />
        </div>
        <div className="wk-tp-col">
          <CoveragePanel
            coverage={program.coverage}
            title="Coverage"
            sub="Planned vs needed, by client type"
            compact
          />
          {reviewing
            ? (
              <ReviewDecision
                key={program.id}
                program={program}
                busy={review.busy}
                onDecide={review.decide}
              />
            )
            : <ReviewOutcome program={program} />}
          <HistoryList history={program.history} />
        </div>
      </div>
    </>
  );
}

function ReviewState({ review, words }) {
  if (review.error) {
    return <LoadError what="this plan" detail={` ${review.error}`} onRetry={review.reload} />;
  }
  if (!review.data) return <section className="wk-card"><SkeletonRows rows={8} /></section>;
  return <ReviewBody review={review} words={words} />;
}

// /dashboard/tour-programs/[id]: a reviewer reviews one person's month; the owner and
// others in scope read it.
export default function TourProgramReviewPage() {
  const { id } = useParams();
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const words = tourWords(t);
  const moduleOff = useModuleOff("TOUR_PROGRAMS");
  const { toasts, notify } = useStableNotify(useToast());
  const review = useTourReview(id, moduleOff ? { ...scope, ready: false } : scope, notify);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        {moduleOff ? (
          <NotAvailable
            title={`${words.plural} are not available`}
            text={`Your company does not use ${words.plural.toLowerCase()}.`}
          />
        ) : (
          <CompanyGate scope={scope} what={words.singular.toLowerCase()}>
            <ReviewState review={review} words={words} />
          </CompanyGate>
        )}
      </div>
    </div>
  );
}
