"use client";

import RowButton from "@/components/RowButton";

// Row buttons of a pending invite: Resend, Edit, Cancel invite. Edit only when onEdit is given.
export default function InviteRowActions({
  row, onResend, onEdit, onCancel,
}) {
  return (
    <div className="wk-row-actions">
      <RowButton icon="send" label="Resend invite" onClick={() => onResend(row)} />
      {onEdit && <RowButton icon="edit" label="Edit" onClick={() => onEdit(row)} />}
      <RowButton
        icon="cancel_schedule_send"
        label="Cancel invite"
        danger
        onClick={() => onCancel(row)}
      />
    </div>
  );
}
