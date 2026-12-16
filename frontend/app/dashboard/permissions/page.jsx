"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import Tabs, { tabPanelProps } from "@/components/Tabs";
import { EmptyState, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useStableNotify from "@/hooks/useStableNotify";
import { api } from "@/lib/apiClient";
import ModulesTab from "./_components/ModulesTab";
import useCompanyModules from "./_components/useCompanyModules";
import RoleAccessTab from "./_components/RoleAccessTab";
import ChangeHistoryTab from "./_components/ChangeHistoryTab";
import permissionTabs from "./_components/permissionTabs";

const CRUMBS = Object.freeze([{ label: "Platform" }, { label: "Permissions" }]);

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

function TabBody({
  tab, companyId, companies, notify, modules, onHistoryTotal,
}) {
  if (!companyId) return <SkeletonRows rows={4} tiles />;
  if (tab === "roles") {
    return (
      <RoleAccessTab key={companyId} companyId={companyId} companies={companies} notify={notify} />
    );
  }
  if (tab === "history") {
    return (
      <ChangeHistoryTab companyId={companyId} companies={companies} onTotal={onHistoryTotal} />
    );
  }
  return <ModulesTab data={modules} />;
}

// Permissions (WorKiya only): what each company can use and what each role may do in it.
export default function PermissionsPage() {
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  const [companyId, setCompanyId] = useState(null);
  const [tab, setTab] = useState("modules");
  const [history, setHistory] = useState({ companyId: null, total: undefined });
  const allowed = user?.roleCode === "SUPER_ADMIN";
  const companies = useCompanies(allowed, (first) => setCompanyId((id) => id ?? first));
  const data = useCompanyModules(companyId, notify);
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can change permissions" />;
  }
  const historyTotal = history.companyId === companyId ? history.total : undefined;
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          crumbs={CRUMBS}
          title="Permissions"
          sub="What a company can use, and what each role can do in it"
        >
          <CompanySelect companies={companies} value={companyId} onChange={setCompanyId} />
        </PageHeader>
        <Tabs
          items={permissionTabs(data.view, historyTotal)}
          active={tab}
          onChange={setTab}
          label="Permissions"
          idPrefix="perm"
        />
        <div className="wk-ctl-panel" {...tabPanelProps("perm", tab)}>
          <TabBody
            tab={tab}
            companyId={companyId}
            companies={companies}
            notify={notify}
            modules={data}
            onHistoryTotal={(total) => setHistory({ companyId, total })}
          />
        </div>
      </div>
    </div>
  );
}
