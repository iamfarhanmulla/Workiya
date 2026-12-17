"use client";

import useLoad from "@/hooks/useLoad";
import { getDay, getToday } from "@/lib/workDays";

// The day to end, send or fix: GET /days/:id when the page has an id, else today's day.
export default function useEndDay(id) {
  return useLoad(
    async () => (id ? getDay(id) : (await getToday()).day),
    id ? `day:${id}` : "today",
    "Could not load the day.",
  );
}
