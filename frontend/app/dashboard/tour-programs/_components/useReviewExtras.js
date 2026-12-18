"use client";

import { useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { listDesignations } from "@/lib/companySetup";
import { decideChangeRequest, getTourRules, listChangeRequests } from "@/lib/tourReview";

// The company's designations for the filter ([] when none or not readable).
export function useDesignations(on, companyId) {
  const load = useLoad(
    () => (on ? listDesignations(companyId).catch(() => []) : Promise.resolve([])),
    on ? `designations:${companyId || "own"}` : "",
  );
  return load.data || [];
}

// The company's monthly plan rules (for the coverage colour); null until loaded or unreadable.
export function useTourRules(on, companyId) {
  const load = useLoad(
    () => (on ? getTourRules(companyId).catch(() => null) : Promise.resolve(null)),
    on ? `tour-rules:${companyId || "own"}` : "",
  );
  return load.data?.rules || null;
}

// Change requests of the month: waiting ones (or all), and approve / decline in place.
// onDecided: called after a decision (the list reloads too, its numbers may change).
export function useChangeRequests({
  on, companyId, month, notify, onDecided,
}) {
  const [status, setStatus] = useState("PENDING");
  const [busyId, setBusyId] = useState(null);
  const load = useLoad(
    // Waiting requests show whatever month is picked; "all" lists that month's history.
    () => (on
      ? listChangeRequests(status === "PENDING" ? { status } : { month, status }, companyId)
      : Promise.resolve(null)),
    on ? JSON.stringify([companyId, month, status]) : "",
    "Could not load the change requests.",
  );
  const decide = async (id, decision, note) => {
    setBusyId(id);
    try {
      const body = note ? { decision, note } : { decision };
      await decideChangeRequest(id, body, companyId);
      notify(decision === "APPROVE" ? "Change approved." : "Change declined.", "success");
      load.reload();
      onDecided?.();
      return true;
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the decision."), "error");
      return false;
    } finally {
      setBusyId(null);
    }
  };
  return {
    ...load, status, setStatus, busyId, decide,
  };
}
