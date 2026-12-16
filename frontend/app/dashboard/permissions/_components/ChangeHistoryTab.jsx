"use client";

import { useEffect, useState } from "react";
import Pagination from "@/components/Pagination";
import PersonCell from "@/components/PersonCell";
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

function HistoryTable({ items, companyName }) {
  return (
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
          {items.map((item) => (
            <tr key={item.id}>
              <td className="wk-nowrap">{whenLabel(item.performedAt)}</td>
              <td>
                <PersonCell
                  name={item.actor.name}
                  sub={item.actor.role && (ROLE_LABELS[item.actor.role] || item.actor.role)}
                />
              </td>
              <td className="wk-ctl-wrap">{describeChange(item, companyName)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Permissions → Change history: who changed this company's Role access, newest first.
// onTotal(total): tells the page how many changes there are, for the tab's count.
export default function ChangeHistoryTab({ companyId, companies, onTotal }) {
  const [page, setPage] = useState(1);
  const { data, error } = useHistory(companyId, page);
  const total = data?.total;
  useEffect(() => {
    if (total !== undefined && onTotal) onTotal(total);
  }, [total, companyId]); // eslint-disable-line react-hooks/exhaustive-deps -- once per total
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
    <section className="wk-card wk-ctl-card" aria-labelledby="perm-history-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="perm-history-title">Change history</h2>
          <p className="wk-card-sub">Who changed this company&apos;s role access, newest first</p>
        </div>
      </div>
      <HistoryTable items={data.items} companyName={companyName} />
      <Pagination page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
    </section>
  );
}
