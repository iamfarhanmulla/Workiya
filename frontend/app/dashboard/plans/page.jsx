"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import PlanCard from "./_components/PlanCard";
import PlanFormModal from "./_components/PlanFormModal";
import usePlans, { mostUsedPlan } from "./_components/usePlans";

function PlanCards({ data, onEdit }) {
  if (data.loading) return <SkeletonRows rows={3} tiles />;
  if (data.error) {
    return <LoadError what="the plans" detail={` ${data.error}`} onRetry={data.reload} />;
  }
  const featured = mostUsedPlan(data.plans);
  return (
    <div className="wk-plan-grid">
      {data.plans.map((plan) => (
        <PlanCard
          key={plan.id}
          plan={plan}
          modules={data.modules}
          featured={plan.code === featured}
          onEdit={() => onEdit(plan)}
        />
      ))}
    </div>
  );
}

// Plans (WorKiya only): what each plan includes and its price per user.
export default function PlansPage() {
  const user = useCurrentUser();
  const data = usePlans();
  const { toasts, showToast } = useToast();
  const [editing, setEditing] = useState(null);
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can change plans" />;
  }
  const saved = (message) => {
    setEditing(null);
    data.reload();
    showToast(message, "success");
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title="Plans"
          sub={"What each plan includes. A company starts with its plan's modules; you can "
            + "still add or remove single modules per company."}
        >
          <button
            type="button"
            className="wk-btn wk-btn--primary"
            disabled={data.loading}
            onClick={() => setEditing({ plan: null })}
          >
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            New plan
          </button>
        </PageHeader>
        <PlanCards data={data} onEdit={(plan) => setEditing({ plan })} />
        {editing && (
          <PlanFormModal
            plan={editing.plan}
            catalog={data}
            onClose={() => setEditing(null)}
            onSaved={saved}
          />
        )}
      </div>
    </div>
  );
}
