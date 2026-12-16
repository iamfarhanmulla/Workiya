"use client";

import { api } from "@/lib/apiClient";
import useLoad from "@/hooks/useLoad";
import {
  byDue, completedPerDay, daysRange, lastMonthToDate, monthRange, nextDaysRange, workingDays,
} from "./myDayStats";

// The API caps a page at 200 rows.
const MAX_PAGE = 200;
export const RECENT_REPORTS = 5;
export const UPCOMING_SHOWN = 5;
export const BAR_DAYS = 5;

const pageOf = (res) => res.data?.data || {};

function getPage(path, params) {
  return api.get(path, { params: { page: 1, ...params } }).then(pageOf);
}

// Only the total of a filtered list is needed, so ask for one row.
const countOf = (path, params) => getPage(path, { ...params, pageSize: 1 })
  .then((page) => page.total || 0);

// Every request names the signed-in person, so the numbers are their own whatever the
// company's access scope.
async function loadStats(userId) {
  const now = new Date();
  const own = { assignedTo: userId };
  const mine = { submittedBy: userId };
  const days = workingDays(now, BAR_DAYS);
  const [week, done, donePrev, missed, waiting, sentBack] = await Promise.all([
    getPage("/activities", {
      ...own, ...daysRange(days), status: "Completed", pageSize: MAX_PAGE,
    }),
    countOf("/activities", { ...own, ...monthRange(now), status: "Completed" }),
    countOf("/activities", { ...own, ...lastMonthToDate(now), status: "Completed" }),
    countOf("/activities", { ...own, ...monthRange(now), status: "Missed" }),
    countOf("/submissions", { ...mine, reviewStatus: "Pending" }),
    countOf("/submissions", { ...mine, reviewStatus: "Rejected" }),
  ]);
  return {
    bars: completedPerDay(week.items || [], days, now),
    done,
    donePrev,
    missed,
    waiting,
    sentBack,
  };
}

// Month totals, review totals and completed-per-day bars for the signed-in person.
export function useMyStats(userId) {
  return useLoad(() => loadStats(userId), `stats:${userId}`, "Could not load your numbers.");
}

// The newest reports the person sent, newest first (the API's order).
export function useMyRecentReports(userId) {
  return useLoad(
    () => getPage("/submissions", { submittedBy: userId, pageSize: RECENT_REPORTS })
      .then((page) => page.items || []),
    `recent:${userId}`,
    "Could not load your reports.",
  );
}

// The person's activities due in the next 7 days (not today), soonest first.
export function useMyUpcoming(userId) {
  return useLoad(
    () => getPage("/activities", {
      assignedTo: userId, ...nextDaysRange(new Date(), 7), pageSize: MAX_PAGE,
    }).then((page) => (page.items || [])
      .filter((a) => a.status !== "Cancelled")
      .sort(byDue)),
    `upcoming:${userId}`,
    "Could not load what is coming up.",
  );
}
