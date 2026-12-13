"use client";

import { useEffect, useState } from "react";
import Pagination from "@/components/Pagination";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { getErrorMessage } from "@/lib/apiClient";
import { ROLE_LABELS, whenLabel } from "@/lib/auditLog";
import { describeChange, getPermissionHistory } from "@/lib/permissions";

function useHistory(companyId, page) {
  const [result, setResult] = useState({ key: null, data: null, error: "" });
  const key = `${companyId}:${page}`;
  useEffect(() => {
    let active = true;
    getPermissionHistory(companyId, page)
      .then((data) => active && setResult({ key, data, error: "" }))
      .catch((err) => active && setResult({
        key, data: null, error: getErrorMessage(err, "Could not load the history."),
      }));
    return () => {
      active = false;
    };
  }, [companyId, page, key]);
  return result.key === key ? result : { data: null, error: "" };
}

// Permissions → Change history: who changed this company's Role access, newest first.
export default function ChangeHistoryTab({ companyId, companies }) {
  const [page, setPage] = useState(1);
  const { data, error } = useHistory(companyId, page);
  const companyName = (id) => companies.find((c) => c.Id === id)?.Name || `company ${id}`;
  if (error) return <LoadError what="the history" detail={` ${error}`} />;
  if (!data) return <SkeletonRows rows={5} />;
  if (data.items.length === 0) {
    return (
      <EmptyState
        icon="history"
        title="No changes yet"
        text="This company uses the default access."
      />
    );
  }
  return (
    <section className="wk-card">
      <div className="wk-table-wrap">
        <table className="wk-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Who</th>
              <th scope="col">What changed</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.id}>
                <td className="wk-nowrap">{whenLabel(item.performedAt)}</td>
                <td>
                  <div className="wk-audit-who">
                    <b>{item.actor.name}</b>
                    {item.actor.role && (
                      <span>{ROLE_LABELS[item.actor.role] || item.actor.role}</span>
                    )}
                  </div>
                </td>
                <td>{describeChange(item, companyName)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
    </section>
  );
}
