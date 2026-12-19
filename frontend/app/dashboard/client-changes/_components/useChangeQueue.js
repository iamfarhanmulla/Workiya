"use client";

import { useEffect, useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { announceChange, approveRequests, listClientChanges } from "@/lib/clientChanges";
import { downloadCsv, toCsv } from "@/components/days/csv";
import { fetchAllPages } from "@/app/dashboard/daily-reports/_components/review/reportsQuery";
import {
  approveToast, canPick, CSV_COLUMNS, mergePeople, NO_FILTERS, toQuery,
} from "./queueModel";

const SEARCH_DELAY_MS = 300;

function useDebounced(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

// Tab, filters and page; any change but the page goes back to page 1.
function useListState() {
  const [state, setState] = useState({ tab: "WAITING", filters: NO_FILTERS, page: 1 });
  return {
    ...state,
    setTab: (tab) => setState((s) => ({ ...s, tab, page: 1 })),
    setFilter: (key, value) => setState((s) => ({
      ...s, filters: { ...s.filters, [key]: value }, page: 1,
    })),
    setPage: (page) => setState((s) => ({ ...s, page })),
  };
}

// The ticked rows of the page that is loaded (a new load starts with none).
function useSelection(loadKey) {
  const [picked, setPicked] = useState({ key: null, ids: [] });
  const ids = picked.key === loadKey ? picked.ids : [];
  const toggle = (id) => setPicked({
    key: loadKey, ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
  });
  const setAll = (all, pickable) => setPicked({ key: loadKey, ids: all ? pickable : [] });
  return { ids, toggle, setAll };
}

// The people seen in the list so far (the person filter's choices).
function usePeople(items) {
  const [people, setPeople] = useState({ items: null, list: [] });
  if (items && items !== people.items) {
    setPeople({ items, list: mergePeople(people.list, items) });
  }
  return people.list;
}

async function approveSelected(ids, companyId, notify, reload) {
  try {
    const { message, type } = approveToast(await approveRequests(ids, companyId));
    notify(message, type);
    announceChange();
  } catch (err) {
    notify(getErrorMessage(err, "Could not approve the selected requests."), "error");
  }
  reload();
}

async function exportRows(query, companyId, notify) {
  try {
    const data = await fetchAllPages((page, pageSize) => listClientChanges(
      { ...query, page, pageSize },
      companyId,
    ));
    downloadCsv(`client-changes-${query.status.toLowerCase()}.csv`, toCsv(data.items, CSV_COLUMNS));
  } catch (err) {
    notify(getErrorMessage(err, "Could not export the requests."), "error");
  }
}

// Everything the Client changes list needs. scope: useDayCompany(); enabled: false when the
// page is not available (nothing is loaded then).
export default function useChangeQueue(scope, notify, enabled = true) {
  const list = useListState();
  const search = useDebounced(list.filters.search);
  const query = toQuery(list.tab, { ...list.filters, search }, list.page);
  const on = scope.ready && enabled;
  const key = on ? JSON.stringify([scope.companyId, query]) : "";
  const load = useLoad(
    () => (on ? listClientChanges(query, scope.companyId) : Promise.resolve(null)),
    key,
    "Could not load the requests.",
  );
  const selection = useSelection(key);
  const people = usePeople(load.data?.items);
  const pickable = (load.data?.items || []).filter(canPick).map((i) => i.id);
  return {
    ...list,
    ...load,
    selection,
    pickable,
    people,
    approve: () => approveSelected(selection.ids, scope.companyId, notify, load.reload),
    exportCsv: () => exportRows(query, scope.companyId, notify),
  };
}
