"use client";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useHasModule } from "@/hooks/useHasModule";

// True once it is known that the signed-in person's company does not have a module (never
// while the company setup is still loading, so the page does not flash "not available").
export default function useModuleOff(moduleKey) {
  const user = useCurrentUser();
  const { loading } = useCompanySetup();
  const hasModule = useHasModule();
  return Boolean(user) && !loading && !hasModule(moduleKey);
}
