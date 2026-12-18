"use client";

import Link from "next/link";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { NotAvailable } from "@/components/days/DayBits";
import useModuleOff from "@/components/days/useModuleOff";
import { useToast, ToastContainer } from "@/components/Toast";
import useStableNotify from "@/hooks/useStableNotify";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCan } from "@/hooks/useCan";
import { useTerminology } from "@/hooks/useTerminology";
import { tourWords } from "@/lib/tourPrograms";
import PlannerView from "./_components/PlannerView";
import usePlanner from "./_components/usePlanner";

const PLANNERS = ["EMPLOYEE", "MANAGER"];

function Planner({ words, notify }) {
  const planner = usePlanner(notify);
  if (planner.error) {
    const what = `your ${words.singular.toLowerCase()}`;
    return <LoadError what={what} detail={` ${planner.error}`} onRetry={planner.reload} />;
  }
  if (!planner.data) {
    return (
      <>
        <SkeletonRows rows={1} tiles />
        <section className="wk-card"><SkeletonRows rows={8} /></section>
      </>
    );
  }
  return <PlannerView planner={planner} words={words} notify={notify} />;
}

function Blocked({ user, words, moduleOff }) {
  if (!PLANNERS.includes(user.roleCode)) {
    return (
      <>
        <NotAvailable
          icon="calendar_month"
          title={`${words.plural} are made by employees and managers`}
          text="Admins review them instead."
        />
        <Link href="/dashboard/tour-programs" className="wk-btn wk-btn--secondary">
          {`Open ${words.plural.toLowerCase()}`}
        </Link>
      </>
    );
  }
  return (
    <NotAvailable
      title={`${words.plural} are not available`}
      text={moduleOff
        ? `Your company does not use ${words.plural.toLowerCase()}.`
        : `You do not have access to plan your ${words.singular.toLowerCase()}.`}
    />
  );
}

// /dashboard/tour-program: an employee or manager plans their own month, sends it for
// approval and, once approved, asks for changes.
export default function TourProgramPage() {
  const user = useCurrentUser();
  const can = useCan();
  const moduleOff = useModuleOff("TOUR_PROGRAMS");
  const { t } = useTerminology();
  const words = tourWords(t);
  const { toasts, notify } = useStableNotify(useToast());
  if (!user) return null;
  const allowed = PLANNERS.includes(user.roleCode) && !moduleOff && can("TOUR_PROGRAMS", "ADD");
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        {allowed
          ? <Planner words={words} notify={notify} />
          : <Blocked user={user} words={words} moduleOff={moduleOff} />}
      </div>
    </div>
  );
}
