"use client";

import { useState } from "react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { EmptyState } from "@/components/DataStates";
import RowButton from "@/components/RowButton";
import { getErrorMessage } from "@/lib/apiClient";
import {
  deleteDesignation, reorderDesignations, saveDesignation,
} from "@/lib/companySetup";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import SettingsModal from "./SettingsModal";
import { AddButton, SettingsCard, TextField } from "./FormBits";

const ACCESS = { MANAGER: "Manager", EMPLOYEE: "Employee" };

function DesignationModal({
  designation, notify, onClose, onSaved, companyId,
}) {
  const [name, setName] = useState(designation?.name ?? "");
  const [accessRole, setAccessRole] = useState(designation?.accessRole ?? "EMPLOYEE");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) {
      notify("Name is required.", "warning");
      return;
    }
    setSaving(true);
    try {
      await saveDesignation(designation?.id, { name: name.trim(), accessRole }, companyId);
      onSaved(designation ? "Designation saved." : "Designation added.");
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the designation."), "error");
      setSaving(false);
    }
  };
  return (
    <SettingsModal
      title={designation ? "Edit designation" : "Add designation"}
      sub="New designations go to the bottom; move them up after"
      icon="badge"
      saving={saving}
      onClose={onClose}
      onSave={save}
    >
      <TextField id="dsg-name" label="Designation" required value={name} onChange={setName} />
      <div className="wk-field">
        <label className="wk-label" htmlFor="dsg-access">Access</label>
        <select
          id="dsg-access"
          className="wk-select"
          value={accessRole}
          onChange={(e) => setAccessRole(e.target.value)}
        >
          <option value="MANAGER">Manager: sees and approves their team</option>
          <option value="EMPLOYEE">Employee: does the field work</option>
        </select>
      </div>
    </SettingsModal>
  );
}

function DesignationRow({
  d, index, total, onMove, onEdit, onDelete,
}) {
  return (
    <tr>
      <td><span className="wk-level">{index + 1}</span></td>
      <td className="is-primary">{d.name}</td>
      <td><span className="wk-tag">{ACCESS[d.accessRole]}</span></td>
      <td className="num">{d.peopleCount}</td>
      <td className="col-actions">
        <div className="wk-row-actions">
          <RowButton
            icon="arrow_upward"
            label={`Move ${d.name} up`}
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
          />
          <RowButton
            icon="arrow_downward"
            label={`Move ${d.name} down`}
            disabled={index === total - 1}
            onClick={() => onMove(index, 1)}
          />
          <RowButton icon="edit" label={`Edit ${d.name}`} onClick={() => onEdit(d)} />
          <RowButton icon="delete" label={`Delete ${d.name}`} danger onClick={() => onDelete(d)} />
        </div>
      </td>
    </tr>
  );
}

function useDesignationActions(notify, companyId) {
  const setup = useCompanySetup(companyId);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const done = async (message) => {
    setEditing(null);
    setDeleting(null);
    await setup.reload();
    notify(message, "success");
  };
  const fail = (err, fallback) => notify(getErrorMessage(err, fallback), "error");
  const move = async (index, step) => {
    const ids = setup.designations.map((d) => d.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    try {
      await reorderDesignations(ids, companyId);
      await done("Order saved.");
    } catch (err) {
      fail(err, "Could not save the order.");
    }
  };
  const remove = async () => {
    try {
      await deleteDesignation(deleting.id, companyId);
      await done("Designation deleted.");
    } catch (err) {
      setDeleting(null);
      fail(err, "Could not delete the designation.");
    }
  };
  return {
    setup, editing, setEditing, deleting, setDeleting, done, move, remove,
  };
}

// Settings → Designations: the company's titles, top to bottom.
export default function DesignationsSection({ notify, companyId }) {
  const a = useDesignationActions(notify, companyId);
  const list = a.setup.designations;
  return (
    <SettingsCard
      id="designations"
      title="Designations"
      desc={"Top to bottom. A person can report only to someone higher up. "
        + "Access decides what they can do."}
      action={<AddButton label="Add designation" onClick={() => a.setEditing({})} />}
    >
      {list.length === 0 ? (
        <EmptyState icon="badge" title="No designations yet" text="Add your titles, top first." />
      ) : (
        <div className="wk-table-wrap">
          <table className="wk-table">
            <thead>
              <tr>
                <th>Level</th>
                <th>Designation</th>
                <th>Access</th>
                <th className="num">People</th>
                <th className="col-actions"><span className="wk-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((d, i) => (
                <DesignationRow
                  key={d.id}
                  d={d}
                  index={i}
                  total={list.length}
                  onMove={a.move}
                  onEdit={a.setEditing}
                  onDelete={a.setDeleting}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {a.editing && (
        <DesignationModal
          designation={a.editing.id ? a.editing : null}
          companyId={companyId}
          notify={notify}
          onClose={() => a.setEditing(null)}
          onSaved={a.done}
        />
      )}
      {a.deleting && (
        <ConfirmModal
          open
          title={`Delete ${a.deleting.name}?`}
          message="People must not hold it any more."
          onConfirm={a.remove}
          onCancel={() => a.setDeleting(null)}
        />
      )}
    </SettingsCard>
  );
}
