"use client";

import RowButton from "@/components/RowButton";
import { useTerminology } from "@/hooks/useTerminology";

// View is always available; edit, assign, toggle and delete only for staff.
// handlers: { onView, onEdit, onAssign, onToggle, onDelete }; onToggle is optional.
export default function AccountActions({ account, canManage, handlers }) {
  const { t } = useTerminology();
  const {
    onView, onEdit, onAssign, onToggle, onDelete,
  } = handlers;
  return (
    <div className="wk-row-actions">
      <RowButton icon="visibility" label="View" onClick={() => onView(account)} />
      {canManage && (
        <>
          <RowButton icon="edit" label="Edit" onClick={() => onEdit(account)} />
          <RowButton
            icon="group_add"
            label={`Assign ${t("rep.plural")}`}
            onClick={() => onAssign(account)}
          />
          {onToggle && (
            <RowButton
              icon={account.isActive ? "toggle_on" : "toggle_off"}
              label={account.isActive ? "Deactivate" : "Activate"}
              onClick={() => onToggle(account)}
            />
          )}
          <RowButton icon="delete" label="Delete" danger onClick={() => onDelete(account)} />
        </>
      )}
    </div>
  );
}
