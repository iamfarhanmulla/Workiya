"use client";

import { createContext, useContext } from "react";

// The company a SUPER_ADMIN is working in on the current page (null: none chosen). Hooks that
// read company settings (labels, setup, custom fields) follow it, so a SUPER_ADMIN sees what
// that company's admin sees. Pages give it a value only for a SUPER_ADMIN.
const CompanyScope = createContext(null);

export const CompanyScopeProvider = CompanyScope.Provider;

export function useCompanyScope() {
  return useContext(CompanyScope);
}
