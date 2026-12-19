"use client";

import { useSelector } from "react-redux";
import { selectUser } from "@/store/authSlice";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCan } from "@/hooks/useCan";
import { SETTINGS_ROLES, buildNav } from "@/components/navConfig";
import usePendingChanges from "@/components/shell/usePendingChanges";

const CHANGES_HREF = "/dashboard/client-changes";

// The signed-in person's menu: entries from buildNav plus whether the company settings
// links show. WorKiya's own admin sees every module; everyone else only their company's.
// Client changes carries how many requests wait (badge); the Super Admin has no company of
// their own, so no count.
export default function useShellNav() {
  const user = useSelector(selectUser);
  const { t } = useTerminology();
  const { features, modules } = useCompanySetup();
  const can = useCan();
  const roleCode = user?.roleCode;
  const built = buildNav(t, roleCode, features, roleCode === "SUPER_ADMIN" ? null : modules, can);
  const hasChanges = built.some((e) => e.href === CHANGES_HREF);
  const pending = usePendingChanges(hasChanges && roleCode !== "SUPER_ADMIN");
  const entries = pending
    ? built.map((e) => (e.href === CHANGES_HREF ? { ...e, badge: pending } : e))
    : built;
  return {
    user, roleCode, t, entries, showSettings: SETTINGS_ROLES.includes(roleCode),
  };
}
