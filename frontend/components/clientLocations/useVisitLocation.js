"use client";

import { useState } from "react";
import useLoad from "@/hooks/useLoad";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useClientChangeRules from "@/components/clientChanges/useClientChangeRules";
import { getDayRules } from "@/lib/workDays";
import {
  DEFAULT_FAR_VISIT_METERS, DEFAULT_LOCATION_RULES, visitCardKind,
} from "@/lib/clientLocations";

const ADMINS = ["ADMIN", "SUPER_ADMIN"];

// What the visit screen knows about the client's saved location: the rules, the far-visit
// distance (Daily report rules), and what the person did here (tagged, asked to move, said
// "Not now"). checkIn: the visit's check-in, when taken. Loads nothing for a visit without a
// client.
export default function useVisitLocation(activity, checkIn) {
  const user = useCurrentUser();
  const on = Boolean(activity?.accountId);
  const loaded = useClientChangeRules(on);
  const day = useLoad(
    () => (on ? getDayRules(null) : Promise.resolve(null)),
    on ? "visit-day-rules" : "",
    "Could not load the daily report rules.",
  );
  const [st, setSt] = useState({ dismissed: false, sent: null, tagRequired: false });
  const rules = { ...DEFAULT_LOCATION_RULES, ...loaded.rules };
  const farM = day.data?.rules?.farVisitMeters ?? DEFAULT_FAR_VISIT_METERS;
  const canAsk = ADMINS.includes(user?.roleCode) || Boolean(rules.enabled);
  const kind = loaded.loaded ? visitCardKind({
    activity, rules, farM, checkIn, canAsk, ...st,
  }) : null;
  return {
    kind,
    rules,
    farM,
    canAsk,
    tagRequired: st.tagRequired,
    dismiss: () => setSt((s) => ({ ...s, dismissed: true })),
    setSent: (sent) => setSt((s) => ({ ...s, sent })),
    requireTag: () => setSt((s) => ({ ...s, dismissed: false, tagRequired: true })),
  };
}
