"use client";

import RowButton from "@/components/RowButton";
import PersonCell from "@/components/PersonCell";
import InviteStatusPill from "@/components/invites/InviteStatusPill";
import InviteRowActions from "@/components/invites/InviteRowActions";
import { canManageInvite, isPendingInvite } from "@/components/invites/inviteStatus";
import { Meter } from "@/components/DataStates";
import { fmtDate } from "@/lib/format";
import { employeeName, taskProgress } from "./employeeForm";

const muted = (value) => value || <span className="wk-muted">—</span>;
const DIRECT = <span className="wk-muted">Directly under admin</span>;

export function TaskMeter({ employee }) {
  const { done, total, pct } = taskProgress(employee);
  return (
    <Meter
      pct={pct}
      tone={pct === 100 ? "success" : undefined}
      label={`${done}/${total}`}
      showLabel
    />
  );
}

function RowActions({ employee, actions }) {
  if (isPendingInvite(employee)) {
    if (!canManageInvite(actions.user, employee)) return null;
    return (
      <InviteRowActions
        row={employee}
        onResend={actions.onResend}
        onEdit={actions.onEdit}
        onCancel={actions.onCancelInvite}
      />
    );
  }
  const active = Boolean(employee.IsActive);
  return (
    <div className="wk-row-actions">
      <RowButton icon="visibility" label="View" onClick={() => actions.onView(employee)} />
      <RowButton icon="edit" label="Edit" onClick={() => actions.onEdit(employee)} />
      <RowButton
        icon={active ? "block" : "check_circle"}
        label={active ? "Deactivate" : "Activate"}
        onClick={() => actions.onToggle(employee)}
      />
      <RowButton
        icon="delete"
        label="Delete"
        danger
        onClick={() => actions.onDelete(employee.Id)}
      />
    </div>
  );
}

// actions: { user, onView, onEdit, onToggle, onDelete, onResend, onCancelInvite }.
export default function EmployeesTable({ employees, actions }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">Employee</th>
            <th scope="col">Company</th>
            <th scope="col">Reports to</th>
            <th scope="col">Phone</th>
            <th scope="col">Tasks</th>
            <th scope="col">Status</th>
            <th scope="col">Joined</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {employees.map((e) => (
            <tr key={e.Id}>
              <td><PersonCell name={employeeName(e)} sub={e.Email} /></td>
              <td>{muted(e.CompanyName)}</td>
              <td>{e.ManagerName?.trim() || DIRECT}</td>
              <td>{muted(e.PhoneNumber)}</td>
              <td><TaskMeter employee={e} /></td>
              <td><InviteStatusPill row={e} /></td>
              <td>{muted(fmtDate(e.CreatedAtUtc))}</td>
              <td className="col-actions"><RowActions employee={e} actions={actions} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
