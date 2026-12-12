"use client";

import { useCallback, useState } from "react";
import { EmptyState } from "@/components/DataStates";
import RowButton from "@/components/RowButton";
import { getErrorMessage } from "@/lib/apiClient";
import { deleteCategory, deleteClientType } from "@/lib/companySetup";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { CategoryRows, FieldRows, TypeList } from "./ClientTypeParts";
import ClientTypeDialogs from "./ClientTypeDialogs";
import useSettingsList from "./useSettingsList";
import { AddButton, SettingsCard } from "./FormBits";
import { deleteCustomField, listCustomFields } from "./settingsApi";

const appliesTo = (field, typeId) => !field.clientTypeIds?.length
  || field.clientTypeIds.includes(typeId);

const REMOVERS = {
  deleteType: deleteClientType, deleteCategory, deleteField: deleteCustomField,
};

function useClientTypes(notify, companyId) {
  const setup = useCompanySetup(companyId);
  const fetchFields = useCallback(() => listCustomFields("ACCOUNT", companyId), [companyId]);
  const fields = useSettingsList(fetchFields, notify, "Could not load the fields.");
  const [selectedId, setSelectedId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const type = setup.clientTypes.find((t) => t.id === selectedId) ?? setup.clientTypes[0];
  const done = async (message) => {
    setDialog(null);
    fields.refresh();
    await setup.reload();
    notify(message, "success");
  };
  const remove = async () => {
    try {
      await REMOVERS[dialog.kind](dialog.item.id, companyId);
      await done("Deleted.");
    } catch (err) {
      setDialog(null);
      notify(getErrorMessage(err, "Could not delete it."), "error");
    }
  };
  const open = (kind, item = null) => setDialog({ kind, item });
  return {
    setup, fields, type, setSelectedId, dialog, setDialog, done, remove, open, companyId,
  };
}

function Block({
  title, addLabel, onAdd, children,
}) {
  return (
    <div className="wk-type-block">
      <div className="wk-type-block-hd">
        <b>{title}</b>
        <AddButton label={addLabel} onClick={onAdd} />
      </div>
      {children}
    </div>
  );
}

function TypeDetail({ c }) {
  const { type, open } = c;
  const typeFields = c.fields.items.filter((f) => appliesTo(f, type.id));
  return (
    <div className="wk-type-detail">
      <div className="wk-type-head">
        <div>
          <h3>{type.singular}</h3>
          <p className="wk-muted">{`Plural "${type.plural}" · ${type.clientCount} clients`}</p>
        </div>
        <div className="wk-row-actions">
          <RowButton
            icon="edit"
            label={`Rename ${type.singular}`}
            onClick={() => open("editType", type)}
          />
          <RowButton
            icon="delete"
            label={`Delete ${type.singular}`}
            danger
            onClick={() => open("deleteType", type)}
          />
        </div>
      </div>
      <Block title="Fields" addLabel="Add field" onAdd={() => open("editField")}>
        <FieldRows
          fields={typeFields}
          onEdit={(f) => open("editField", f)}
          onDelete={(f) => open("deleteField", f)}
        />
        <p className="wk-help">Name, mobile, address and area are on every type.</p>
      </Block>
      <Block title="Categories" addLabel="Add category" onAdd={() => open("editCategory")}>
        <CategoryRows
          categories={type.categories}
          onEdit={(cat) => open("editCategory", cat)}
          onDelete={(cat) => open("deleteCategory", cat)}
        />
      </Block>
    </div>
  );
}

// Settings → Client types: each type's own fields and its categories with visits a month.
export default function ClientTypesSection({ notify, companyId }) {
  const c = useClientTypes(notify, companyId);
  return (
    <SettingsCard
      id="client-types"
      title="Client types"
      desc="Each type has its own fields, and its own categories with visits a month."
    >
      <div className="wk-card-bd wk-types">
        <TypeList
          types={c.setup.clientTypes}
          selectedId={c.type?.id}
          onSelect={c.setSelectedId}
          onAdd={() => c.open("editType")}
        />
        {c.type ? <TypeDetail c={c} /> : (
          <EmptyState
            icon="category"
            title="No client types yet"
            text="Pick an industry above, or add a type."
          />
        )}
      </div>
      <ClientTypeDialogs c={c} notify={notify} />
    </SettingsCard>
  );
}
