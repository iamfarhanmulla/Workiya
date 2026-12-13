"use client";

import { useEffect, useState } from "react";
import { listPlans } from "@/lib/plans";

// Plans WorKiya offers (active ones), for plan pickers. Empty until loaded or on an error.
export default function usePlanOptions() {
  const [plans, setPlans] = useState([]);
  useEffect(() => {
    let active = true;
    listPlans()
      .then((list) => active && setPlans(list.filter((p) => p.isActive)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return plans;
}
