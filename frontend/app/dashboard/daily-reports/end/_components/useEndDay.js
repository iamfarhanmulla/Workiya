"use client";

import useLoad from "@/hooks/useLoad";
import { getDay, getToday } from "@/lib/workDays";

// The day in full (GET /days/:id, with its visit list, so planned visits not done can be
// given a reason). Without an id: today's day, found through GET /days/today.
export async function loadEndDay(id) {
  if (id) return getDay(id);
  const { day } = await getToday();
  return day ? getDay(day.id) : null;
}

// The day to end, send or fix. id: the work day (null: today's).
export default function useEndDay(id) {
  return useLoad(
    () => loadEndDay(id),
    id ? `day:${id}` : "today",
    "Could not load the day.",
  );
}
