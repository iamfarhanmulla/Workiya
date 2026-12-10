"use client";

import StatTile from "@/components/StatTile";
import { EmptyState } from "@/components/DataStates";
import { AreaTable } from "./TerritoryTables";

const num = (n) => Number(n || 0).toLocaleString("en-IN");

export function TerritorySummary({ summary, t }) {
  if (!summary) return null;
  const { LOCAL, DAY_TRIP, OVERNIGHT } = summary.areasByType;
  const empty = summary.areasWithoutPeople;
  return (
    <div className="wk-kpis">
      <StatTile icon="location_city" label={t("branch.plural")} value={summary.branches} />
      <StatTile icon="map" label={t("area.plural")} value={summary.areas}>
        <span className="wk-stat-foot">
          {`${LOCAL} HQ · ${DAY_TRIP} Ex-HQ · ${OVERNIGHT} Out-station`}
        </span>
      </StatTile>
      <StatTile
        icon="person_off"
        label={`${t("area.plural")} without anyone`}
        value={empty}
        tone={empty ? "danger" : undefined}
      />
      <StatTile icon="stethoscope" label="Clients placed" value={num(summary.clientsPlaced)}>
        <span className="wk-stat-foot">{`of ${num(summary.clients)} clients`}</span>
      </StatTile>
    </div>
  );
}

function AreasHeader({
  branch, t, onAdd, onEditBranch,
}) {
  const areas = t("area.plural").toLowerCase();
  const sub = branch
    ? [branch.state, `${branch.peopleCount} people`, `${num(branch.clientCount)} clients`]
      .filter(Boolean).join(" · ")
    : null;
  return (
    <div className="wk-card-hd">
      <div>
        <h2 className="wk-card-title">
          {branch ? `${branch.name} · ${branch.areaCount} ${areas}` : t("area.plural")}
        </h2>
        {sub && <div className="wk-card-sub">{sub}</div>}
      </div>
      {branch && (
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn--ghost wk-btn--sm" onClick={onEditBranch}>
            <span className="material-symbols-outlined" aria-hidden="true">edit</span>
            {`Edit ${t("branch.singular")}`}
          </button>
          <button type="button" className="wk-btn wk-btn--secondary wk-btn--sm" onClick={onAdd}>
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            {`Add ${t("area.singular").toLowerCase()}`}
          </button>
        </div>
      )}
    </div>
  );
}

export function AreasCard({
  data, t, onAdd, onEditBranch, onEdit, onDelete,
}) {
  return (
    <section className="wk-card">
      <AreasHeader branch={data.selected} t={t} onAdd={onAdd} onEditBranch={onEditBranch} />
      {data.selected ? (
        <AreaTable
          areas={data.areas}
          loading={data.areasLoading}
          onEdit={onEdit}
          onDelete={onDelete}
          t={t}
        />
      ) : (
        <EmptyState icon="map" title={`Choose a ${t("branch.singular")}`} />
      )}
    </section>
  );
}
