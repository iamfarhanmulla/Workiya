"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import {
  deleteArea, deleteBranch, getTeam, getTerritorySummary, listAreas, listBranches,
} from "@/lib/companySetup";

// Runs load() whenever its inputs change; stale answers from an earlier run are dropped.
// scope: what the data belongs to (company, HQ). After a reload in the same scope (a save) the
// old data stays until the new answer arrives; in a new scope it is never shown.
function useLoaded(load, notify, message, initial, scope) {
  const [result, setResult] = useState({ scope: null, value: initial, done: false });
  useEffect(() => {
    let active = true;
    load()
      .then((value) => active && setResult({ scope, value, done: true }))
      .catch((err) => {
        if (!active) return;
        notify(getErrorMessage(err, message), "error");
        setResult({ scope, value: initial, done: true });
      });
    return () => {
      active = false;
    };
  }, [load, notify, message, initial, scope]);
  const current = result.scope === scope;
  return { value: current ? result.value : initial, loading: !current || !result.done };
}

const EMPTY = Object.freeze({ summary: null, branches: [], people: [] });
const noAreas = () => Promise.resolve([]);
const NO_AREAS = Object.freeze([]);

// Territory page data: summary, HQs, the chosen HQ's areas and the people who can cover them.
// companyId: the company a SUPER_ADMIN chose; enabled = false loads nothing (none chosen yet).
export default function useTerritory(notify, { companyId = null, enabled = true } = {}) {
  const [version, setVersion] = useState(0);
  const [chosenId, setChosenId] = useState(null);
  const loadBase = useCallback(async () => {
    if (!enabled) return EMPTY;
    const [summary, branches, team] = await Promise.all([
      getTerritorySummary(companyId), listBranches(companyId), getTeam(companyId),
    ]);
    const people = team.filter((p) => p.isActive && p.roleCode !== "ADMIN");
    return {
      summary, branches, people, version,
    };
  }, [version, companyId, enabled]);
  const base = useLoaded(loadBase, notify, "Could not load the territory.", EMPTY, `${companyId}`);
  const { branches } = base.value;
  const selectedId = branches.some((b) => b.id === chosenId) ? chosenId : branches[0]?.id;
  const loadAreas = useCallback(
    () => (selectedId ? listAreas(selectedId, companyId) : noAreas()),
    // version: reload the areas after a save as well.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedId, version, companyId],
  );
  const areas = useLoaded(
    loadAreas,
    notify,
    "Could not load the areas.",
    NO_AREAS,
    `${companyId}|${selectedId}`,
  );
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const remove = useCallback(async (kind, item) => {
    try {
      await (kind === "branch" ? deleteBranch(item.id, companyId) : deleteArea(item.id, companyId));
      notify(`${item.name} deleted.`, "success");
      refresh();
    } catch (err) {
      notify(getErrorMessage(err, `Could not delete ${item.name}.`), "error");
    }
  }, [notify, refresh, companyId]);
  return {
    ...base.value,
    areas: areas.value,
    selected: branches.find((b) => b.id === selectedId) ?? null,
    selectedId: selectedId ?? null,
    setSelectedId: setChosenId,
    loading: base.loading,
    areasLoading: areas.loading,
    refresh,
    remove,
    companyId,
  };
}
