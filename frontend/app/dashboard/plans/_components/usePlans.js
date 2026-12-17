"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { getModuleCatalog, listPlans } from "@/lib/plans";

const EMPTY = Object.freeze({
  version: -1, plans: [], modules: [], groups: [], error: "",
});

// Every plan plus the module list (names and groups) the cards and the form show.
export default function usePlans() {
  const [state, setState] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([listPlans(), getModuleCatalog()])
      .then(([plans, catalog]) => active && setState({
        version, plans, modules: catalog.modules, groups: catalog.groups, error: "",
      }))
      .catch((err) => active && setState((s) => ({
        ...s, version, error: getErrorMessage(err, "Could not load the plans."),
      })));
    return () => {
      active = false;
    };
  }, [version]);
  return {
    ...state,
    // Still loading the first time; a reload keeps the old cards until the new ones arrive.
    loading: state.version === -1,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
}

// The code of the plan most companies use (none when no plan has a company, or on a tie).
export function mostUsedPlan(plans) {
  const top = Math.max(0, ...plans.map((p) => p.companyCount || 0));
  const leaders = plans.filter((p) => top > 0 && p.companyCount === top);
  return leaders.length === 1 ? leaders[0].code : null;
}

// "1 company", "5 companies".
export const companiesLabel = (count) => (count === 1 ? "1 company" : `${count || 0} companies`);

// "1 module", "4 modules".
export const modulesLabel = (count) => (count === 1 ? "1 module" : `${count} modules`);
