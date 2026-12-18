"use client";

import { useEffect, useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import {
  approveTourPrograms, defaultReviewMonth, listTourPrograms, remindTourPrograms,
} from "@/lib/tourReview";
import { downloadCsv, toCsv } from "@/components/days/csv";
import { fetchAllPages } from "@/app/dashboard/daily-reports/_components/review/reportsQuery";
import {
  CSV_COLUMNS, NO_FILTERS, preselectIds, toQuery,
} from "./reviewModel";

const SEARCH_DELAY_MS = 300;

// The search box waits for a pause in typing before asking the server.
function useDebounced(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

// Month, tab, filters and page; any change but the page goes back to page 1.
function useListState() {
  const [state, setState] = useState({
    month: defaultReviewMonth(), tab: "ALL", filters: NO_FILTERS, page: 1,
  });
  return {
    ...state,
    setMonth: (month) => setState((s) => ({ ...s, month, page: 1 })),
    setTab: (tab) => setState((s) => ({ ...s, tab, page: 1 })),
    setFilter: (key, value) => setState((s) => ({
      ...s, filters: { ...s.filters, [key]: value }, page: 1,
    })),
    setPage: (page) => setState((s) => ({ ...s, page })),
  };
}

// The ticked rows: a newly loaded page starts with the sent plans that have no warnings.
function useSelection(loadKey, items) {
  const [picked, setPicked] = useState({ key: null, ids: [] });
  const ids = picked.key === loadKey ? picked.ids : preselectIds(items);
  const toggle = (id) => setPicked({
    key: loadKey, ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
  });
  const setAll = (all, pickable) => setPicked({ key: loadKey, ids: all ? pickable : [] });
  return { ids, toggle, setAll };
}

async function approveSelected(ids, companyId, notify, reload) {
  try {
    const { approved = [], skipped = [] } = await approveTourPrograms(ids, companyId);
    const tail = skipped.length ? ` ${skipped.length} could not be approved.` : "";
    notify(`Approved ${approved.length}.${tail}`, skipped.length ? "warning" : "success");
  } catch (err) {
    notify(getErrorMessage(err, "Could not approve the selected plans."), "error");
  }
  reload();
}

// Reminds one person (or several) to make or fix their plan for the month.
async function remindPeople(month, people, companyId, notify) {
  try {
    const { sent = [], skipped = [] } = await remindTourPrograms(
      month,
      people.map((p) => p.id),
      companyId,
    );
    if (sent.length === 1 && people.length === 1) {
      notify(`Reminder sent to ${people[0].name}.`, "success");
    } else if (sent.length) {
      notify(`Reminders sent: ${sent.length}.`, "success");
    }
    if (skipped.length) {
      const why = skipped[0].reason ? `: ${skipped[0].reason}` : ".";
      notify(`${skipped.length} not reminded${why}`, "warning");
    }
  } catch (err) {
    notify(getErrorMessage(err, "Could not send the reminder."), "error");
  }
}

async function exportPlans(query, companyId, notify) {
  try {
    const data = await fetchAllPages((page, pageSize) => listTourPrograms(
      { ...query, page, pageSize },
      companyId,
    ));
    const name = `monthly-plans-${query.month}-${query.tab.toLowerCase()}.csv`;
    downloadCsv(name, toCsv(data.items, CSV_COLUMNS));
    if (data.capped) {
      notify(`Saved the first ${data.items.length} of ${data.total} people.`, "warning");
    }
  } catch (err) {
    notify(getErrorMessage(err, "Could not export the plans."), "error");
  }
}

// Everything the reviewer's list needs. scope: useDayCompany(); enabled: false when the page
// is not available (nothing is loaded then).
export default function useTourList(scope, notify, enabled = true) {
  const list = useListState();
  const search = useDebounced(list.filters.search);
  const query = toQuery(list.month, list.tab, { ...list.filters, search }, list.page);
  const on = scope.ready && enabled;
  const key = on ? JSON.stringify([scope.companyId, query]) : "";
  const load = useLoad(
    () => (on ? listTourPrograms(query, scope.companyId) : Promise.resolve(null)),
    key,
    "Could not load the plans.",
  );
  const selection = useSelection(key, load.data?.items);
  return {
    ...list,
    ...load,
    selection,
    approve: () => approveSelected(selection.ids, scope.companyId, notify, load.reload),
    remind: (people) => remindPeople(list.month, people, scope.companyId, notify),
    exportCsv: () => exportPlans(query, scope.companyId, notify),
  };
}
