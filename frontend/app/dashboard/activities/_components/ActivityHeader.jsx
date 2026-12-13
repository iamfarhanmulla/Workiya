"use client";

import { useState } from "react";
import StatTile from "@/components/StatTile";
import { useHasModule } from "@/hooks/useHasModule";
import { useCan } from "@/hooks/useCan";
import GeneratePlanModal from "./GeneratePlanModal";

// Generate plan (only with the Visit plans module) and New activity.
function StaffActions({
  canPlan, canAdd, onPlan, onAdd, activityLabel,
}) {
  return (
    <div className="wk-actions">
      {canPlan && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onPlan}>
          <span className="material-symbols-outlined" aria-hidden="true">event_upcoming</span>
          Generate plan
        </button>
      )}
      {canAdd && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
          <span className="material-symbols-outlined" aria-hidden="true">add</span>
          {`New ${activityLabel}`}
        </button>
      )}
    </div>
  );
}

export default function ActivityHeader({
  labels, activities, total, isStaff, onAdd, plan,
}) {
  const [planOpen, setPlanOpen] = useState(false);
  const can = useCan();
  const canPlan = useHasModule()("VISIT_PLANS") && can("VISIT_PLANS", "ADD");
  const canAdd = can("VISITS", "ADD");
  const count = (status) => activities.filter((a) => a.status === status).length;
  const subtitle = `Create, assign and track ${labels.account.toLowerCase()} `
    + `${labels.activities.toLowerCase()}`;
  return (
    <>
      <div className="wk-page-hd">
        <div>
          <h1 className="wk-page-title">{labels.activities}</h1>
          <p className="wk-page-sub">{subtitle}</p>
        </div>
        {isStaff && (
          <StaffActions
            canPlan={canPlan}
            canAdd={canAdd}
            onPlan={() => setPlanOpen(true)}
            onAdd={onAdd}
            activityLabel={labels.activity}
          />
        )}
      </div>
      {planOpen && (
        <GeneratePlanModal
          user={plan.user}
          labels={labels}
          notify={plan.notify}
          reload={plan.reload}
          onClose={() => setPlanOpen(false)}
        />
      )}
      <div className="wk-kpis">
        <StatTile icon="event_note" label={`Total ${labels.activities}`} value={total} />
        <StatTile icon="pending_actions" label="Pending" value={count("Pending")} />
        <StatTile icon="sync" label="In progress" value={count("InProgress")} />
        <StatTile icon="task_alt" label="Completed" value={count("Completed")} />
      </div>
    </>
  );
}
