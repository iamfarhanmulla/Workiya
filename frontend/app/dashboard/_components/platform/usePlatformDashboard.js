"use client";

import { useCallback, useEffect, useState } from "react";
import useLoad from "@/hooks/useLoad";
import useRecordList from "@/hooks/useRecordList";
import { getErrorMessage } from "@/lib/apiClient";
import { getOverview, resendInvite } from "@/lib/platform";
import { listPlans } from "@/lib/plans";

// The overview (totals, weekly visits, recent changes), loaded again with reload().
function useOverview() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ version: -1, data: null, error: "" });
  useEffect(() => {
    let active = true;
    getOverview()
      .then((data) => active && setResult({ version, data, error: "" }))
      .catch((err) => active && setResult({
        version, data: null, error: getErrorMessage(err, "Could not load the overview."),
      }));
    return () => {
      active = false;
    };
  }, [version]);
  return {
    ...result,
    loading: result.version !== version,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
}

// Everything the Super Admin dashboard shows. notify(message, type): the page's toast.
// plans: only for the estimated revenue, so a failure there just leaves that card out.
export default function usePlatformDashboard(notify) {
  const overview = useOverview();
  const companies = useRecordList("/companies");
  const plans = useLoad(listPlans, "plans", "Could not load the plans.");
  const [busyKey, setBusyKey] = useState(null);
  const reloadAll = () => {
    overview.reload();
    companies.reload();
    plans.reload();
  };
  const resend = async (key, userId) => {
    setBusyKey(key);
    try {
      await resendInvite(userId);
      notify("Invite sent again.", "success");
      companies.reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not resend the invite."), "error");
    } finally {
      setBusyKey(null);
    }
  };
  return {
    overview, companies, plans, reloadAll, resend, busyKey,
  };
}
