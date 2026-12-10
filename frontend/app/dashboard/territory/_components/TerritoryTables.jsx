"use client";

import { EmptyState, SkeletonRows } from "@/components/DataStates";
import RowButton from "@/components/RowButton";
import { areaTypeLabel } from "@/lib/companySetup";

const num = (n) => Number(n || 0).toLocaleString("en-IN");

export function BranchTable({
  branches, loading, selectedId, onSelect, t,
}) {
  if (loading) return <SkeletonRows rows={5} />;
  if (branches.length === 0) {
    return (
      <EmptyState
        icon="location_city"
        title={`No ${t("branch.plural").toLowerCase()} yet`}
        text="Add one, or import your clients: their file can create them."
      />
    );
  }
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th>{t("branch.singular")}</th>
            <th className="num">{t("area.plural")}</th>
            <th className="num">People</th>
            <th className="num">Clients</th>
          </tr>
        </thead>
        <tbody>
          {branches.map((b) => (
            <tr
              key={b.id}
              className={`is-clickable${b.id === selectedId ? " is-selected" : ""}`}
              onClick={() => onSelect(b.id)}
            >
              <td className="is-primary">
                <button type="button" className="wk-link-button" onClick={() => onSelect(b.id)}>
                  {b.name}
                </button>
              </td>
              <td className="num">{b.areaCount}</td>
              <td className={`num${b.peopleCount === 0 ? " wk-warn-text" : ""}`}>
                {b.peopleCount}
              </td>
              <td className="num">{num(b.clientCount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AreaTable({
  areas, loading, onEdit, onDelete, t,
}) {
  if (loading) return <SkeletonRows rows={6} />;
  if (areas.length === 0) {
    return <EmptyState icon="map" title={`No ${t("area.plural").toLowerCase()} yet`} />;
  }
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th>{t("area.singular")}</th>
            <th>Type</th>
            <th className="num">Km from HQ</th>
            <th>Covered by</th>
            <th className="num">Clients</th>
            <th className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {areas.map((a) => (
            <tr key={a.id}>
              <td className="is-primary">{a.name}</td>
              <td>
                <span className={`wk-area-type wk-area-type--${a.areaType}`}>
                  {areaTypeLabel(a.areaType)}
                </span>
              </td>
              <td className="num">{a.distanceKm ?? "—"}</td>
              <td>
                {a.people.length > 0
                  ? a.people.map((p) => p.name).join(", ")
                  : <span className="wk-warn-text">No one yet</span>}
              </td>
              <td className="num">{num(a.clientCount)}</td>
              <td className="col-actions">
                <div className="wk-row-actions">
                  <RowButton icon="edit" label={`Edit ${a.name}`} onClick={() => onEdit(a)} />
                  <RowButton
                    icon="delete"
                    label={`Delete ${a.name}`}
                    danger
                    onClick={() => onDelete(a)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
