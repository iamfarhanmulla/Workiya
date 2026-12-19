"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";
import { useCan } from "@/hooks/useCan";
import useClientChangeRules from "@/components/clientChanges/useClientChangeRules";
import { approverWord, askRights, listMyRequests } from "@/lib/clientChanges";

// How many of the person's requests are waiting (the "My requests" button).
function useMyWaiting(enabled, version) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    listMyRequests({ status: "PENDING", page: 1, pageSize: 1 })
      .then((data) => active && setCount(data?.counts?.PENDING ?? data?.total ?? 0))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, version]);
  return count;
}

// How many of the clients the person sees are waiting for approval (the chip's count).
function useWaitingClients(enabled, version) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    api.get("/accounts/type-counts", { params: { listStatus: "PENDING" } })
      .then((res) => {
        const rows = res.data?.data?.byType || [];
        if (active) setCount(rows.reduce((sum, r) => sum + Number(r.total || 0), 0));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, version]);
  return count;
}

// Asking for client changes on the Clients page: what the person may ask for (rules and role),
// who approves, and the counts for the "My requests" button and the waiting chip.
// user: the signed-in person; version: the list's reload counter.
export default function useClientAsking(user, version) {
  const can = useCan();
  const role = user?.roleCode;
  const askers = role === "EMPLOYEE" || role === "MANAGER";
  const { rules } = useClientChangeRules(askers && can("CLIENT_CHANGES", "VIEW"));
  const rights = askRights(rules, role, can("CLIENTS", "EDIT"));
  const mayAsk = rights.asking && can("CLIENT_CHANGES", "ADD");
  const viewer = askers && can("CLIENT_CHANGES", "VIEW");
  return {
    rules,
    approver: approverWord(rules),
    add: mayAsk && rights.add,
    edit: mayAsk && rights.edit,
    remove: mayAsk && rights.remove,
    asking: mayAsk,
    showStatus: viewer && rules.enabled,
    myWaiting: useMyWaiting(viewer, version),
    waitingClients: useWaitingClients(viewer && rules.enabled, version),
  };
}
