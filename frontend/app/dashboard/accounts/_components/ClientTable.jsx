"use client";

import Icon from "@/components/Icon";
import { useTerminology } from "@/hooks/useTerminology";
import { ListStatusPill } from "@/components/clientChanges/RequestBits";
import { listStatusPill } from "@/lib/clientChanges";
import AccountActions from "./AccountActions";
import { NameCell, RepChips } from "./AccountBits";
import { typeLook } from "./clientTypeLook";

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
      <Icon name={tagged ? "verified" : "location_off"} size={16} />
      {tagged ? "Tagged" : "Not tagged"}
    </span>
  );
}

// The client's category as a pill in the colour the company picked (Settings).
function CategoryPill({ account }) {
  if (!account.categoryName) return <span className="wk-muted">—</span>;
  return (
    <span className={`wk-cat wk-cat--${account.categoryColor || "slate"} wk-class-pill`}>
      {account.categoryName}
    </span>
  );
}

function Row({
  account, singular, fields, look, canManage, handlers,
}) {
  const place = [account.areaName, account.branchName].filter(Boolean).join(" · ");
  const showStatus = Boolean(handlers.ask?.showStatus);
  const waiting = showStatus && listStatusPill(account);
  return (
    <tr className={waiting ? "wk-cc-pending" : undefined}>
      <td>
        <NameCell name={account.name} meta={metaLine(account, fields) || singular} look={look} />
      </td>
      <td><CategoryPill account={account} /></td>
      <td>{place || <span className="wk-muted">—</span>}</td>
      <td><RepChips account={account} /></td>
      <td>{account.phoneNumber || "—"}</td>
      <td><Location account={account} /></td>
      {showStatus && <td><ListStatusPill account={account} /></td>}
      <td className="col-actions">
        <AccountActions account={account} canManage={canManage} handlers={handlers} />
      </td>
    </tr>
  );
}

// Clients of one type: category, area and HQ, who covers them and whether they are geo-tagged.
// fields: the type's custom fields (the first two filled ones show under the name, else the
// type's name); look: { icon, tone } of the type for the name tiles.
export default function ClientTable({
  items, singular, fields, look = typeLook([], null), canManage, handlers,
}) {
  const { t } = useTerminology();
  const asks = Boolean(handlers.ask?.edit || handlers.ask?.remove) && !canManage;
  return (
    <div className={`wk-table-wrap${asks ? " wk-cc-menu-wrap" : ""}`}>
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">{singular}</th>
            <th scope="col">Category</th>
            <th scope="col">{`${t("area.singular")} · ${t("branch.singular")}`}</th>
            <th scope="col">Covered by</th>
            <th scope="col">Phone</th>
            <th scope="col">Location</th>
            {handlers.ask?.showStatus && <th scope="col">Status</th>}
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((account) => (
            <Row
              key={account.id}
              account={account}
              singular={singular}
              fields={fields}
              look={look}
              canManage={canManage}
              handlers={handlers}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
