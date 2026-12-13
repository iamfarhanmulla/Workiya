"use client";

import { useState } from "react";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { ModuleGroups, PlanStrip } from "./ModuleCards";
import { ChangePlanModal, ResetModal } from "./PlanModals";

// One company's plan and module switches. data: useCompanyModules(companyId, notify).
export default function ModulesTab({ data }) {
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  if (data.error) {
    return <LoadError what="the modules" detail={` ${data.error}`} onRetry={data.reload} />;
  }
  if (!data.view) return <SkeletonRows rows={4} tiles />;
  const { plan, modules } = data.view;
  const finish = async (work) => {
    if (await work()) close();
  };
  return (
    <>
      <PlanStrip
        plan={plan}
        modules={modules}
        busy={data.busy}
        onChangePlan={() => setDialog("plan")}
        onReset={() => setDialog("reset")}
      />
      <ModuleGroups modules={modules} onToggle={data.toggle} busy={data.busy} />
      <div className="wk-banner wk-banner--warning" role="note">
        <span className="material-symbols-outlined" aria-hidden="true">info</span>
        <span>
          Switching a module off hides it from this company&apos;s menu and the server refuses
          its pages. Its data is kept and comes back when you switch it on again.
        </span>
      </div>
      {dialog === "plan" && (
        <ChangePlanModal
          current={plan.code}
          busy={data.busy}
          onClose={close}
          onSave={(code) => finish(() => data.changePlan(code))}
        />
      )}
      {dialog === "reset" && (
        <ResetModal
          planName={plan.name}
          busy={data.busy}
          onClose={close}
          onConfirm={() => finish(data.reset)}
        />
      )}
    </>
  );
}
