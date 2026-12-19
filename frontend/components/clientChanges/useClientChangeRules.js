"use client";

import useLoad from "@/hooks/useLoad";
import { DEFAULT_CLIENT_CHANGE_RULES, getClientChangeRules } from "@/lib/clientChanges";

// The company's client change rules (the defaults until they arrive or when they fail).
// enabled: false loads nothing; companyId: the Super Admin's chosen company.
export default function useClientChangeRules(enabled = true, companyId = null) {
  const load = useLoad(
    () => (enabled ? getClientChangeRules(companyId) : Promise.resolve(null)),
    enabled ? `rules-${companyId || "own"}` : "",
    "Could not load the client change rules.",
  );
  return {
    rules: load.data || DEFAULT_CLIENT_CHANGE_RULES,
    loaded: Boolean(load.data),
    reload: load.reload,
  };
}
