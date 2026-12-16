"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import Tabs, { tabPanelProps } from "@/components/Tabs";
import { EmptyState } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useRecordList from "@/hooks/useRecordList";
import useStableNotify from "@/hooks/useStableNotify";
import AnnouncementsTab from "./_components/AnnouncementsTab";
import HealthTab from "./_components/HealthTab";
import SecurityTab from "./_components/SecurityTab";
import useSystemData, { systemTabs } from "./_components/useSystemData";

const CRUMBS = Object.freeze([{ label: "Control" }, { label: "System" }]);

function Body({ tab, data, notify }) {
  const companies = useRecordList("/companies", { optional: true });
  if (tab === "announcements") {
    return (
      <AnnouncementsTab list={data.announcements} companies={companies.items} notify={notify} />
    );
  }
  if (tab === "security") return <SecurityTab security={data.security} notify={notify} />;
  return <HealthTab health={data.health} emails={data.emails} notify={notify} />;
}

// The page once we know the user may see it: the data loads only then.
function SystemView({ notify }) {
  const [tab, setTab] = useState("health");
  const data = useSystemData();
  const checkNow = () => {
    data.health.reload();
    data.emails.reload();
  };
  return (
    <>
      <PageHeader
        crumbs={CRUMBS}
        title="System"
        sub="Health of the app, the database, emails and the nightly job"
      >
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          disabled={data.health.loading}
          onClick={checkNow}
        >
          <Icon name="refresh" />
          Check now
        </button>
      </PageHeader>
      <Tabs items={systemTabs(data)} active={tab} onChange={setTab} label="System" idPrefix="sys" />
      <div className="wk-ctl-panel" {...tabPanelProps("sys", tab)}>
        <Body tab={tab} data={data} notify={notify} />
      </div>
    </>
  );
}

// System (WorKiya only): health, announcements and sign-in security.
export default function SystemPage() {
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can open System" />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        {user && <SystemView notify={notify} />}
      </div>
    </div>
  );
}
