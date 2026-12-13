"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import ListToolbar from "@/components/ListToolbar";
import Pagination from "@/components/Pagination";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import useStableNotify from "@/hooks/useStableNotify";
import { RANGES } from "@/lib/auditLog";
import AuditEntryModal from "./_components/AuditEntryModal";
import AuditTable from "./_components/AuditTable";
import useAuditLog from "./_components/useAuditLog";

// Events grouped by category; a category's first choice picks the whole group.
function EventSelect({ categories, value, onChange }) {
  return (
    <select
      className="wk-select wk-toolbar-select"
      aria-label="Event filter"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All events</option>
      {categories.map((c) => (
        <optgroup key={c.key} label={c.label}>
          <option value={`CATEGORY:${c.key}`}>{`All ${c.label.toLowerCase()}`}</option>
          {c.events.map((e) => <option key={e} value={`EVENT:${e}`}>{e}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function Filters({ log }) {
  const { filters, setFilter, choices } = log;
  const ranges = RANGES.filter((r) => r.value !== "all");
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search the audit log"
      placeholder="Person, record id, IP or event…"
      filters={[
        {
          key: "company",
          label: "Company filter",
          allLabel: "All companies",
          value: filters.companyId || "All",
          onChange: (v) => setFilter("companyId")(v === "All" ? "" : v),
          options: choices.companies.map((c) => ({ value: String(c.Id), label: c.Name })),
        },
        {
          key: "range",
          label: "Time filter",
          allLabel: "All time",
          value: filters.range === "all" ? "All" : filters.range,
          onChange: (v) => setFilter("range")(v === "All" ? "all" : v),
          options: ranges,
        },
      ]}
    >
      <EventSelect
        categories={choices.categories}
        value={filters.event}
        onChange={setFilter("event")}
      />
    </ListToolbar>
  );
}

function Entries({ log, onOpen }) {
  if (log.loading) return <SkeletonRows rows={8} />;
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
      <AuditTable items={items} onOpen={onOpen} />
      <Pagination page={log.page} pageSize={pageSize} total={total} onPage={log.setPage} />
    </>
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
        <PageHeader
          title="Audit log"
          sub="Every important change in every company. Entries cannot be edited or deleted."
        >
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            onClick={log.exportCsv}
            disabled={log.exporting || !log.data?.total}
          >
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
            {log.exporting ? "Exporting…" : "Export CSV"}
          </button>
        </PageHeader>
        <section className="wk-card">
          <div className="wk-card-bd"><Filters log={log} /></div>
          <Entries log={log} onOpen={setOpen} />
        </section>
        {open && <AuditEntryModal item={open} onClose={() => setOpen(null)} />}
      </div>
    </div>
  );
}
