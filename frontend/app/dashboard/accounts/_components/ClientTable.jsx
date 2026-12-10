"use client";

import { useTerminology } from "@/hooks/useTerminology";
import AccountActions from "./AccountActions";
import { RepChips } from "./AccountBits";

// The first two filled custom field values, e.g. "General Physician · Shinde Clinic".
function metaLine(account, fields) {
  return fields
    .map((f) => account.extraFields?.[f.fieldKey])
    .filter((v) => typeof v === "string" && v.trim())
    .slice(0, 2)
    .join(" · ");
}

function Location({ account }) {
  const tagged = account.latitude !== null && account.longitude !== null;
  return (
    <span className={`wk-geo wk-geo--${tagged ? "tagged" : "untagged"}`}>
      <span className="material-symbols-outlined" aria-hidden="true">
        {tagged ? "verified" : "location_off"}
      </span>
      {tagged ? "Tagged" : "Not tagged"}
    </span>
  );
}

function Row({
  account, fields, canManage, handlers,
}) {
  const meta = metaLine(account, fields);
  const place = [account.areaName, account.branchName].filter(Boolean).join(" · ");
  return (
    <tr>
      <td>
        <div className="wk-person-name">{account.name}</div>
        {meta && <div className="wk-person-meta">{meta}</div>}
      </td>
      <td>
        {account.categoryName ? (
          <span className={`wk-cat wk-cat--${account.categoryColor || "slate"}`}>
            {account.categoryName}
          </span>
        ) : <span className="wk-muted">—</span>}
      </td>
      <td>{place || <span className="wk-muted">—</span>}</td>
      <td><RepChips account={account} /></td>
      <td>{account.phoneNumber || "—"}</td>
      <td><Location account={account} /></td>
      <td className="col-actions">
        <AccountActions account={account} canManage={canManage} handlers={handlers} />
      </td>
    </tr>
  );
}

// Clients of one type: category, area and HQ, who covers them and whether they are geo-tagged.
// fields: the type's custom fields (the first two filled ones show under the name).
export default function ClientTable({
  items, singular, fields, canManage, handlers,
}) {
  const { t } = useTerminology();
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">{singular}</th>
            <th scope="col">Category</th>
            <th scope="col">{`${t("area.singular")} · ${t("branch.singular")}`}</th>
            <th scope="col">Covered by</th>
            <th scope="col">Phone</th>
            <th scope="col">Location</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((account) => (
            <Row
              key={account.id}
              account={account}
              fields={fields}
              canManage={canManage}
              handlers={handlers}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
