"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import Modal, { ModalFooter } from "@/components/Modal";
import { SelectField } from "@/components/FormFields";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { roleLabel } from "@/lib/permissions";
import AccessGrid, { AdminGrid } from "./AccessGrid";
import RoleCards from "./RoleCards";
import useRoleAccess from "./useRoleAccess";

const NOTES = Object.freeze({
  ADMIN: "The Company Admin always has full access to the whole company. This cannot be changed.",
  OTHER: "Tick a box to give a permission. Only modules switched on for this company can be set. "
    + "“Team” means the person and everyone below them in Reports to.",
});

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
export function changesOf(grid, draft) {
  return grid.modules.filter((m) => m.moduleEnabled && m.available)
    .map((m) => ({ key: m.key, actions: draft[m.key].granted, scope: draft[m.key].scope }));
}

export function isDirty(grid, draft) {
  return grid.modules.some((m) => {
    const d = draft[m.key];
    return d && (d.scope !== m.scope || d.granted.length !== m.granted.length
      || d.granted.some((a) => !m.granted.includes(a)));
  });
}

// Reset and Save, in the grid card's header (prototype).
function GridActions({ access }) {
  if (!access.grid) return null;
  const dirty = isDirty(access.grid, access.draft);
  return (
    <div className="wk-actions">
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--sm"
        disabled={access.busy}
        onClick={access.reset}
      >
        <Icon name="restart_alt" />
        Reset to defaults
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary wk-btn--sm"
        disabled={access.busy || !dirty}
        onClick={() => access.save(changesOf(access.grid, access.draft))}
      >
        <Icon name="check" />
        {access.busy ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

function Legend() {
  return (
    <div className="wk-card-ft wk-access-legend">
      <span><span className="wk-changed-dot" aria-hidden="true" />Changed from default</span>
      <span><span className="wk-cell-na" aria-hidden="true" />Not used here</span>
    </div>
  );
}

function GridBody({ access, role }) {
  if (role === "ADMIN") {
    return <AdminGrid modules={(access.grid?.modules || []).filter((m) => m.moduleEnabled)} />;
  }
  if (access.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what="the access" detail={` ${access.error}`} onRetry={access.reload} />
      </div>
    );
  }
  if (access.loading || !access.grid) {
    return <div className="wk-card-bd"><SkeletonRows rows={6} /></div>;
  }
  return (
    <AccessGrid
      grid={access.grid}
      draft={access.draft}
      onChange={access.setRow}
      disabled={access.busy}
      roleLabel={role === "EMPLOYEE" ? "employees" : "managers"}
    />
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
      <div className="wk-ctl-bar">
        <p>Pick a role to see what it can do in this company.</p>
        <button type="button" className="wk-btn wk-btn--secondary" onClick={() => setCopying(true)}>
          <Icon name="content_copy" />
          Copy from another company
        </button>
      </div>
      <RoleCards value={role} onChange={setRole} />
      <section className="wk-card wk-ctl-card" aria-labelledby="role-access-title">
        <div className="wk-card-hd">
          <div>
            <h2 className="wk-card-title" id="role-access-title">{`${roleLabel(role)} access`}</h2>
            <p className="wk-card-sub">{role === "ADMIN" ? NOTES.ADMIN : NOTES.OTHER}</p>
          </div>
          {role !== "ADMIN" && <GridActions access={access} />}
        </div>
        <GridBody access={access} role={role} />
        <Legend />
      </section>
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
