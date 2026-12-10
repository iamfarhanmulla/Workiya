"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import { getErrorMessage } from "@/lib/apiClient";
import { AREA_TYPES, saveArea, saveBranch } from "@/lib/companySetup";

function TextInput({
  id, label, required, value, onChange, type = "text",
}) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor={id}>
        {label}
        {required && <span className="wk-req" aria-hidden="true">*</span>}
      </label>
      <input
        id={id}
        className="wk-input"
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function BranchModal({
  branch, t, notify, onClose, onSaved, companyId,
}) {
  const [name, setName] = useState(branch?.name ?? "");
  const [state, setState] = useState(branch?.state ?? "");
  const [busy, setBusy] = useState(false);
  const label = t("branch.singular");
  const save = async () => {
    if (!name.trim()) {
      notify("Name is required.", "warning");
      return;
    }
    setBusy(true);
    try {
      const body = { name: name.trim(), state: state.trim() || null };
      await saveBranch(branch?.id, body, companyId);
      onSaved(`${label} saved.`);
    } catch (err) {
      notify(getErrorMessage(err, `Could not save the ${label}.`), "error");
      setBusy(false);
    }
  };
  return (
    <Modal
      icon="location_city"
      labelId="branch-title"
      title={branch ? `Edit ${label}` : `Add ${label}`}
      sub="A head-office city your team works from"
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} onSubmit={save} busy={busy} label="Save" />}
    >
      <div className="wk-form-row">
        <TextInput id="br-name" label="Name" required value={name} onChange={setName} />
        <TextInput id="br-state" label="State" value={state} onChange={setState} />
      </div>
    </Modal>
  );
}

function PeoplePicker({ people, value, onChange }) {
  const toggle = (id, on) => onChange(on ? [...value, id] : value.filter((x) => x !== id));
  if (people.length === 0) return <p className="wk-help">No managers or employees yet.</p>;
  return (
    <div className="wk-pick-list">
      {people.map((p) => (
        <label key={p.id} className="wk-check" htmlFor={`area-person-${p.id}`}>
          <input
            id={`area-person-${p.id}`}
            type="checkbox"
            checked={value.includes(p.id)}
            onChange={(e) => toggle(p.id, e.target.checked)}
          />
          {p.name}
          {p.designationName && <span className="wk-muted">{` · ${p.designationName}`}</span>}
          {p.branchName && <span className="wk-muted">{` · ${p.branchName}`}</span>}
        </label>
      ))}
    </div>
  );
}

function initialArea(area, branchId) {
  return {
    name: area?.name ?? "",
    branchId: area?.branchId ?? branchId ?? "",
    areaType: area?.areaType ?? "LOCAL",
    distanceKm: area?.distanceKm ?? "",
    isActive: area ? area.isActive : true,
    userIds: area?.people?.map((p) => p.id) ?? [],
  };
}

function AreaTypeChoice({ value, onChange }) {
  return (
    <div className="wk-field">
      <span className="wk-label">Type</span>
      <div className="wk-segmented" role="group" aria-label="Type">
        {AREA_TYPES.map((a) => (
          <button
            key={a.value}
            type="button"
            aria-pressed={value === a.value}
            onClick={() => onChange(a.value)}
          >
            {a.label}
          </button>
        ))}
      </div>
      <p className="wk-help">
        HQ = inside the head-office city. Ex-HQ = day trip outside it.
        Out-station = needs a night stay.
      </p>
    </div>
  );
}

function AreaFields({
  form, set, branches, people, t,
}) {
  return (
    <>
      <div className="wk-form-row">
        <TextInput
          id="area-name"
          label={`${t("area.singular")} name`}
          required
          value={form.name}
          onChange={(v) => set("name", v)}
        />
        <div className="wk-field">
          <label className="wk-label" htmlFor="area-branch">{t("branch.singular")}</label>
          <select
            id="area-branch"
            className="wk-select"
            value={form.branchId}
            onChange={(e) => set("branchId", Number(e.target.value))}
          >
            <option value="">Choose</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>
      <AreaTypeChoice value={form.areaType} onChange={(v) => set("areaType", v)} />
      <TextInput
        id="area-km"
        label="Distance from HQ (km)"
        type="number"
        value={String(form.distanceKm)}
        onChange={(v) => set("distanceKm", v)}
      />
      <div className="wk-field">
        <span className="wk-label">Covered by</span>
        <PeoplePicker
          people={people}
          value={form.userIds}
          onChange={(ids) => set("userIds", ids)}
        />
        <p className="wk-help">They see this area&apos;s clients. Their managers see them too.</p>
      </div>
    </>
  );
}

export function AreaModal({
  area, branchId, branches, people, t, notify, onClose, onSaved, companyId,
}) {
  const [form, setForm] = useState(() => initialArea(area, branchId));
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const save = async () => {
    if (!form.name.trim() || !form.branchId) {
      notify(`Name and ${t("branch.singular")} are required.`, "warning");
      return;
    }
    setBusy(true);
    try {
      await saveArea(area?.id, {
        ...form,
        name: form.name.trim(),
        distanceKm: form.distanceKm === "" ? null : Number(form.distanceKm),
      }, companyId);
      onSaved(`${t("area.singular")} saved.`);
    } catch (err) {
      notify(getErrorMessage(err, "Could not save the area."), "error");
      setBusy(false);
    }
  };
  return (
    <Modal
      icon="add_location_alt"
      labelId="area-title"
      title={area ? `Edit ${area.name}` : `Add ${t("area.singular").toLowerCase()}`}
      sub="A town or route your team visits"
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} onSubmit={save} busy={busy} label="Save" />}
    >
      <AreaFields form={form} set={set} branches={branches} people={people} t={t} />
    </Modal>
  );
}
