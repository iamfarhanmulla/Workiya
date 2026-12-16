"use client";

import { useSelector } from "react-redux";
import { selectUser } from "@/store/authSlice";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCan } from "@/hooks/useCan";
import { SETTINGS_ROLES, buildNav } from "@/components/navConfig";

// The signed-in person's menu: entries from buildNav plus whether the company settings
// links show. WorKiya's own admin sees every module; everyone else only their company's.
export default function useShellNav() {
  const user = useSelector(selectUser);
  const { t } = useTerminology();
  const { features, modules } = useCompanySetup();
  const can = useCan();
  const roleCode = user?.roleCode;
  const entries = buildNav(t, roleCode, features, roleCode === "SUPER_ADMIN" ? null : modules, can);
  return {
    user, roleCode, t, entries, showSettings: SETTINGS_ROLES.includes(roleCode),
  };
}
