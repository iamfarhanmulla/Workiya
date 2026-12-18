"use client";

import Pagination from "@/components/Pagination";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { monthLabel } from "@/lib/tourPrograms";
import ReviewKpis from "./ReviewKpis";
import ReviewTable from "./ReviewTable";
import ChangeRequestsReview from "./ChangeRequestsReview";
import OwnPlanCard from "./OwnPlanCard";
import { ReviewToolbar, StatusChips } from "./ReviewFilters";
import { useChangeRequests, useDesignations, useTourRules } from "./useReviewExtras";
import { PAGE_SIZE } from "./reviewModel";

function ListFooter({ list }) {
  const { data, page, selection } = list;
  const people = `${data.total} ${data.total === 1 ? "person" : "people"}`;
  return (
    <>
      <div className="wk-pagination">
        <span>{`${people} · ${selection.ids.length} selected`}</span>
        <span>Plans with warnings need a look before approving.</span>
      </div>
      <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={list.setPage} />
    </>
  );
}

function ListBody({ list, minPct, words }) {
  const { data } = list;
  if (list.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what="the plans" detail="" onRetry={list.reload} />
      </div>
    );
  }
  if (!data) return <SkeletonRows rows={6} />;
  if (data.items.length === 0) {
    return <EmptyState icon="groups" title="Nobody here" text="No one matches these filters." />;
  }
  return (
    <>
      <ReviewTable
        items={data.items}
        selection={list.selection}
        onRemind={(person) => list.remind([person])}
        minPct={minPct}
        visits={words.visits}
      />
      <ListFooter list={list} />
    </>
  );
}

// KPIs, status chips, the people list, then change requests and (for a Manager) their own plan.
export default function ReviewBody({
  list, scope, branches, words, notify, isManager, t,
}) {
  const designations = useDesignations(scope.ready, scope.companyId);
  const rules = useTourRules(scope.ready, scope.companyId);
  const crs = useChangeRequests({
    on: scope.ready, companyId: scope.companyId, month: list.month, notify, onDecided: list.reload,
  });
  const own = isManager ? list.data?.own : null;
  return (
    <>
      {list.data && <ReviewKpis kpis={list.data.kpis} daysLeft={list.data.daysLeft} />}
      <StatusChips tab={list.tab} counts={list.data?.counts} onTab={list.setTab} />
      <section className="wk-card wk-field-list" aria-label="People">
        <ReviewToolbar
          filters={list.filters}
          setFilter={list.setFilter}
          branches={branches}
          designations={designations}
          t={t}
        />
        <ListBody list={list} minPct={rules?.minCoveragePct} words={words} />
      </section>
      <div className={`wk-tpr-two${own ? "" : " is-single"}`}>
        <ChangeRequestsReview
          crs={crs}
          monthName={monthLabel(list.month, true)}
          clients={words.clients}
        />
        {own && <OwnPlanCard own={own} singular={words.singularLow} />}
      </div>
    </>
  );
}
