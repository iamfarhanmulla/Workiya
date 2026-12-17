"use client";

import { useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getAttendance, monthKey } from "@/lib/workDays";

// The month grid for the chosen month and HQ. scope: useDayCompany(); enabled: false when
// the module is off (nothing is loaded then).
export default function useTeamAttendance(scope, enabled = true) {
  const [month, setMonth] = useState(monthKey());
  const [branchId, setBranchId] = useState("");
  const query = branchId ? { month, branchId } : { month };
  const on = scope.ready && enabled;
  const key = on ? JSON.stringify([scope.companyId, query]) : "";
  const load = useLoad(
    () => (on ? getAttendance(query, scope.companyId) : Promise.resolve(null)),
    key,
    "Could not load attendance.",
  );
  return {
    ...load, month, setMonth, branchId, setBranchId,
  };
}
