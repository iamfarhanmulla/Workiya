"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import Tabs, { tabPanelProps } from "@/components/Tabs";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useStableNotify from "@/hooks/useStableNotify";
import { useTerminology } from "@/hooks/useTerminology";
import { api, getErrorMessage } from "@/lib/apiClient";
import useCompanyModules from "@/app/dashboard/permissions/_components/useCompanyModules";
import CompanyFormModal from "../_components/CompanyFormModal";
import { statusBody } from "../_components/companyForm";
import AccessTab from "./_components/AccessTab";
import ActivityTab from "./_components/ActivityTab";
import CompanyProfile, { ViewAsButton } from "./_components/CompanyProfile";
import OverviewTab from "./_components/OverviewTab";
import PeopleTab from "./_components/PeopleTab";
import PlanTab from "./_components/PlanTab";
import useCompanyActivity from "./_components/useCompanyActivity";
import useCompanyPage from "./_components/useCompanyPage";
import ViewAsModal from "./_components/ViewAsModal";
import { TAB_KEYS, companyTabs } from "./_components/companyTabs";

const TABS_ID = "company";

// The tab a link asked for (/dashboard/companies/7?tab=plan). Only used once the company has
// loaded in the browser, so reading the address here is safe.
function tabFromLink() {
  const wanted = new URLSearchParams(window.location.search).get("tab");
  return TAB_KEYS.includes(wanted) ? wanted : "overview";
}

function TabBody({ tab, ctx }) {
  const {
    id, page, modules, activity, notify, setTab,
  } = ctx;
  if (tab === "people") return <PeopleTab companyId={id} />;
  if (tab === "access") return <AccessTab companyId={id} modules={modules} notify={notify} />;
  if (tab === "plan") {
    return <PlanTab page={page.data} modules={modules} onChanged={page.reload} />;
  }
  if (tab === "activity") return <ActivityTab activity={activity} />;
  return <OverviewTab page={page.data} modules={modules} activity={activity} onTab={setTab} />;
}

// Activate / deactivate from the profile card.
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

function CompanyDialogs({ ctx, dialog, close }) {
  const { company } = ctx.page.data;
  if (dialog === "view") return <ViewAsModal company={company} onClose={close} />;
  if (dialog !== "edit") return null;
  return (
    <CompanyFormModal
      company={company}
      onClose={close}
      showToast={ctx.notify}
      onSaved={(message) => {
        close();
        ctx.notify(message);
        ctx.page.reload();
        ctx.modules.reload();
      }}
    />
  );
}

function Header({ company, onViewAs }) {
  const crumbs = [
    { label: "Platform" },
    { label: "Companies", href: "/dashboard/companies" },
    { label: company.Name },
  ];
  return (
    <PageHeader title="Company details" crumbs={crumbs}>
      <Link href="/dashboard/companies" className="wk-btn wk-btn--secondary">
        <Icon name="arrow_back" />
        Companies
      </Link>
      <ViewAsButton company={company} onClick={onViewAs} />
    </PageHeader>
  );
}

function CompanyBody({ id, page, notify }) {
  const [tab, setTab] = useState(tabFromLink);
  const [dialog, setDialog] = useState(null);
  const modules = useCompanyModules(id, notify);
  const activity = useCompanyActivity(id);
  const { t } = useTerminology(id);
  const { company } = page.data;
  const status = useStatusToggle(company, notify, page.reload);
  const ctx = {
    id, page, modules, activity, notify, setTab,
  };
  return (
    <>
      <Header company={company} onViewAs={() => setDialog("view")} />
      <div className="wk-co-layout">
        <CompanyProfile
          data={page.data}
          t={t}
          busy={status.busy}
          onEdit={() => setDialog("edit")}
          onToggle={status.toggle}
        />
        <div className="wk-co-main">
          <Tabs
            label="Company"
            idPrefix={TABS_ID}
            active={tab}
            onChange={setTab}
            items={companyTabs(company, modules, activity)}
          />
          <div className="wk-co-panel" {...tabPanelProps(TABS_ID, tab)}>
            <TabBody tab={tab} ctx={ctx} />
          </div>
        </div>
      </div>
      <CompanyDialogs ctx={ctx} dialog={dialog} close={() => setDialog(null)} />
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
