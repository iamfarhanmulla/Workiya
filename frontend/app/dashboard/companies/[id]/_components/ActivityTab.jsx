"use client";

import { useState } from "react";
import Pagination from "@/components/Pagination";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import AuditEntryModal from "@/app/dashboard/audit-log/_components/AuditEntryModal";
import ActivityTimeline from "./ActivityTimeline";

// The company's audit log as a timeline, newest first. activity: useCompanyActivity(id).
export default function ActivityTab({ activity }) {
  const [open, setOpen] = useState(null);
  if (activity.error) return <LoadError what="the activity" detail={` ${activity.error}`} />;
  if (!activity.data) return <SkeletonRows rows={6} />;
  if (activity.data.items.length === 0) {
    return <EmptyState icon="history" title="No activity yet" />;
  }
  return (
    <section className="wk-card" aria-labelledby="company-activity-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="company-activity-title">Activity</h2>
          <p className="wk-card-sub">Everything recorded for this company, newest first</p>
        </div>
      </div>
      <div className="wk-card-bd">
        <ActivityTimeline items={activity.data.items} onOpen={setOpen} />
      </div>
      <Pagination
        page={activity.page}
        pageSize={activity.data.pageSize}
        total={activity.data.total}
        onPage={activity.setPage}
      />
      {open && <AuditEntryModal item={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
