"use client";

import { useEffect, useState } from "react";
import { getReportsTo } from "@/lib/companySetup";

const EMPTY = Object.freeze([]);

// The people a person of `role` may report to, loaded for the form's company (scope: role and
// company; a change shows the new company's people only).
function useReportsTo(role, companyId, personId, enabled) {
  const scope = `${role}|${companyId ?? ""}|${personId ?? ""}`;
  const [result, setResult] = useState({ scope: null, options: EMPTY });
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    getReportsTo(role, personId, companyId || null)
      .then((options) => active && setResult({ scope, options }))
      .catch(() => active && setResult({ scope, options: EMPTY }));
    return () => {
      active = false;
    };
  }, [role, companyId, personId, enabled, scope]);
  const loaded = result.scope === scope;
  return { options: loaded ? result.options : EMPTY, loaded };
}

const labelOf = (p) => `${p.name} · ${p.roleCode === "ADMIN"
  ? "Company admin" : p.designationName || "Manager"}`;

// "Reports to" for a person form. forRole: "EMPLOYEE" (a manager, or nobody yet) or "MANAGER" (a
// company admin, chosen by default, or a higher manager). companyId: the form's company
// (needed for a SUPER_ADMIN; others always use their own). enabled = false: no company yet.
export default function ReportsToField({
  id, forRole: role, companyId, personId, value, onChange, enabled = true,
}) {
  const { options, loaded } = useReportsTo(role, companyId, personId, enabled);
  const firstAdmin = options.find((p) => p.roleCode === "ADMIN");
  useEffect(() => {
    if (role === "MANAGER" && loaded && !value && firstAdmin) onChange(String(firstAdmin.id));
  }, [role, loaded, value, firstAdmin, onChange]);
  const only = options.length === 1 && String(options[0].id) === String(value);
  const locked = role === "MANAGER" && only;
  let blank = role === "EMPLOYEE" ? "No manager yet" : "Nobody yet";
  if (!enabled) blank = "Choose a company first";
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor={id}>Reports to</label>
      <select
        id={id}
        className="wk-select"
        value={value ?? ""}
        disabled={!enabled || locked}
        aria-describedby={locked ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {!locked && <option value="">{blank}</option>}
        {options.map((p) => <option key={p.id} value={p.id}>{labelOf(p)}</option>)}
      </select>
      {locked && (
        <span className="wk-help" id={`${id}-hint`}>
          The company has one admin, so this is set.
        </span>
      )}
    </div>
  );
}
