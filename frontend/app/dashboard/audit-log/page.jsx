"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import StatStrip from "@/components/StatStrip";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useStableNotify from "@/hooks/useStableNotify";
import { RANGES } from "@/lib/auditLog";
import AuditEntryModal from "./_components/AuditEntryModal";
import AuditFilters, { AreaChips } from "./_components/AuditFilters";
import AuditTable from "./_components/AuditTable";
import { auditStats } from "./_components/auditLook";
import useAuditLog from "./_components/useAuditLog";

const CRUMBS = Object.freeze([{ label: "Control" }, { label: "Audit log" }]);

function Entries({ log, onOpen }) {
  if (log.loading) return <div className="wk-card-bd"><SkeletonRows rows={8} /></div>;
  if (log.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what="the audit log" detail={` ${log.error}`} onRetry={log.reload} />
      </div>
    );
  }
  const { items, total, pageSize } = log.data;
  if (items.length === 0) {
    return (
      <EmptyState
        icon="history"
        title="No entries"
        text="Try a longer time range or fewer filters."
      />
    );
  }
  return (
    <>
      <AuditTable items={items} categories={log.choices.categories} onOpen={onOpen} />
      <Pagination page={log.page} pageSize={pageSize} total={total} onPage={log.setPage} />
    </>
  );
}

// Numbers for the strip above the list, from the loaded page and its time filter.
function Stats({ log }) {
  if (!log.data) return null;
  const range = RANGES.find((r) => r.value === log.filters.range)?.label || "";
  return <StatStrip label="Audit log summary" items={auditStats(log.data, range)} />;
}

function ExportButton({ log }) {
  return (
    <button
      type="button"
      className="wk-btn wk-btn--secondary"
      onClick={log.exportCsv}
      disabled={log.exporting || !log.data?.total}
    >
      <Icon name="download" />
      {log.exporting ? "Exporting…" : "Export CSV"}
    </button>
  );
}

// Audit log (WorKiya only): every important change in every company, newest first.
export default function AuditLogPage() {
  const user = useCurrentUser();
  const { toasts, notify } = useStableNotify(useToast());
  const log = useAuditLog(notify);
  const [open, setOpen] = useState(null);
  if (user && user.roleCode !== "SUPER_ADMIN") {
    return <EmptyState icon="lock" title="Only WorKiya can see the audit log" />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader crumbs={CRUMBS} title="Audit log">
          <ExportButton log={log} />
        </PageHeader>
        <Stats log={log} />
        <section className="wk-card wk-ctl-card" aria-labelledby="audit-activity-title">
          <div className="wk-card-hd">
            <div>
              <h2 className="wk-card-title" id="audit-activity-title">Activity</h2>
              <p className="wk-card-sub">
                Every important change in every company, newest first. Entries cannot be edited
                or deleted.
              </p>
            </div>
          </div>
          <AuditFilters log={log} />
          <AreaChips
            categories={log.choices.categories}
            value={log.filters.event}
            onChange={log.setFilter("event")}
          />
          <Entries log={log} onOpen={setOpen} />
        </section>
        {open && <AuditEntryModal item={open} onClose={() => setOpen(null)} />}
      </div>
    </div>
  );
}
