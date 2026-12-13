"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useStableNotify from "@/hooks/useStableNotify";
import { api } from "@/lib/apiClient";
import { ModuleGroups, PlanStrip } from "./_components/ModuleCards";
import { ChangePlanModal, ResetModal } from "./_components/PlanModals";
import useCompanyModules from "./_components/useCompanyModules";

// The company picker in the page header. Picks the first company once the list arrives.
function CompanySelect({ value, onChange }) {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    let active = true;
    api.get("/companies")
      .then((res) => {
        if (!active) return;
        const list = res.data?.data || [];
        setCompanies(list);
        if (!value && list[0]) onChange(list[0].Id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- load the list once
  return (
    <div className="wk-inline-field">
      <label className="wk-label" htmlFor="permissions-company">Company</label>
      <select
        id="permissions-company"
        className="wk-select"
        value={value || ""}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {companies.map((c) => (
          <option key={c.Id} value={c.Id}>{c.City ? `${c.Name} — ${c.City}` : c.Name}</option>
        ))}
      </select>
    </div>
  );
}

function ModulesTab({ data }) {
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

// Permissions (WorKiya only): what each company can use. Role access comes in a later step.
export default function PermissionsPage() {
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  const [companyId, setCompanyId] = useState(null);
  const data = useCompanyModules(companyId, notify);
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can change permissions" />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader title="Permissions" sub="What each company can use">
          <CompanySelect value={companyId} onChange={setCompanyId} />
        </PageHeader>
        {companyId ? <ModulesTab data={data} /> : <SkeletonRows rows={4} tiles />}
      </div>
    </div>
  );
}
