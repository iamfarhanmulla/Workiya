"use client";

import { useEffect, useState } from "react";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCustomFields } from "@/hooks/useCustomFields";
import { useTerminology } from "@/hooks/useTerminology";
import { listAreas } from "@/lib/companySetup";
import { fieldsForType } from "@/app/dashboard/accounts/_components/accountForm";

// Areas for the area drop-down (only when the company uses territory).
function useAreas(enabled) {
  const [areas, setAreas] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    listAreas(null, null).then((list) => active && setAreas(list || [])).catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);
  return areas;
}

// What the ask forms offer: client types, the chosen type's categories, areas, the type's
// custom fields and the company's words. clientTypeId: the form's type ("" for none).
export default function useAskOptions(clientTypeId) {
  const { clientTypes, features } = useCompanySetup();
  const { fields } = useCustomFields("ACCOUNT", null);
  const { t } = useTerminology();
  const areas = useAreas(features.territory);
  const type = clientTypes.find((c) => String(c.id) === String(clientTypeId)) || null;
  return {
    types: clientTypes,
    type,
    categories: type?.categories ?? [],
    areas,
    territory: Boolean(features.territory),
    allFields: fields || [],
    customFields: fieldsForType(fields || [], clientTypeId),
    singular: type?.singular || t("account.singular"),
    areaWord: t("area.singular"),
    t,
  };
}
