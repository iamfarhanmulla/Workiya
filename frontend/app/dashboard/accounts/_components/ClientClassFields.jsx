"use client";

import { useEffect, useState } from "react";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useSettingsCompany, useTerminology } from "@/hooks/useTerminology";
import { listAreas } from "@/lib/companySetup";

const ID_PREFIX = "client-class";

// Areas for the area drop-down, loaded when the form opens. companyId: SUPER_ADMIN only.
function useAreaOptions(enabled, companyId) {
  const [areas, setAreas] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    listAreas(null, companyId).then((list) => active && setAreas(list)).catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, companyId]);
  return areas;
}

function TypeChoice({ types, value, onChange }) {
  return (
    <div className="wk-field">
      <span className="wk-label">Type</span>
      <div className="wk-segmented" role="group" aria-label="Client type">
        {types.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={Number(value) === t.id}
            onClick={() => onChange(t.id)}
          >
            {t.singular}
          </button>
        ))}
      </div>
    </div>
  );
}

function Select({
  id, label, value, onChange, children,
}) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor={id}>{label}</label>
      <select
        id={id}
        className="wk-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </div>
  );
}

// Client type, category and area of a client, shown only when the company uses them.
// onChange(key, value) updates the form; a new type clears a category of another type.
// A SUPER_ADMIN sees the setup of the client's company (or the page's chosen company).
export default function ClientClassFields({ form, onChange }) {
  const { companyId } = useSettingsCompany(form.companyId);
  const { clientTypes, features } = useCompanySetup(companyId);
  const { t } = useTerminology(companyId);
  const areas = useAreaOptions(features.territory, companyId);
  const type = clientTypes.find((c) => c.id === Number(form.clientTypeId));
  const categories = type?.categories ?? [];
  if (clientTypes.length === 0 && !features.territory) return null;
  const chooseType = (id) => {
    onChange("clientTypeId", String(id));
    onChange("categoryId", "");
  };
  return (
    <>
      {clientTypes.length > 0 && (
        <TypeChoice types={clientTypes} value={form.clientTypeId} onChange={chooseType} />
      )}
      <div className="wk-form-row">
        {categories.length > 0 && (
          <Select
            id={`${ID_PREFIX}-category`}
            label="Category"
            value={form.categoryId}
            onChange={(v) => onChange("categoryId", v)}
          >
            <option value="">No category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
        {features.territory && (
          <Select
            id={`${ID_PREFIX}-area`}
            label={t("area.singular")}
            value={form.areaId}
            onChange={(v) => onChange("areaId", v)}
          >
            <option value="">{`No ${t("area.singular").toLowerCase()}`}</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>{`${a.name} (${a.branchName})`}</option>
            ))}
          </Select>
        )}
      </div>
    </>
  );
}
