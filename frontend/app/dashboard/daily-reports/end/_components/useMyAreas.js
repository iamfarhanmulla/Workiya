"use client";

import useLoad from "@/hooks/useLoad";
import { useCan } from "@/hooks/useCan";
import { useHasModule } from "@/hooks/useHasModule";
import { listAreas } from "@/lib/companySetup";

const NONE = Object.freeze([]);

// The company's areas (GET /territory/areas), when the person may read them: the company has
// the Territory module and their role has Territory view. Otherwise an empty list, and the
// page offers only the areas already on the day.
export default function useMyAreas() {
  const hasModule = useHasModule();
  const can = useCan();
  const readable = hasModule("TERRITORY") && can("TERRITORY", "VIEW");
  const list = useLoad(
    () => (readable ? listAreas() : Promise.resolve(NONE)),
    readable ? "areas" : "no-areas",
  );
  return { areas: list.data || NONE, readable };
}
