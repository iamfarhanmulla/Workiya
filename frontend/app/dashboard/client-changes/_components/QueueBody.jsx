"use client";

import { useState } from "react";
import Pagination from "@/components/Pagination";
import StatTile from "@/components/StatTile";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { locationKpiTiles } from "@/lib/clientLocations";
import QueueTable from "./QueueTable";
import ReviewDrawer from "./ReviewDrawer";
import { QueueChips, QueueToolbar, useQueueAreas } from "./QueueFilters";
import { kpiTiles, PAGE_SIZE } from "./queueModel";

// The Locations tab has its own tiles (locationKpis).
function Kpis({ data, locations }) {
  const tiles = locations ? locationKpiTiles(data.locationKpis) : kpiTiles(data.kpis);
  return (
    <div className="wk-kpis wk-day-kpis wk-tpr-kpis">
      {tiles.map(({ key, ...tile }) => <StatTile key={key} {...tile} />)}
    </div>
  );
}

const footHint = (tab) => (tab === "LOCATION"
  ? "Weak GPS and shared spots can't be approved together: open them first."
  : "Possible duplicates can't be approved together: open them.");

function ListFooter({ list }) {
  const { data, selection } = list;
  const waiting = list.tab !== "DONE";
  return (
    <>
      <div className="wk-pagination">
        <span>
          {`${data.total} ${waiting ? "waiting" : "done"}`}
          {waiting && ` · ${selection.ids.length} selected`}
        </span>
        {waiting && <span>{footHint(list.tab)}</span>}
      </div>
      <Pagination page={list.page} pageSize={PAGE_SIZE} total={data.total} onPage={list.setPage} />
    </>
  );
}

function ListBody({ list, words, onReview }) {
  const { data } = list;
  if (list.error) {
    return (
      <div className="wk-card-bd">
        <LoadError what="the requests" detail="" onRetry={list.reload} />
      </div>
    );
  }
  if (!data) return <SkeletonRows rows={6} />;
  if (data.items.length === 0) {
    return <EmptyState icon="check_circle" title="Nothing here" text="No request matches." />;
  }
  return (
    <>
      <QueueTable
        items={data.items}
        selection={list.selection}
        pickable={list.pickable}
        singular={words.singular}
        areaWord={words.area}
        onReview={onReview}
        done={list.tab === "DONE"}
        locations={list.tab === "LOCATION"}
      />
      <ListFooter list={list} />
    </>
  );
}

// KPIs, chips, filters, the table and the review drawer. scope: useDayCompany().
export default function QueueBody({
  list, scope, words, notify,
}) {
  const [open, setOpen] = useState(null);
  const { clientTypes, features } = useCompanySetup(scope.companyId);
  const areas = useQueueAreas(features.territory, scope.companyId);
  return (
    <>
      {list.data && <Kpis data={list.data} locations={list.tab === "LOCATION"} />}
      <QueueChips list={list} />
      <section className="wk-card wk-field-list" aria-label="Requests">
        <QueueToolbar
          list={list}
          types={clientTypes}
          areas={features.territory ? areas : []}
          words={words}
        />
        <ListBody list={list} words={words} onReview={setOpen} />
      </section>
      {open && (
        <ReviewDrawer
          item={open}
          companyId={scope.companyId}
          words={words}
          notify={notify}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}
