"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { CATEGORY_COLORS, saveCategory, saveClientType } from "@/lib/companySetup";
import SettingsModal from "./SettingsModal";
import { TextField } from "./FormBits";

// Add / rename a client type: singular, plural and a Material icon name.
export function ClientTypeModal({
  type, notify, onClose, onSaved, companyId,
}) {
  const [form, setForm] = useState({
    singular: type?.singular ?? "", plural: type?.plural ?? "", icon: type?.icon ?? "",
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const save = async () => {
    if (!form.singular.trim() || !form.plural.trim()) {
      notify("Both names are required.", "warning");
      return;
    }
    setSaving(true);
    try {
      await saveClientType(type?.id, {
        singular: form.singular.trim(),
        plural: form.plural.trim(),
        icon: form.icon.trim() || null,
      }, companyId);
      onSaved(type ? "Client type saved." : "Client type added.");
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the client type."), "error");
      setSaving(false);
    }
  };
  return (
    <SettingsModal
      title={type ? `Rename ${type.singular}` : "Add client type"}
      sub="For example Doctor / Doctors, Retailer / Retailers"
      icon="category"
      saving={saving}
      onClose={onClose}
      onSave={save}
    >
      <div className="wk-form-row">
        <TextField
          id="ct-one"
          label="Name (one)"
          required
          value={form.singular}
          onChange={set("singular")}
        />
        <TextField
          id="ct-many"
          label="Name (many)"
          required
          value={form.plural}
          onChange={set("plural")}
        />
      </div>
      <TextField
        id="ct-icon"
        label="Icon (optional)"
        placeholder="stethoscope"
        value={form.icon}
        onChange={set("icon")}
      />
    </SettingsModal>
  );
}

function ColourSelect({ value, onChange }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="cat-color">Colour</label>
      <select
        id="cat-color"
        className="wk-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Grey</option>
        {CATEGORY_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
}

// Add / edit a category of a client type, with its visits a month.
export function CategoryModal({
  typeId, category, notify, onClose, onSaved, companyId,
}) {
  const [form, setForm] = useState({
    name: category?.name ?? "",
    visitsPerMonth: category?.visitsPerMonth ?? "",
    color: category?.color ?? "",
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const save = async () => {
    if (!form.name.trim()) {
      notify("Name is required.", "warning");
      return;
    }
    setSaving(true);
    try {
      await saveCategory(typeId, category?.id, {
        name: form.name.trim(),
        visitsPerMonth: form.visitsPerMonth === "" ? null : Number(form.visitsPerMonth),
        color: form.color || null,
      }, companyId);
      onSaved(category ? "Category saved." : "Category added.");
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the category."), "error");
      setSaving(false);
    }
  };
  return (
    <SettingsModal
      title={category ? `Edit ${category.name}` : "Add category"}
      sub="Visits a month fill in the monthly plan for every client in it"
      icon="label"
      saving={saving}
      onClose={onClose}
      onSave={save}
    >
      <div className="wk-form-row">
        <TextField
          id="cat-name"
          label="Category"
          required
          value={form.name}
          onChange={set("name")}
        />
        <TextField
          id="cat-visits"
          label="Visits a month"
          type="number"
          value={String(form.visitsPerMonth)}
          onChange={set("visitsPerMonth")}
        />
      </div>
      <ColourSelect value={form.color} onChange={set("color")} />
    </SettingsModal>
  );
}
