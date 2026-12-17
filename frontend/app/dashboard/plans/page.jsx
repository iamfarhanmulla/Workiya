"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import PlanCard from "./_components/PlanCard";
import PlanFormModal from "./_components/PlanFormModal";
import PlanMatrix from "./_components/PlanMatrix";
import usePlans, { mostUsedPlan } from "./_components/usePlans";

const CRUMBS = Object.freeze([{ label: "Platform" }, { label: "Plans" }]);

function PlanCards({ data, onEdit }) {
  if (data.loading) return <SkeletonRows rows={3} tiles />;
  if (data.error) {
    return <LoadError what="the plans" detail={` ${data.error}`} onRetry={data.reload} />;
  }
  const featured = mostUsedPlan(data.plans);
  return (
    <>
      <div className="wk-ctl-plans">
        {data.plans.map((plan, i) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            index={i}
            modules={data.modules}
            featured={plan.code === featured}
            onEdit={() => onEdit(plan)}
          />
        ))}
      </div>
      <PlanMatrix plans={data.plans} modules={data.modules} groups={data.groups} />
    </>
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
          crumbs={CRUMBS}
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
            <Icon name="add" />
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
