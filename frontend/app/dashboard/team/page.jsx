"use client";

import { useMemo, useState } from "react";
import PageHeader from "@/components/PageHeader";
import StatStrip from "@/components/StatStrip";
import Icon from "@/components/Icon";
import { EmptyState, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import useStableNotify from "@/hooks/useStableNotify";
import CompanyChooser from "@/components/CompanyChooser";
import TeamTree from "./_components/TeamTree";
import TeamCards from "./_components/TeamCards";
import TeamFilters, { NO_FILTERS, branchesOf } from "./_components/TeamFilters";
import TakeOverModal from "./_components/TakeOverModal";
import useTeam from "./_components/useTeam";
import { buildTree, teamSummary, visibleIds } from "./_components/treeModel";

const ADMINS = ["SUPER_ADMIN", "ADMIN"];
const CRUMBS = [{ label: "People" }, { label: "Team structure" }];
const VIEWS = [
  { key: "cards", label: "Team cards", icon: "grid_view" },
  { key: "chart", label: "Org chart", icon: "account_tree" },
];

function summaryItems(people) {
  const s = teamSummary(people);
  const [first] = s.unplaced;
  return [
    {
      icon: "groups", label: "People", value: s.total, note: `${s.active} active`,
    },
    {
      icon: "account_tree", tone: "gr", label: "Team leads", value: s.leads,
    },
    {
      icon: "person_off",
      tone: "gr",
      label: "Without a manager",
      value: s.unplaced.length,
      note: s.unplaced.length > 1 ? `${first} +${s.unplaced.length - 1}` : first,
      noteTone: first ? "down" : undefined,
    },
    {
      icon: "block", tone: "gr", label: "Inactive", value: s.inactive,
    },
  ];
}

function ViewSwitch({ view, setView }) {
  return (
    <div className="wk-seg" role="group" aria-label="View">
      {VIEWS.map((v) => (
        <button
          key={v.key}
          type="button"
          aria-pressed={view === v.key}
          onClick={() => setView(v.key)}
        >
          <Icon name={v.icon} size={17} />
          {v.label}
        </button>
      ))}
    </div>
  );
}

function TeamBody({
  team, roots, shown, treeKey, view, t,
}) {
  if (team.loading) return <section className="wk-card"><SkeletonRows rows={6} /></section>;
  if (shown.size === 0) {
    return (
      <section className="wk-card">
        <EmptyState icon="account_tree" title="Nobody matches" />
      </section>
    );
  }
  if (view === "chart") {
    return (
      <section className="wk-card wk-team-chart" aria-label="Org chart">
        <TeamTree key={treeKey} roots={roots} shown={shown} t={t} />
      </section>
    );
  }
  return <TeamCards roots={roots} shown={shown} t={t} />;
}

function HeaderActions({
  view, isAdmin, ready, onExpand, onTakeOver,
}) {
  return (
    <>
      {view === "chart" && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onExpand}>
          <Icon name="unfold_more" />
          Expand all
        </button>
      )}
      {isAdmin && (
        <button
          type="button"
          className="wk-btn wk-btn--primary"
          disabled={!ready}
          onClick={onTakeOver}
        >
          <Icon name="swap_horiz" />
          Take over work
        </button>
      )}
    </>
  );
}

// The summary strip, filters with the view switch, then the cards or the org chart.
// ui: useTeamView().
function TeamContent({
  team, ready, ui, designations, t,
}) {
  const {
    filters, setFilters, view, setView, treeKey,
  } = ui;
  const roots = useMemo(() => buildTree(team.people), [team.people]);
  const shown = useMemo(() => visibleIds(team.people, filters), [team.people, filters]);
  return (
    <>
      {ready && !team.loading && (
        <StatStrip label="Team summary" items={summaryItems(team.people)} />
      )}
      <TeamFilters
        filters={filters}
        setFilters={setFilters}
        branches={branchesOf(team.people)}
        designations={designations}
        t={t}
      >
        <ViewSwitch view={view} setView={setView} />
      </TeamFilters>
      {ready ? (
        <TeamBody team={team} roots={roots} shown={shown} treeKey={treeKey} view={view} t={t} />
      ) : <EmptyState icon="domain" title="Choose a company to see its team" />}
    </>
  );
}

// Filters, the chosen view (cards or org chart) and the key that reopens the whole tree.
function useTeamView() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [view, setView] = useState("cards");
  const [treeKey, setTreeKey] = useState(0);
  return {
    filters, setFilters, view, setView, treeKey, expand: () => setTreeKey((k) => k + 1),
  };
}

// The "Take over work" dialog: open state, and what happens once work was handed over.
function useHandOver(notify, team) {
  const [open, setOpen] = useState(false);
  const done = (message) => {
    setOpen(false);
    notify(message, "success");
    team.reload();
  };
  return {
    open, show: () => setOpen(true), close: () => setOpen(false), done,
  };
}

// Team structure: who reports to whom, any number of levels, as team cards or an org chart.
// Admins can hand work over.
export default function TeamPage() {
  const user = useCurrentUser();
  const isSuper = user?.roleCode === "SUPER_ADMIN";
  const [companyId, setCompanyId] = useState(null);
  const { t } = useTerminology(companyId);
  const ready = !isSuper || Boolean(companyId);
  const { designations } = useCompanySetup(companyId);
  const { toasts, notify } = useStableNotify(useToast());
  const team = useTeam(notify, companyId, ready);
  const ui = useTeamView();
  const hand = useHandOver(notify, team);
  const chooseCompany = (id) => {
    setCompanyId(id);
    ui.setFilters(NO_FILTERS);
    team.clear();
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title="Team structure"
          sub="Who reports to whom. Each manager sees everyone below them."
          crumbs={CRUMBS}
        >
          <HeaderActions
            view={ui.view}
            isAdmin={ADMINS.includes(user?.roleCode)}
            ready={ready}
            onExpand={ui.expand}
            onTakeOver={hand.show}
          />
        </PageHeader>
        {isSuper && <CompanyChooser value={companyId} onChange={chooseCompany} />}
        <TeamContent team={team} ready={ready} ui={ui} designations={designations} t={t} />
        {hand.open && (
          <TakeOverModal
            people={team.people}
            companyId={companyId}
            onClose={hand.close}
            onDone={hand.done}
          />
        )}
      </div>
    </div>
  );
}
