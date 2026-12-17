"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { getDay, reviewDay, unlockDay } from "@/lib/workDays";
import { reportHref } from "@/components/days/reportNav";

// Runs one write, with busy state and a toast; then() gets the result when it worked.
function useBusy(notify) {
  const [busy, setBusy] = useState(false);
  const run = async (write, done, failMessage) => {
    setBusy(true);
    try {
      done(await write());
    } catch (err) {
      notify(getErrorMessage(err, failMessage), "error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

// One report with the reviewer's actions. scope: useDayCompany(); nav: useReportNav(id).
export default function useReportDetail(id, scope, nav, notify) {
  const router = useRouter();
  const { companyId, ready } = scope;
  const load = useLoad(
    () => (ready ? getDay(id, companyId) : Promise.resolve(null)),
    ready ? `${id}:${companyId || "own"}` : "",
    "Could not load this report.",
  );
  const { busy, run } = useBusy(notify);
  const decide = (decision, note) => run(
    () => reviewDay(id, note ? { decision, note } : { decision }, companyId),
    () => {
      const approved = decision === "APPROVE";
      notify(approved ? "Report approved." : "Report sent back.", "success");
      if (approved && nav?.next) router.push(reportHref(nav.next));
      else load.reload();
    },
    "Could not save the review.",
  );
  const unlock = () => run(
    () => unlockDay(id, companyId),
    () => {
      notify("Report unlocked. It can be sent again.", "success");
      load.reload();
    },
    "Could not unlock the report.",
  );
  return {
    ...load, busy, decide, unlock,
  };
}
