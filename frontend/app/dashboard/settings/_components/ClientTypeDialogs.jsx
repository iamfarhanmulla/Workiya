"use client";

import { ConfirmModal } from "@/components/ConfirmModal";
import CustomFieldModal from "./CustomFieldModal";
import { CategoryModal, ClientTypeModal } from "./ClientTypeModals";

const nameOf = (item) => item.singular || item.name || item.label;

// The open dialog of the Client types section: edit a type, a category or a field, or
// confirm a delete. c: the section's state (useClientTypes).
export default function ClientTypeDialogs({ c, notify }) {
  const { dialog, type } = c;
  if (!dialog) return null;
  const close = () => c.setDialog(null);
  if (dialog.kind === "editType") {
    return (
      <ClientTypeModal
        type={dialog.item}
        companyId={c.companyId}
        notify={notify}
        onClose={close}
        onSaved={c.done}
      />
    );
  }
  if (dialog.kind === "editCategory") {
    return (
      <CategoryModal
        typeId={type.id}
        category={dialog.item}
        companyId={c.companyId}
        notify={notify}
        onClose={close}
        onSaved={c.done}
      />
    );
  }
  if (dialog.kind === "editField") {
    return (
      <CustomFieldModal
        entityType="ACCOUNT"
        field={dialog.item}
        clientTypeIds={[type.id]}
        companyId={c.companyId}
        title="field"
        notify={notify}
        onClose={close}
        onSaved={() => c.done("Field saved.")}
      />
    );
  }
  return (
    <ConfirmModal
      open
      title={`Delete ${nameOf(dialog.item)}?`}
      message="Only possible while no client uses it."
      onConfirm={c.remove}
      onCancel={close}
    />
  );
}
