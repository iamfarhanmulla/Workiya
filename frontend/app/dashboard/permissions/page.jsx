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
import RoleAccessTab from "./_components/RoleAccessTab";
import ChangeHistoryTab from "./_components/ChangeHistoryTab";

const TABS = Object.freeze([
  { key: "modules", label: "Modules" },
  { key: "roles", label: "Role access" },
  { key: "history", label: "Change history" },
]);

// The company a link asked for (/dashboard/permissions?company=7), if it is in the list.
function companyFromLink(list) {
  const wanted = Number(new URLSearchParams(window.location.search).get("company"));
  return list.some((c) => c.Id === wanted) ? wanted : null;
}

// Every company, loaded once (only for WorKiya). onFirst(id): the company to open: the one in
// the link, else the first.
function useCompanies(enabled, onFirst) {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    api.get("/companies")
      .then((res) => {
        if (!active) return;
        const list = res.data?.data || [];
        setCompanies(list);
        const first = companyFromLink(list) ?? list[0]?.Id;
        if (first) onFirst(first);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps -- load the list once
  return companies;
}

// The company picker in the page header.
function CompanySelect({ companies, value, onChange }) {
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

function Tabs({ value, onChange }) {
  return (
    <div className="wk-tabs" role="tablist" aria-label="Permissions">
      {TABS.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          className="wk-tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function TabBody({
  tab, companyId, companies, notify, modules,
}) {
  if (!companyId) return <SkeletonRows rows={4} tiles />;
  if (tab === "roles") {
    return (
      <RoleAccessTab key={companyId} companyId={companyId} companies={companies} notify={notify} />
    );
  }
  if (tab === "history") return <ChangeHistoryTab companyId={companyId} companies={companies} />;
  return <ModulesTab data={modules} />;
}

// Permissions (WorKiya only): what each company can use and what each role may do in it.
export default function PermissionsPage() {
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  const [companyId, setCompanyId] = useState(null);
  const [tab, setTab] = useState("modules");
  const allowed = user?.roleCode === "SUPER_ADMIN";
  const companies = useCompanies(allowed, (first) => setCompanyId((id) => id ?? first));
  const data = useCompanyModules(companyId, notify);
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can change permissions" />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title="Permissions"
          sub="What a company can use, and what each role can do in it"
        >
          <CompanySelect companies={companies} value={companyId} onChange={setCompanyId} />
        </PageHeader>
        <Tabs value={tab} onChange={setTab} />
        <TabBody
          tab={tab}
          companyId={companyId}
          companies={companies}
          notify={notify}
          modules={data}
        />
      </div>
    </div>
  );
}
