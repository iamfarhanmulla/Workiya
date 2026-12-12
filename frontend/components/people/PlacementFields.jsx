"use client";

import { useEffect, useMemo, useState } from "react";
import { SelectField } from "@/components/FormFields";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { listAreas, listBranches } from "@/lib/companySetup";

const ACCESS_OF_KIND = { employee: "EMPLOYEE", manager: "MANAGER" };

// Placement values of a person row (PascalCase from the API) for a form.
export function placementOf(row) {
  return {
    designationId: row?.DesignationId ?? "",
    branchId: row?.BranchId ?? "",
    areaIds: (row?.Areas ?? []).map((a) => a.id),
  };
}

export const EMPTY_PLACEMENT = Object.freeze({ designationId: "", branchId: "", areaIds: [] });

// HQs and areas, loaded when a person form opens (companyId: a SUPER_ADMIN's chosen company).
function usePlaces(companyId, enabled) {
  const [places, setPlaces] = useState({ branches: [], areas: [] });
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    Promise.all([listBranches(companyId), listAreas(null, companyId)])
      .then(([branches, areas]) => active && setPlaces({ branches, areas }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [companyId, enabled]);
  return places;
}

function AreaChecks({
  areas, value, onChange, label,
}) {
  const toggle = (id, on) => onChange(on ? [...value, id] : value.filter((x) => x !== id));
  return (
    <div className="wk-field">
      <span className="wk-label">{label}</span>
      {areas.length === 0 ? <p className="wk-help">None yet. Add them in Territory.</p> : (
        <div className="wk-pick-list">
          {areas.map((a) => (
            <label key={a.id} className="wk-check" htmlFor={`place-area-${a.id}`}>
              <input
                id={`place-area-${a.id}`}
                type="checkbox"
                checked={value.includes(a.id)}
                onChange={(e) => toggle(a.id, e.target.checked)}
              />
              {a.name}
              <span className="wk-muted">{` · ${a.branchName}`}</span>
            </label>
          ))}
        </div>
      )}
      {value.length > 0 && <p className="wk-help">{`${value.length} chosen`}</p>}
    </div>
  );
}

// Designation, HQ and covered areas of an employee or manager. Shown only for what the
// company uses: designations when it has some, HQ and areas when territory is on.
export default function PlacementFields({
  kind, form, set, idPrefix,
}) {
  const user = useCurrentUser();
  const companyId = Number(form.companyId) || null;
  const ready = user?.roleCode !== "SUPER_ADMIN" || Boolean(companyId);
  const { designations, features } = useCompanySetup(companyId);
  const { t } = useTerminology(companyId);
  const { branches, areas } = usePlaces(companyId, ready);
  const titles = designations.filter((d) => d.accessRole === ACCESS_OF_KIND[kind]);
  const shownAreas = useMemo(() => (form.branchId
    ? areas.filter((a) => a.branchId === Number(form.branchId) || form.areaIds.includes(a.id))
    : areas), [areas, form.branchId, form.areaIds]);
  const territory = features.territory || branches.length > 0;
  if (titles.length === 0 && !territory) return null;
  return (
    <>
      <div className="wk-form-row">
        {titles.length > 0 && (
          <SelectField
            id={`${idPrefix}-designation`}
            label="Designation"
            placeholder="No designation"
            options={titles.map((d) => ({ value: d.id, label: d.name }))}
            value={form.designationId}
            onChange={set("designationId")}
          />
        )}
        {territory && (
          <SelectField
            id={`${idPrefix}-branch`}
            label={t("branch.singular")}
            placeholder={`No ${t("branch.singular")}`}
            options={branches.map((b) => ({ value: b.id, label: b.name }))}
            value={form.branchId}
            onChange={set("branchId")}
          />
        )}
      </div>
      {territory && (
        <AreaChecks
          areas={shownAreas}
          value={form.areaIds}
          onChange={set("areaIds")}
          label={`${t("area.plural")} covered`}
        />
      )}
    </>
  );
}
