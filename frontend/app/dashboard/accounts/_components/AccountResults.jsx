"use client";

import { EmptyState, SkeletonRows } from "@/components/DataStates";
import Pagination from "@/components/Pagination";
import AccountGrid from "./AccountGrid";
import AccountTable from "./AccountTable";
import ClientTable from "./ClientTable";

function EmptyResults({ plural, filtered }) {
  const lower = plural.toLowerCase();
  return (
    <EmptyState
      icon={filtered ? "search_off" : "contacts"}
      title={filtered ? `No ${lower} match these filters` : `No ${lower} yet`}
      text={filtered ? "Try another search or status." : `${plural} you add will show here.`}
    />
  );
}

function ResultsBody({
  list, view, terms, look, canManage, handlers, typeFields,
}) {
  if (list.loading) return <SkeletonRows rows={6} />;
  if (!list.items.length) {
    const filtered = Boolean(list.search.trim()) || list.status !== "all";
    return <EmptyResults plural={terms.plural} filtered={filtered} />;
  }
  if (typeFields && view === "list") {
    return (
      <ClientTable
        items={list.items}
        singular={terms.singular}
        fields={typeFields}
        look={look}
        canManage={canManage}
        handlers={handlers}
      />
    );
  }
  const Results = view === "grid" ? AccountGrid : AccountTable;
  return (
    <Results
      items={list.items}
      singular={terms.singular}
      look={look}
      canManage={canManage}
      handlers={handlers}
    />
  );
}

// Skeleton, empty state, grid or table for the current page, then the pager.
// look: { icon, tone } of the client type (clientTypeLook).
export default function AccountResults(props) {
  const { list } = props;
  return (
    <>
      <ResultsBody {...props} />
      <Pagination
        page={list.page}
        pageSize={list.pageSize}
        total={list.total}
        onPage={list.setPage}
      />
    </>
  );
}
