"use client";

import { useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getTeamToday } from "@/lib/workDays";
import { dateKey, shiftDays } from "@/components/days/dayFormat";

export const NO_FILTERS = Object.freeze({
  day: "today", branchId: "", chip: "ALL", search: "", designation: "",
});

// The API query for the chosen day and HQ (today needs no date: the company's today).
export function teamQuery({ day, branchId }, now = new Date()) {
  const params = {};
  if (day === "yesterday") params.date = dateKey(shiftDays(now, -1));
  if (branchId) params.branchId = branchId;
  return params;
}

// Team today data plus the filters. scope: useDayCompany(); enabled: false when the page
// is not available to this person (nothing is loaded then).
export default function useTeamToday(scope, enabled = true) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const query = teamQuery(filters);
  const on = scope.ready && enabled;
  const key = on ? JSON.stringify([scope.companyId, query]) : "";
  const load = useLoad(
    () => (on ? getTeamToday(query, scope.companyId) : Promise.resolve(null)),
    key,
    "Could not load team today.",
  );
  return { ...load, filters, setFilter };
}
