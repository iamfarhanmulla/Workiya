"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import AddVisitSheet from "@/components/clientChanges/AddVisitSheet";
import useClientChangeRules from "@/components/clientChanges/useClientChangeRules";
import { useCan } from "@/hooks/useCan";
import { approverWord } from "@/lib/clientChanges";

// Where a visit opens: the visits page with that visit's report form.
export const visitHref = (activityId) => `/dashboard/activities?open=${activityId}`;

// "Add a visit" on a running field day: search one's own clients and start a visit, or add
// someone new (sent for approval) and start the visit at once.
export default function AddVisit() {
  const can = useCan();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const allowed = can("DAILY_REPORTS", "ADD");
  const { rules } = useClientChangeRules(allowed && open && can("CLIENT_CHANGES", "VIEW"));
  if (!allowed) return null;
  const ask = {
    rules,
    approver: approverWord(rules),
    add: Boolean(rules.enabled && rules.allowAdd) && can("CLIENT_CHANGES", "ADD"),
  };
  return (
    <>
      <button type="button" className="wk-btn wk-btn--primary" onClick={() => setOpen(true)}>
        <Icon name="add" />
        Add a visit
      </button>
      {open && (
        <AddVisitSheet
          ask={ask}
          onClose={() => setOpen(false)}
          onStarted={(activityId) => {
            setOpen(false);
            router.push(visitHref(activityId));
          }}
        />
      )}
    </>
  );
}
