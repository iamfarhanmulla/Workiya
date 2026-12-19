"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { NotAvailable } from "@/components/days/DayBits";
import AskAddDrawer from "@/components/clientChanges/AskAddDrawer";
import useStableNotify from "@/hooks/useStableNotify";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCan } from "@/hooks/useCan";
import { useTerminology } from "@/hooks/useTerminology";
import useClientAsking from "../_components/useClientAsking";
import MyRequestsTable from "./_components/MyRequestsTable";
import useMyRequests, { PAGE_SIZE, shownChips } from "./_components/useMyRequests";

function Chips({ list }) {
  const counts = list.data?.counts || {};
  return (
    <div className="wk-filter-chips" role="group" aria-label="Status">
      {shownChips(counts).map((c) => (
        <button
          key={c.key}
          type="button"
          className="wk-filter-chip"
          aria-pressed={list.status === c.key}
          onClick={() => list.setStatus(c.key)}
        >
          {c.label}
          <span className="wk-filter-chip-count">{counts[c.key] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

function Results({ list, words }) {
  if (list.error) return <LoadError what="your requests" detail="" onRetry={list.reload} />;
  if (!list.data) return <SkeletonRows rows={5} />;
  if (list.data.items.length === 0) {
    return <EmptyState icon="git-pull-request" title="No requests here" />;
  }
  return (
    <>
      <MyRequestsTable
        items={list.data.items}
        singular={words.singular}
        areaWord={words.area}
        onWithdraw={list.withdraw}
      />
      <Pagination
        page={list.page}
        pageSize={PAGE_SIZE}
        total={list.data.total}
        onPage={list.setPage}
      />
    </>
  );
}

function SentBanner({ sent, approver }) {
  if (!sent) return null;
  return (
    <div className="wk-banner wk-banner--success" role="status">
      <Icon name="check_circle" />
      <div>
        <strong>{`Sent to ${approver}`}</strong>
        {` ${sent} will appear on your list as soon as it is approved.`}
      </div>
    </div>
  );
}

function Header({
  words, ask, canAdd, onAdd,
}) {
  return (
    <PageHeader
      title="My requests"
      sub={`Changes you asked for on your ${words.plural.toLowerCase()} list · answered by`
        + ` ${ask.approver}`}
      crumbs={[
        { label: "Field work" },
        { label: words.plural, href: "/dashboard/accounts" },
        { label: "My requests" },
      ]}
    >
      {canAdd && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
          <Icon name="add" />
          {`Ask to add a ${words.singular.toLowerCase()}`}
        </button>
      )}
    </PageHeader>
  );
}

// Who is signed in, whether they have requests of their own, and the company's words.
function usePageAccess() {
  const user = useCurrentUser();
  const can = useCan();
  const { t } = useTerminology();
  return {
    user,
    allowed: Boolean(user) && can("CLIENT_CHANGES", "VIEW") && user.roleCode !== "SUPER_ADMIN",
    words: {
      plural: t("account.plural"), singular: t("account.singular"), area: t("area.singular"),
    },
  };
}

// /dashboard/accounts/requests: every change the person asked for on their client list, with
// its answer. A waiting request can be withdrawn.
export default function MyRequestsPage() {
  const { user, allowed, words } = usePageAccess();
  const { toasts, notify } = useStableNotify(useToast());
  const list = useMyRequests(notify);
  const ask = useClientAsking(user, 0);
  const [adding, setAdding] = useState(false);
  const [sent, setSent] = useState("");
  const onSent = (request) => {
    setAdding(false);
    setSent(request?.client?.name || `The new ${words.singular.toLowerCase()}`);
    list.reload();
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <Header
          words={words}
          ask={ask}
          canAdd={allowed && ask.add}
          onAdd={() => setAdding(true)}
        />
        {user && !allowed && (
          <NotAvailable title={`${words.singular} requests are not part of your role`} />
        )}
        {allowed && (
          <>
            <SentBanner sent={sent} approver={ask.approver} />
            <Chips list={list} />
            <section className="wk-card wk-results" aria-label="My requests">
              <Results list={list} words={words} />
            </section>
          </>
        )}
        {adding && (
          <AskAddDrawer
            rules={ask.rules}
            approver={ask.approver}
            onClose={() => setAdding(false)}
            onSent={onSent}
          />
        )}
      </div>
    </div>
  );
}
