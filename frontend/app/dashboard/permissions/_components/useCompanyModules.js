"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import {
  changeCompanyPlan, getCompanyModules, resetCompanyModules, saveCompanyModules,
} from "@/lib/plans";

// One company's plan and modules, with the Super Admin's actions on them.
// notify(message, type): the page's toast. companyId null loads nothing.
export default function useCompanyModules(companyId, notify) {
  // key: which company and load the answer belongs to, so another company's modules never
  // show while the chosen one loads.
  const [loaded, setLoaded] = useState({ key: null, view: null, error: "" });
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const key = `${companyId}:${version}`;

  useEffect(() => {
    if (!companyId) return undefined;
    let active = true;
    getCompanyModules(companyId)
      .then((view) => active && setLoaded({ key, view, error: "" }))
      .catch((err) => active && setLoaded({
        key, view: null, error: getErrorMessage(err, "Could not load the modules."),
      }));
    return () => {
      active = false;
    };
  }, [companyId, key]);

  // Runs one change; the answer is the company's new modules.
  const run = useCallback(async (work, message) => {
    setBusy(true);
    try {
      const view = await work();
      setLoaded({ key, view, error: "" });
      notify(message, "success");
      return true;
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the change."), "error");
      return false;
    } finally {
      setBusy(false);
    }
  }, [notify, key]);

  const mine = loaded.key === key ? loaded : { view: null, error: "" };
  return {
    view: mine.view,
    error: mine.error,
    busy,
    reload: useCallback(() => setVersion((v) => v + 1), []),
    toggle: (moduleKey, on, name) => run(
      () => saveCompanyModules(companyId, { [moduleKey]: on }),
      `${name} switched ${on ? "on" : "off"}.`,
    ),
    reset: () => run(() => resetCompanyModules(companyId), "Modules reset to the plan."),
    changePlan: (code) => run(() => changeCompanyPlan(companyId, code), "Plan changed."),
  };
}
