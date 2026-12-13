"use client";

import RowButton from "@/components/RowButton";
import PersonCell from "@/components/PersonCell";
import InviteStatusPill from "@/components/invites/InviteStatusPill";
import InviteRowActions from "@/components/invites/InviteRowActions";
import { isPendingInvite } from "@/components/invites/inviteStatus";
import { personName } from "@/lib/format";
import { lastSeenLabel } from "@/lib/platform";

const muted = (value) => value || <span className="wk-muted">—</span>;

// A pending invite: Resend, Edit, Cancel invite. Otherwise Edit and Delete.
function RowActions({ user, actions }) {
  if (isPendingInvite(user)) {
    return (
      <InviteRowActions
        row={user}
        onResend={actions.onResend}
        onEdit={actions.onEdit}
        onCancel={actions.onCancelInvite}
      />
    );
  }
  return (
    <div className="wk-row-actions">
      <RowButton icon="edit" label="Edit" onClick={() => actions.onEdit(user)} />
      <RowButton icon="delete" label="Delete" danger onClick={() => actions.onDelete(user.Id)} />
    </div>
  );
}

// actions: { onEdit, onDelete, onResend, onCancelInvite }.
export default function UsersTable({ users, actions }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Company</th>
            <th scope="col">Role</th>
            <th scope="col">Reports to</th>
            <th scope="col">Status</th>
            <th scope="col">Last sign-in</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.Id}>
              <td><PersonCell name={personName(u)} sub={u.Email} /></td>
              <td>{muted(u.CompanyName)}</td>
              <td>{u.RoleName ? <span className="wk-tag">{u.RoleName}</span> : muted()}</td>
              <td>{muted(u.ManagerName?.trim())}</td>
              <td><InviteStatusPill row={u} /></td>
              <td className="wk-nowrap">{lastSeenLabel(u.LastLoginAt)}</td>
              <td className="col-actions"><RowActions user={u} actions={actions} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
