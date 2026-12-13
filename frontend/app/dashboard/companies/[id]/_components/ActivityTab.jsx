"use client";

import { useEffect, useState } from "react";
import Pagination from "@/components/Pagination";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { getErrorMessage } from "@/lib/apiClient";
import { listAuditLog } from "@/lib/auditLog";
import AuditTable from "@/app/dashboard/audit-log/_components/AuditTable";
import AuditEntryModal from "@/app/dashboard/audit-log/_components/AuditEntryModal";

// The company's audit log, newest first.
export default function ActivityTab({ companyId }) {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [result, setResult] = useState({ key: null, data: null, error: "" });
  const key = `${companyId}:${page}`;
  useEffect(() => {
    let active = true;
    listAuditLog({ companyId, page })
      .then((data) => active && setResult({ key, data, error: "" }))
      .catch((err) => active && setResult({
        key, data: null, error: getErrorMessage(err, "Could not load the activity."),
      }));
    return () => {
      active = false;
    };
  }, [companyId, page, key]);
  const mine = result.key === key ? result : { data: null, error: "" };
  if (mine.error) return <LoadError what="the activity" detail={` ${mine.error}`} />;
  if (!mine.data) return <SkeletonRows rows={6} />;
  if (mine.data.items.length === 0) return <EmptyState icon="history" title="No activity yet" />;
  return (
    <section className="wk-card" aria-label="Activity">
      <AuditTable items={mine.data.items} onOpen={setOpen} />
      <Pagination
        page={page}
        pageSize={mine.data.pageSize}
        total={mine.data.total}
        onPage={setPage}
      />
      {open && <AuditEntryModal item={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
