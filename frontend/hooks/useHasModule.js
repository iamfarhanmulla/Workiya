"use client";

import { useCallback } from "react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanySetup } from "@/hooks/useCompanySetup";

// hasModule(key): whether the signed-in user's company can use a module (see backend
// constants/modules.js). WorKiya's own admin works on every company and always can. Hiding a
// button is only a convenience; the API refuses a switched-off module too.
export function useHasModule() {
  const user = useCurrentUser();
  const { modules = [] } = useCompanySetup();
  const superAdmin = user?.roleCode === "SUPER_ADMIN";
  return useCallback((key) => superAdmin || modules.includes(key), [superAdmin, modules]);
}

export default useHasModule;
