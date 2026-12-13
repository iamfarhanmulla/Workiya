"use client";

import { useCallback } from "react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { canWith } from "@/lib/accessDefaults";

// can(module, action): whether the signed-in person may take an action (Role access, see
// backend constants/permissions.js). The Super Admin and the Company Admin always may; a
// Manager or Employee follows their company's access, which arrives with the company setup
// (the defaults until then). Hiding a button is only a convenience; the API decides.
export function useCan() {
  const user = useCurrentUser();
  const { access = null } = useCompanySetup();
  return useCallback(
    (moduleKey, action) => Boolean(user) && canWith(user.roleCode, access, moduleKey, action),
    [user, access],
  );
}

export default useCan;
