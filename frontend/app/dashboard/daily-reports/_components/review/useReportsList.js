"use client";

import { useEffect, useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { approveDays, listDays } from "@/lib/workDays";
import { downloadCsv, toCsv } from "@/components/days/csv";
import { dateKey } from "@/components/days/dayFormat";
import {
  CSV_COLUMNS, EXPORT_MAX, NO_FILTERS, fetchAllPages, toQuery, unflaggedIds,
} from "./reportsQuery";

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

// Tab, filters and page; any change of tab or filter goes back to page 1.
function useListState() {
  const [state, setState] = useState({ tab: "TO_REVIEW", filters: NO_FILTERS, page: 1 });
  return {
    ...state,
    setTab: (tab) => setState((s) => ({ ...s, tab, page: 1 })),
    setFilter: (key, value) => setState((s) => ({
      ...s, filters: { ...s.filters, [key]: value }, page: 1,
    })),
    setPage: (page) => setState((s) => ({ ...s, page })),
  };
}

// The ticked rows. A newly loaded "To review" page starts with every unflagged row ticked.
function useSelection(loadKey, data, tab) {
  const [picked, setPicked] = useState({ key: null, ids: [] });
  const fresh = picked.key === loadKey;
  const defaults = tab === "TO_REVIEW" ? unflaggedIds(data?.items) : [];
  const ids = fresh ? picked.ids : defaults;
  const toggle = (id) => setPicked({
    key: loadKey, ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
  });
  const setAll = (all) => setPicked({ key: loadKey, ids: all ? data.items.map((d) => d.id) : [] });
  return { ids, toggle, setAll };
}

// "Approve selected": approves the ticked reports, says what was skipped, reloads.
async function approveSelected(ids, companyId, notify, reload) {
  try {
    const { approved = [], skipped = [] } = await approveDays(ids, companyId);
    const tail = skipped.length ? ` ${skipped.length} could not be approved.` : "";
    notify(`Approved ${approved.length}.${tail}`, skipped.length ? "warning" : "success");
  } catch (err) {
    notify(getErrorMessage(err, "Could not approve the selected reports."), "error");
  }
  reload();
}

// Saves every report of the current filter (all pages, up to EXPORT_MAX rows) as a CSV file.
async function exportReports(query, companyId, notify) {
  try {
    const data = await fetchAllPages((page, pageSize) => listDays(
      { ...query, page, pageSize },
      companyId,
    ));
    const csv = toCsv(data.items, CSV_COLUMNS);
    downloadCsv(`daily-reports-${query.tab.toLowerCase()}-${dateKey()}.csv`, csv);
    if (data.capped) {
      const of = `${EXPORT_MAX.toLocaleString("en-IN")} of ${data.total.toLocaleString("en-IN")}`;
      notify(`Saved the first ${of} reports. Narrow the dates to export the rest.`, "warning");
    }
  } catch (err) {
    notify(getErrorMessage(err, "Could not export the reports."), "error");
  }
}

// Everything the manager's Daily reports list needs. scope: useDayCompany(); enabled: false
// when the module is off (nothing is loaded then).
export default function useReportsList(scope, notify, enabled = true) {
  const list = useListState();
  const search = useDebounced(list.filters.search);
  const query = toQuery(list.tab, { ...list.filters, search }, list.page);
  const on = scope.ready && enabled;
  const key = on ? JSON.stringify([scope.companyId, query]) : "";
  const load = useLoad(
    () => (on ? listDays(query, scope.companyId) : Promise.resolve(null)),
    key,
    "Could not load the reports.",
  );
  const selection = useSelection(key, load.data, list.tab);
  return {
    ...list,
    ...load,
    selection,
    approve: () => approveSelected(selection.ids, scope.companyId, notify, load.reload),
    exportCsv: () => exportReports(query, scope.companyId, notify),
  };
}
