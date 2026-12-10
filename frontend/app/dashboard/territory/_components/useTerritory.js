"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import {
  deleteArea, deleteBranch, getTeam, getTerritorySummary, listAreas, listBranches,
} from "@/lib/companySetup";

// Runs load() whenever its inputs change and keeps the latest result; stale answers from an
// earlier run are dropped.
function useLoaded(load, notify, message, initial) {
  const [value, setValue] = useState(initial);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    load()
      .then((result) => active && setValue(result))
      .catch((err) => active && notify(getErrorMessage(err, message), "error"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [load, notify, message]);
  return { value, loading };
}

const EMPTY = Object.freeze({ summary: null, branches: [], people: [] });
const noAreas = () => Promise.resolve([]);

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
  const base = useLoaded(loadBase, notify, "Could not load the territory.", EMPTY);
  const { branches } = base.value;
  const selectedId = branches.some((b) => b.id === chosenId) ? chosenId : branches[0]?.id;
  const loadAreas = useCallback(
    () => (selectedId ? listAreas(selectedId, companyId) : noAreas()),
    // version: reload the areas after a save as well.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedId, version, companyId],
  );
  const areas = useLoaded(loadAreas, notify, "Could not load the areas.", []);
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
