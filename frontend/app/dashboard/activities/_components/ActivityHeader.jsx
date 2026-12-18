"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import StatStrip from "@/components/StatStrip";
import { useHasModule } from "@/hooks/useHasModule";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCan } from "@/hooks/useCan";
import GeneratePlanModal from "./GeneratePlanModal";

// Generate plan (only with the Visit plans module, and not in a company that plans visits
// through monthly plans) and New activity.
function StaffActions({
  canPlan, canAdd, onPlan, onAdd, activityLabel,
}) {
  return (
    <>
      {canPlan && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onPlan}>
          <Icon name="event_upcoming" />
          Generate plan
        </button>
      )}
      {canAdd && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
          <Icon name="add" />
          {`New ${activityLabel}`}
        </button>
      )}
    </>
  );
}

// The total comes from the server; the status counts are of the loaded list.
function statusCells(labels, activities, total) {
  const count = (status) => activities.filter((a) => a.status === status).length;
  return [
    {
      label: `Total ${labels.activities}`, value: total, icon: "event_note", tone: "acc",
    },
    {
      label: "Pending", value: count("Pending"), icon: "pending_actions", tone: "gr",
    },
    {
      label: "In progress", value: count("InProgress"), icon: "sync", tone: "gr",
    },
    {
      label: "Completed", value: count("Completed"), icon: "task_alt", tone: "gr",
    },
  ];
}

export default function ActivityHeader({
  labels, activities, total, isStaff, onAdd, plan,
}) {
  const [planOpen, setPlanOpen] = useState(false);
  const can = useCan();
  // The company's own modules: a Super Admin (who may use every module) still sees the button.
  const { modules = [] } = useCompanySetup();
  const canPlan = useHasModule()("VISIT_PLANS") && can("VISIT_PLANS", "ADD")
    && !modules.includes("TOUR_PROGRAMS");
  const canAdd = can("VISITS", "ADD");
  const subtitle = `Create, assign and track ${labels.account.toLowerCase()} `
    + `${labels.activities.toLowerCase()}`;
  return (
    <>
      <PageHeader
        title={labels.activities}
        sub={subtitle}
        crumbs={[{ label: "Field work" }, { label: labels.activities }]}
      >
        {isStaff && (canPlan || canAdd) ? (
          <StaffActions
            canPlan={canPlan}
            canAdd={canAdd}
            onPlan={() => setPlanOpen(true)}
            onAdd={onAdd}
            activityLabel={labels.activity}
          />
        ) : null}
      </PageHeader>
      {planOpen && (
        <GeneratePlanModal
          user={plan.user}
          labels={labels}
          notify={plan.notify}
          reload={plan.reload}
          onClose={() => setPlanOpen(false)}
        />
      )}
      <StatStrip
        items={statusCells(labels, activities, total)}
        label={`${labels.activities} summary`}
      />
    </>
  );
}
