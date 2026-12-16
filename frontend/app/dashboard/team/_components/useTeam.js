"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { getTeam } from "@/lib/companySetup";

// The flat /team list. companyId: the company a SUPER_ADMIN chose; enabled = false loads
// nothing yet. reload() fetches again; clear() forgets the people (another company chosen).
export default function useTeam(notify, companyId, enabled) {
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    getTeam(companyId)
      .then((list) => active && setPeople(list))
      .catch((err) => active && notify(getErrorMessage(err, "Could not load the team."), "error"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [notify, version, companyId, enabled]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const clear = useCallback(() => {
    setPeople([]);
    setLoading(true);
  }, []);
  return {
    people, loading, reload, clear,
  };
}
