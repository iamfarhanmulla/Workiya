"use client";

import { useEffect, useState } from "react";
import { useToast, ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SkeletonRows } from "@/components/DataStates";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useCustomFields } from "@/hooks/useCustomFields";
import Pagination from "@/components/Pagination";
import AccountGrid from "./_components/AccountGrid";
import AccountModals from "./_components/AccountModals";
import AccountStats from "./_components/AccountStats";
import AccountTable from "./_components/AccountTable";
import AccountsHeader from "./_components/AccountsHeader";
import AccountsToolbar from "./_components/AccountsToolbar";
import { fieldsForType, isStaff } from "./_components/accountForm";
import useAccountMutations from "./_components/useAccountMutations";
import useAccounts from "./_components/useAccounts";
import ClientTabs, { useTypeCounts } from "./_components/ClientTabs";
import ClientFilters from "./_components/ClientFilters";
import ClientTable from "./_components/ClientTable";

// Only SUPER_ADMIN may list companies; other roles file accounts under their own company.
function useCompanies(enabled) {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    api.get("/companies")
      .then((res) => {
        if (!cancelled && res.data?.success) setCompanies(res.data.data || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return companies;
}

function EmptyResults({ plural, filtered }) {
  const lower = plural.toLowerCase();
  return (
    <div className="wk-empty">
      <div className="wk-empty-icon">
        <span className="material-symbols-outlined wk-icon--lg" aria-hidden="true">
          {filtered ? "search_off" : "contacts"}
        </span>
      </div>
      <div className="wk-empty-title">
        {filtered ? `No ${lower} match these filters` : `No ${lower} yet`}
      </div>
      <div className="wk-empty-text">
        {filtered ? "Try another search or status." : `${plural} you add will show here.`}
      </div>
    </div>
  );
}

function ResultsBody({
  list, view, terms, canManage, handlers, typeFields,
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
      canManage={canManage}
      handlers={handlers}
    />
  );
}

function AccountResults(props) {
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

// Toast texts shown after a modal finishes; each closes the modal and reloads the list.
function useCompletions(terms, finish) {
  return {
    onFormSaved: (edited) => finish(
      `${terms.singular} ${edited ? "updated" : "created"} successfully.`,
    ),
    onAssigned: () => finish(`${terms.reps} assigned.`),
    onImported: () => finish("Import finished."),
    onTransferred: (moved) => finish(
      `${moved} ${moved === 1 ? terms.singular : terms.plural} transferred.`,
    ),
  };
}

// The chosen client type tab: the clicked one, else the first. null when there are no types.
function useClientType() {
  const setup = useCompanySetup();
  const [chosen, setChosen] = useState(null);
  const types = setup.clientTypes;
  const type = types.find((x) => x.id === chosen) ?? types[0] ?? null;
  return {
    setup, types, type, setChosen,
  };
}

function useAccountsPage() {
  const { toasts, showToast } = useToast();
  const { t } = useTerminology();
  const user = useCurrentUser();
  const clientType = useClientType();
  const { type } = clientType;
  const terms = {
    singular: type?.singular ?? t("account.singular"),
    plural: type?.plural ?? t("account.plural"),
    reps: t("rep.plural"),
  };
  const list = useAccounts(() => showToast("Failed to load data.", "error"), type?.id ?? null);
  const { reload } = list;
  const mutations = useAccountMutations({ singular: terms.singular, showToast, reload });
  const companies = useCompanies(user?.roleCode === "SUPER_ADMIN");
  const [modal, setModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const completions = useCompletions(terms, (message) => {
    setModal(null);
    showToast(message, "success");
    reload();
  });
  const handlers = {
    onView: (account) => setModal({ type: "view", account }),
    onEdit: (account) => setModal({ type: "form", account }),
    onAssign: (account) => setModal({ type: "assign", account }),
    onToggle: mutations.toggleActive,
    onDelete: setDeleteTarget,
  };
  return {
    clientType,
    toasts,
    user,
    terms,
    list,
    mutations,
    companies,
    modal,
    setModal,
    deleteTarget,
    setDeleteTarget,
    completions,
    handlers,
  };
}

function ClientsBar({ page, counts }) {
  const { clientType, list } = page;
  if (clientType.types.length === 0) return null;
  return (
    <ClientTabs
      types={clientType.types}
      selectedId={clientType.type?.id}
      counts={counts}
      onSelect={(id) => {
        clientType.setChosen(id);
        list.setFilter("categoryId", "");
      }}
    />
  );
}

function ResultsCard({
  page, view, setView, canManage, typeFields,
}) {
  const { terms, list, clientType } = page;
  return (
    <section className="wk-card wk-results" aria-label={terms.plural}>
      <AccountsToolbar plural={terms.plural} list={list} view={view} onView={setView} />
      {typeFields && (
        <ClientFilters
          list={list}
          categories={clientType.type?.categories ?? []}
          territory={clientType.setup.features.territory}
        />
      )}
      <AccountResults
        list={list}
        view={view}
        terms={terms}
        canManage={canManage}
        handlers={page.handlers}
        typeFields={typeFields}
      />
    </section>
  );
}

export default function AccountsPage() {
  const page = useAccountsPage();
  const { terms, list, clientType } = page;
  const canManage = isStaff(page.user);
  const hasTypes = clientType.types.length > 0;
  const [chosenView, setView] = useState(null);
  const view = chosenView ?? (hasTypes ? "list" : "grid");
  const { fields } = useCustomFields("ACCOUNT", null);
  const typeFields = hasTypes ? fieldsForType(fields || [], clientType.type?.id) : null;
  const counts = useTypeCounts(list.version, hasTypes);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <ConfirmModal
          open={!!page.deleteTarget}
          title={`Delete ${terms.singular}`}
          message={`This will remove ${page.deleteTarget?.name || "this record"} from the list.`}
          onConfirm={async () => {
            if (await page.mutations.remove(page.deleteTarget)) page.setDeleteTarget(null);
          }}
          onCancel={() => page.setDeleteTarget(null)}
        />
        <AccountsHeader
          singular={terms.singular}
          plural={hasTypes ? "Clients" : terms.plural}
          canManage={canManage}
          canImport={hasTypes && ["SUPER_ADMIN", "ADMIN"].includes(page.user?.roleCode)}
          onImport={() => page.setModal({ type: "import" })}
          onAdd={() => page.setModal({ type: "form", account: null, typeId: clientType.type?.id })}
          onTransfer={() => page.setModal({ type: "transfer" })}
        />
        <ClientsBar page={page} counts={counts} />
        {!hasTypes && <AccountStats items={list.items} total={list.total} plural={terms.plural} />}
        <ResultsCard
          page={page}
          view={view}
          setView={setView}
          canManage={canManage}
          typeFields={typeFields}
        />
        <AccountModals
          modal={page.modal}
          setModal={page.setModal}
          terms={terms}
          user={page.user}
          companies={page.companies}
          canManage={canManage}
          completions={page.completions}
          clientTypes={clientType.types}
        />
      </div>
    </div>
  );
}
