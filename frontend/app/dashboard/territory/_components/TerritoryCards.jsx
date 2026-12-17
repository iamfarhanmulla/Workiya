"use client";

import Icon from "@/components/Icon";
import StatStrip from "@/components/StatStrip";
import { EmptyState } from "@/components/DataStates";
import { AreaTable } from "./TerritoryTables";

const num = (n) => Number(n || 0).toLocaleString("en-IN");

// The summary strip: HQs, areas by type, areas nobody covers and how many accounts have an
// area. Everything comes from /territory/summary.
export function TerritorySummary({ summary, t }) {
  if (!summary) return null;
  const { LOCAL, DAY_TRIP, OVERNIGHT } = summary.areasByType;
  const empty = summary.areasWithoutPeople;
  const accounts = t("account.plural");
  const items = [
    { icon: "location_city", label: t("branch.plural"), value: summary.branches },
    {
      icon: "map",
      tone: "gr",
      label: t("area.plural"),
      value: summary.areas,
      note: `${LOCAL} HQ · ${DAY_TRIP} Ex-HQ · ${OVERNIGHT} Out-station`,
    },
    {
      icon: "person_off",
      tone: empty ? "rd" : "gr",
      label: `${t("area.plural")} without anyone`,
      value: empty,
      note: empty ? "Need someone" : "All covered",
      noteTone: empty ? "down" : "up",
    },
    {
      icon: "storefront",
      tone: "gr",
      label: `${accounts} placed`,
      value: num(summary.clientsPlaced),
      note: `of ${num(summary.clients)} ${accounts.toLowerCase()}`,
    },
  ];
  return <StatStrip label="Territory summary" items={items} />;
}

function AreasHeader({
  branch, t, onAdd, onEditBranch,
}) {
  const areas = t("area.plural").toLowerCase();
  const accounts = t("account.plural").toLowerCase();
  const sub = branch
    ? [branch.state, `${branch.peopleCount} people`, `${num(branch.clientCount)} ${accounts}`]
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
            <Icon name="edit" />
            {`Edit ${t("branch.singular")}`}
          </button>
          <button type="button" className="wk-btn wk-btn--secondary wk-btn--sm" onClick={onAdd}>
            <Icon name="add" />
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
