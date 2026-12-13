"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import {
  copyAccess, getGrid, resetGrid, saveGrid,
} from "@/lib/permissions";

const toDraft = (grid) => Object.fromEntries(grid.modules.map((m) => [
  m.key, { granted: m.granted, scope: m.scope },
]));

// Loads a role's grid; key says which company, role and load the answer belongs to.
function useGrid(companyId, loadRole, key, setDraft) {
  const [loaded, setLoaded] = useState({ key: null, grid: null, error: "" });
  useEffect(() => {
    if (!companyId) return undefined;
    let active = true;
    getGrid(companyId, loadRole)
      .then((grid) => {
        if (!active) return;
        setLoaded({ key, grid, error: "" });
        setDraft(toDraft(grid));
      })
      .catch((err) => active && setLoaded({
        key, grid: null, error: getErrorMessage(err, "Could not load the access."),
      }));
    return () => {
      active = false;
    };
  }, [companyId, loadRole, key, setDraft]);
  return [loaded, setLoaded];
}

// One role's grid in one company, with an unsaved draft the screen edits. For "ADMIN" (always
// full access, never saved) the Manager grid is read only for its module list.
export default function useRoleAccess(companyId, role, notify) {
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const loadRole = role === "ADMIN" ? "MANAGER" : role;
  const key = `${companyId}:${loadRole}:${version}`;
  const [loaded, setLoaded] = useGrid(companyId, loadRole, key, setDraft);

  const run = useCallback(async (work, message) => {
    setBusy(true);
    try {
      const grid = await work();
      if (grid) {
        setLoaded({ key, grid, error: "" });
        setDraft(toDraft(grid));
      } else {
        setVersion((v) => v + 1);
      }
      notify(message, "success");
      return true;
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the access."), "error");
      return false;
    } finally {
      setBusy(false);
    }
  }, [key, notify, setLoaded]);

  const mine = loaded.key === key ? loaded : { grid: null, error: "" };
  return {
    grid: mine.grid,
    error: mine.error,
    loading: !mine.grid && !mine.error,
    draft,
    setRow: (moduleKey, change) => setDraft((d) => ({
      ...d, [moduleKey]: { ...d[moduleKey], ...change },
    })),
    busy,
    reload: useCallback(() => setVersion((v) => v + 1), []),
    save: (modules) => run(() => saveGrid(companyId, role, modules), "Access saved."),
    reset: () => run(() => resetGrid(companyId, role), "Access reset to the defaults."),
    copy: (fromCompanyId) => run(
      async () => {
        await copyAccess(companyId, fromCompanyId);
        return null;
      },
      "Access copied.",
    ),
  };
}
