"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useStableNotify from "@/hooks/useStableNotify";
import { api, getErrorMessage } from "@/lib/apiClient";
import useCompanyModules from "@/app/dashboard/permissions/_components/useCompanyModules";
import CompanyFormModal from "../_components/CompanyFormModal";
import { statusBody } from "../_components/companyForm";
import AccessTab from "./_components/AccessTab";
import ActivityTab from "./_components/ActivityTab";
import CompanyHero from "./_components/CompanyHero";
import OverviewTab from "./_components/OverviewTab";
import PeopleTab from "./_components/PeopleTab";
import PlanTab from "./_components/PlanTab";
import useCompanyPage from "./_components/useCompanyPage";
import ViewAsModal from "./_components/ViewAsModal";

const TABS = Object.freeze([
  { key: "overview", label: "Overview" },
  { key: "people", label: "People" },
  { key: "access", label: "Modules & access" },
  { key: "plan", label: "Plan & limits" },
  { key: "activity", label: "Activity" },
]);

// The tab a link asked for (/dashboard/companies/7?tab=plan). Only used once the company has
// loaded in the browser, so reading the address here is safe.
function tabFromLink() {
  const wanted = new URLSearchParams(window.location.search).get("tab");
  return TABS.some((t) => t.key === wanted) ? wanted : "overview";
}

function Tabs({ value, onChange }) {
  return (
    <div className="wk-tabs" role="tablist" aria-label="Company">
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
  tab, id, page, modules, notify, reload,
}) {
  if (tab === "people") return <PeopleTab companyId={id} />;
  if (tab === "access") return <AccessTab companyId={id} modules={modules} notify={notify} />;
  if (tab === "plan") return <PlanTab page={page.data} modules={modules} onChanged={reload} />;
  if (tab === "activity") return <ActivityTab companyId={id} />;
  return <OverviewTab page={page.data} />;
}

// Activate / deactivate from the header.
function useStatusToggle(company, notify, reload) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      await api.patch(`/companies/${company.Id}/status`, statusBody(company));
      notify(company.IsActive ? "Company deactivated." : "Company activated.", "success");
      reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not change the status."), "error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, toggle };
}

function CompanyBody({ id, page, notify }) {
  const [tab, setTab] = useState(tabFromLink);
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState(false);
  const modules = useCompanyModules(id, notify);
  const { company } = page.data;
  const status = useStatusToggle(company, notify, page.reload);
  return (
    <>
      <CompanyHero
        company={company}
        busy={status.busy}
        onEdit={() => setEditing(true)}
        onViewAs={() => setViewing(true)}
        onToggle={status.toggle}
      />
      <Tabs value={tab} onChange={setTab} />
      <TabBody
        tab={tab}
        id={id}
        page={page}
        modules={modules}
        notify={notify}
        reload={page.reload}
      />
      {viewing && <ViewAsModal company={company} onClose={() => setViewing(false)} />}
      {editing && (
        <CompanyFormModal
          company={company}
          onClose={() => setEditing(false)}
          showToast={notify}
          onSaved={(message) => {
            setEditing(false);
            notify(message);
            page.reload();
            modules.reload();
          }}
        />
      )}
    </>
  );
}

// One company, for WorKiya: overview, people, modules and access, plan and activity.
export default function CompanyPage() {
  const id = Number(useParams().id);
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  const page = useCompanyPage(user?.roleCode === "SUPER_ADMIN" ? id : null);
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can open a company's page" />;
  }
  let body = <SkeletonRows rows={6} tiles />;
  if (page.error) {
    body = <LoadError what="the company" detail={` ${page.error}`} onRetry={page.reload} />;
  } else if (page.data) {
    body = <CompanyBody id={id} page={page} notify={notify} />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        {body}
      </div>
    </div>
  );
}
