"use client";

import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import { useToast, ToastContainer } from "@/components/Toast";
import { CompanyGate, NotAvailable } from "@/components/days/DayBits";
import useDayCompany from "@/components/days/useDayCompany";
import useStableNotify from "@/hooks/useStableNotify";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCan } from "@/hooks/useCan";
import { useTerminology } from "@/hooks/useTerminology";
import { CompanyScopeProvider } from "@/hooks/companyScope";
import QueueBody from "./_components/QueueBody";
import useChangeQueue from "./_components/useChangeQueue";

function HeaderActions({ list }) {
  const n = list.selection.ids.length;
  return (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={list.exportCsv}>
        <Icon name="download" />
        Export CSV
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={n === 0}
        onClick={list.approve}
      >
        <Icon name="done_all" />
        {`Approve selected (${n})`}
      </button>
    </>
  );
}

function pageWords(t) {
  return {
    singular: t("account.singular"),
    plural: t("account.plural"),
    area: t("area.singular"),
    areas: t("area.plural").toLowerCase(),
    clientTypes: "types",
  };
}

const subLine = (isManager, plural) => `${isManager
  ? "Requests from the people who report to you" : "Requests from everyone in the company"}`
  + ` · approving updates the ${plural.toLowerCase()} list straight away`;

// /dashboard/client-changes: Managers (with Approve), Company Admins and the Super Admin (with
// a company picked) decide what their people asked: new clients, changes and removals.
export default function ClientChangesPage() {
  const user = useCurrentUser();
  const scope = useDayCompany();
  const { t } = useTerminology(scope.companyId);
  const words = pageWords(t);
  const { toasts, notify } = useStableNotify(useToast());
  const can = useCan();
  const allowed = Boolean(user) && user.roleCode !== "EMPLOYEE"
    && can("CLIENT_CHANGES", "APPROVE");
  const list = useChangeQueue(scope, notify, allowed);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title={`${words.singular} changes`}
          sub={subLine(user?.roleCode === "MANAGER", words.plural)}
          crumbs={[{ label: "Field work" }, { label: `${words.singular} changes` }]}
        >
          {allowed && scope.ready && <HeaderActions list={list} />}
        </PageHeader>
        {user && !allowed && (
          <NotAvailable
            title={`Deciding ${words.singular.toLowerCase()} changes is not part of your role`}
          />
        )}
        {allowed && (
          <CompanyGate scope={scope} what={`${words.singular.toLowerCase()} changes`}>
            <CompanyScopeProvider value={scope.isSuper ? scope.companyId : null}>
              <QueueBody list={list} scope={scope} words={words} notify={notify} />
            </CompanyScopeProvider>
          </CompanyGate>
        )}
      </div>
    </div>
  );
}
