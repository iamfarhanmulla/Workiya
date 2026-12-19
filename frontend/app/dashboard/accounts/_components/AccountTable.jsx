"use client";

import { useTerminology } from "@/hooks/useTerminology";
import { ListStatusPill } from "@/components/clientChanges/RequestBits";
import { listStatusPill } from "@/lib/clientChanges";
import AccountActions from "./AccountActions";
import { AccountState, NameCell, RepChips } from "./AccountBits";
import { formatLocation } from "./accountForm";

const rowClass = (account) => (listStatusPill(account) ? "wk-cc-pending" : undefined);

// The list view for companies without client types. look: { icon, tone } for the name tiles.
export default function AccountTable({
  items, singular, look, canManage, handlers,
}) {
  const { t } = useTerminology();
  return (
    <div className={`wk-table-wrap${handlers.ask?.asking ? " wk-cc-menu-wrap" : ""}`}>
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">{singular}</th>
            <th scope="col">Location</th>
            <th scope="col">Phone</th>
            <th scope="col">{`Assigned ${t("rep.plural")}`}</th>
            <th scope="col">Status</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((account) => (
            <tr key={account.id} className={rowClass(account)}>
              <td><NameCell name={account.name} meta={account.email} look={look} /></td>
              <td>{formatLocation(account, ["city", "country"]) || "—"}</td>
              <td>{account.phoneNumber || "—"}</td>
              <td><RepChips account={account} /></td>
              <td>
                {listStatusPill(account)
                  ? <ListStatusPill account={account} />
                  : <AccountState isActive={account.isActive} />}
              </td>
              <td className="col-actions">
                <AccountActions account={account} canManage={canManage} handlers={handlers} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
