"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useRecordList from "@/hooks/useRecordList";
import useStableNotify from "@/hooks/useStableNotify";
import AnnouncementsTab from "./_components/AnnouncementsTab";
import HealthTab from "./_components/HealthTab";
import SecurityTab from "./_components/SecurityTab";

const TABS = Object.freeze([
  { key: "health", label: "Health" },
  { key: "announcements", label: "Announcements" },
  { key: "security", label: "Security" },
]);

function Body({ tab, notify }) {
  const companies = useRecordList("/companies", { optional: true });
  if (tab === "announcements") {
    return <AnnouncementsTab companies={companies.items} notify={notify} />;
  }
  if (tab === "security") return <SecurityTab notify={notify} />;
  return <HealthTab notify={notify} />;
}

// System (WorKiya only): health, announcements and sign-in security.
export default function SystemPage() {
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  const [tab, setTab] = useState("health");
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can open System" />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader title="System" sub="Health, announcements and platform security" />
        <div className="wk-tabs" role="tablist" aria-label="System">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              className="wk-tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {user && <Body tab={tab} notify={notify} />}
      </div>
    </div>
  );
}
