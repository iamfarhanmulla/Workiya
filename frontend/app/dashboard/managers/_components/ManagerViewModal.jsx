"use client";

import Modal from "@/components/Modal";
import Icon from "@/components/Icon";
import PersonCell, { ActiveState } from "@/components/PersonCell";
import { fmtDate } from "@/lib/format";
import { managerName } from "./managerForm";

export default function ManagerViewModal({ manager, onClose, onEdit }) {
  const rows = [
    ["Company", manager.CompanyName || "—"],
    ["Phone", manager.PhoneNumber || "—"],
    ["Employees", manager.EmployeeCount || 0],
    ["Tasks", manager.TaskCount || 0],
    ["Joined", fmtDate(manager.CreatedAtUtc) || "—"],
  ];
  const footer = (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Close</button>
      <button type="button" className="wk-btn wk-btn--primary" onClick={() => onEdit(manager)}>
        <Icon name="edit" />
        Edit manager
      </button>
    </>
  );
  return (
    <Modal
      icon="supervisor_account"
      labelId="manager-view-title"
      title="Manager details"
      onClose={onClose}
      footer={footer}
    >
      <div className="wk-person-head">
        <PersonCell name={managerName(manager)} sub={manager.Email} />
        <ActiveState isActive={manager.IsActive} />
      </div>
      <dl className="wk-dl wk-dl--2col">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
