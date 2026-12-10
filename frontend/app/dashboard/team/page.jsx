"use client";

import {
  useCallback, useEffect, useMemo, useState,
} from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import useStableNotify from "@/hooks/useStableNotify";
import { getErrorMessage } from "@/lib/apiClient";
import { getTeam } from "@/lib/companySetup";
import TeamTree from "./_components/TeamTree";
import TakeOverModal from "./_components/TakeOverModal";
import { buildTree, visibleIds } from "./_components/treeModel";

const ADMINS = ["SUPER_ADMIN", "ADMIN"];

function useTeam(notify) {
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    getTeam()
      .then((list) => active && setPeople(list))
      .catch((err) => active && notify(getErrorMessage(err, "Could not load the team."), "error"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [notify, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { people, loading, reload };
}

function Filters({
  filters, setFilters, branches, designations, t,
}) {
  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));
  return (
    <div className="wk-toolbar" style={{ marginBottom: 12 }}>
      <div className="wk-input-wrap wk-toolbar-search">
        <span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input
          className="wk-input"
          placeholder="Find a person"
          aria-label="Find a person"
          value={filters.search}
          onChange={set("search")}
        />
      </div>
      <select
        className="wk-select wk-toolbar-select"
        aria-label={t("branch.singular")}
        value={filters.branchId}
        onChange={set("branchId")}
      >
        <option value="">{`All ${t("branch.plural")}`}</option>
        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <select
        className="wk-select wk-toolbar-select"
        aria-label="Designation"
        value={filters.designationId}
        onChange={set("designationId")}
      >
        <option value="">All designations</option>
        {designations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
    </div>
  );
}

// The HQs people are in, for the filter.
function branchesOf(people) {
  const map = new Map();
  people.forEach((p) => p.branchId && map.set(p.branchId, p.branchName));
  return [...map].map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function TreeCard({
  team, roots, shown, treeKey, t,
}) {
  let body = <TeamTree key={treeKey} roots={roots} shown={shown} t={t} />;
  if (team.loading) body = <SkeletonRows rows={6} />;
  else if (shown.size === 0) body = <EmptyState icon="account_tree" title="Nobody matches" />;
  return <section className="wk-card">{body}</section>;
}

// Team structure: who reports to whom, any number of levels. Admins can hand work over.
export default function TeamPage() {
  const user = useCurrentUser();
  const { t } = useTerminology();
  const { designations } = useCompanySetup();
  const { toasts, notify } = useStableNotify(useToast());
  const team = useTeam(notify);
  const [filters, setFilters] = useState({ search: "", branchId: "", designationId: "" });
  const [treeKey, setTreeKey] = useState(0);
  const [handing, setHanding] = useState(false);
  const roots = useMemo(() => buildTree(team.people), [team.people]);
  const shown = useMemo(() => visibleIds(team.people, filters), [team.people, filters]);
  const isAdmin = ADMINS.includes(user?.roleCode);
  const done = (message) => {
    setHanding(false);
    notify(message, "success");
    team.reload();
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title="Team structure"
          sub="Who reports to whom. Each manager sees everyone below them."
        >
          <button
            type="button"
            className="wk-btn wk-btn--secondary"
            onClick={() => setTreeKey((k) => k + 1)}
          >
            <span className="material-symbols-outlined" aria-hidden="true">unfold_more</span>
            Expand all
          </button>
          {isAdmin && (
            <button
              type="button"
              className="wk-btn wk-btn--primary"
              onClick={() => setHanding(true)}
            >
              <span className="material-symbols-outlined" aria-hidden="true">swap_horiz</span>
              Take over work
            </button>
          )}
        </PageHeader>
        <Filters
          filters={filters}
          setFilters={setFilters}
          branches={branchesOf(team.people)}
          designations={designations}
          t={t}
        />
        <TreeCard team={team} roots={roots} shown={shown} treeKey={treeKey} t={t} />
        {handing && (
          <TakeOverModal people={team.people} onClose={() => setHanding(false)} onDone={done} />
        )}
      </div>
    </div>
  );
}
