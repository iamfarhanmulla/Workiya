"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import { SelectField } from "@/components/FormFields";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { ROLE_CHOICES } from "@/lib/permissions";
import AccessGrid, { AdminGrid } from "./AccessGrid";
import useRoleAccess from "./useRoleAccess";

function RoleSwitch({ value, onChange }) {
  return (
    <div className="wk-seg" role="group" aria-label="Role">
      {ROLE_CHOICES.map((r) => (
        <button
          key={r.value}
          type="button"
          aria-pressed={value === r.value}
          onClick={() => onChange(r.value)}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

function Note({ role }) {
  const text = role === "ADMIN"
    ? "The Company Admin always has full access to the whole company. This cannot be changed."
    : "Only modules switched on for this company can be set. “Team” means the person and "
      + "everyone below them in Reports to.";
  return (
    <div className="wk-banner wk-banner--info" role="note">
      <span className="material-symbols-outlined" aria-hidden="true">
        {role === "ADMIN" ? "lock" : "info"}
      </span>
      <span>{text}</span>
    </div>
  );
}

function CopyModal({
  companies, onCopy, onClose, busy,
}) {
  const [from, setFrom] = useState("");
  return (
    <Modal
      icon="content_copy"
      title="Copy from another company"
      sub="This company's Manager and Employee access becomes a copy of theirs."
      labelId="copy-access-title"
      size="sm"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={() => from && onCopy(Number(from))}
          busy={busy || !from}
          icon="content_copy"
          label="Copy access"
          busyLabel="Copying…"
        />
      )}
    >
      <SelectField
        id="copy-from"
        label="Copy from"
        placeholder="Choose a company"
        value={from}
        onChange={setFrom}
        options={companies.map((c) => ({ value: String(c.Id), label: c.Name }))}
      />
    </Modal>
  );
}

// The rows the Save button sends: every module the role can have and the company has on.
function changesOf(grid, draft) {
  return grid.modules.filter((m) => m.moduleEnabled && m.available)
    .map((m) => ({ key: m.key, actions: draft[m.key].granted, scope: draft[m.key].scope }));
}

function isDirty(grid, draft) {
  return grid.modules.some((m) => {
    const d = draft[m.key];
    return d && (d.scope !== m.scope || d.granted.length !== m.granted.length
      || d.granted.some((a) => !m.granted.includes(a)));
  });
}

function Footer({ access, grid, onReset }) {
  const dirty = isDirty(grid, access.draft);
  return (
    <div className="wk-access-foot">
      <div className="wk-access-legend">
        <span><span className="wk-changed-dot" aria-hidden="true" />Changed from default</span>
        <span><span className="wk-cell-na" aria-hidden="true" />Not used here</span>
      </div>
      <div className="wk-actions">
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          disabled={access.busy}
          onClick={onReset}
        >
          Reset to defaults
        </button>
        <button
          type="button"
          className="wk-btn wk-btn--primary"
          disabled={access.busy || !dirty}
          onClick={() => access.save(changesOf(grid, access.draft))}
        >
          <span className="material-symbols-outlined" aria-hidden="true">save</span>
          {access.busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}

function RoleGrid({ access, role, onReset }) {
  if (access.error) {
    return <LoadError what="the access" detail={` ${access.error}`} onRetry={access.reload} />;
  }
  if (access.loading || !access.grid) return <SkeletonRows rows={6} />;
  return (
    <>
      <AccessGrid
        grid={access.grid}
        draft={access.draft}
        onChange={access.setRow}
        disabled={access.busy}
        roleLabel={role === "EMPLOYEE" ? "employees" : "managers"}
      />
      <Footer access={access} grid={access.grid} onReset={onReset} />
    </>
  );
}

// Permissions → Role access for one company. companies: for "Copy from another company".
export default function RoleAccessTab({ companyId, companies, notify }) {
  const [role, setRole] = useState("MANAGER");
  const [copying, setCopying] = useState(false);
  const access = useRoleAccess(companyId, role, notify);
  const others = companies.filter((c) => c.Id !== companyId);
  return (
    <>
      <div className="wk-access-bar">
        <RoleSwitch value={role} onChange={setRole} />
        <button type="button" className="wk-btn wk-btn--secondary" onClick={() => setCopying(true)}>
          Copy from another company
        </button>
      </div>
      <Note role={role} />
      {role === "ADMIN"
        ? <AdminGrid modules={(access.grid?.modules || []).filter((m) => m.moduleEnabled)} />
        : <RoleGrid access={access} role={role} onReset={access.reset} />}
      {copying && (
        <CopyModal
          companies={others}
          busy={access.busy}
          onClose={() => setCopying(false)}
          onCopy={async (from) => {
            if (await access.copy(from)) setCopying(false);
          }}
        />
      )}
    </>
  );
}
