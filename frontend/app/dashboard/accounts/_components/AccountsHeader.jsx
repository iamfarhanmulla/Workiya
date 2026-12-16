"use client";

import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";

function HeaderActions({
  plural, singular, canManage, canAdd, canImport, onImport, onAdd, onTransfer,
}) {
  return (
    <>
      {canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <Icon name="upload_file" />
          Import from Excel
        </button>
      )}
      {canManage && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onTransfer}>
          <Icon name="swap_horiz" />
          {`Transfer ${plural}`}
        </button>
      )}
      {canAdd && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
          <Icon name="add" />
          {`Add ${singular}`}
        </button>
      )}
    </>
  );
}

// Crumbs, title and the page actions. canManage: edit and transfer; canAdd: add (Role access
// may give one without the other); nothing to do when neither is allowed.
export default function AccountsHeader(props) {
  const { plural, canManage, canAdd } = props;
  return (
    <PageHeader title={plural} crumbs={[{ label: "Field work" }, { label: plural }]}>
      {(canManage || canAdd) ? <HeaderActions {...props} /> : null}
    </PageHeader>
  );
}
