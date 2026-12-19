"use client";

import { useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { listMyRequests, withdrawRequest } from "@/lib/clientChanges";

export const PAGE_SIZE = 15;

// The status chips of My requests: the first four always, the rest only when used.
export const MY_CHIPS = Object.freeze([
  { key: "ALL", label: "All", always: true },
  { key: "PENDING", label: "Waiting", always: true },
  { key: "APPROVED", label: "Approved", always: true },
  { key: "PARTLY_APPROVED", label: "Partly approved" },
  { key: "REJECTED", label: "Rejected", always: true },
  { key: "MERGED", label: "Kept existing" },
  { key: "WITHDRAWN", label: "Withdrawn" },
]);

export const shownChips = (counts = {}) => MY_CHIPS.filter((c) => c.always || counts[c.key] > 0);

// GET /client-changes/mine with the status chip and the page; withdraw(request) takes a waiting
// request back. notify(message, type) shows a toast.
export default function useMyRequests(notify) {
  const [query, setQuery] = useState({ status: "ALL", page: 1 });
  const load = useLoad(
    () => listMyRequests({ ...query, pageSize: PAGE_SIZE }),
    JSON.stringify(query),
    "Could not load your requests.",
  );
  const withdraw = async (request) => {
    try {
      await withdrawRequest(request.id);
      notify(`Request for ${request.client.name} withdrawn.`, "success");
      load.reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not withdraw the request."), "error");
    }
  };
  return {
    ...load,
    ...query,
    setStatus: (status) => setQuery({ status, page: 1 }),
    setPage: (page) => setQuery((q) => ({ ...q, page })),
    withdraw,
  };
}
