"use client";

import { useEffect } from "react";
import { api } from "@/lib/apiClient";
import { canSubmitReport } from "./activityConfig";

// ?open=<id> (e.g. after "Add a visit"): loads that visit once and opens its report form when
// the person can send it, else its details. The parameter is then removed from the address.
export default function useOpenFromUrl(actions, user) {
  const ready = Boolean(user);
  useEffect(() => {
    if (!ready) return undefined;
    const url = new URL(window.location.href);
    const id = Number(url.searchParams.get("open"));
    if (!id) return undefined;
    let active = true;
    url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
    api.get(`/activities/${id}`)
      .then((res) => {
        const activity = res.data?.data;
        if (!active || !activity) return;
        if (canSubmitReport(activity, user)) actions.openReport(activity);
        else actions.openView(activity);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when signed in
}
