"use client";

import { useState } from "react";
import { useToast, ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SkeletonRows } from "@/components/DataStates";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useHasModule } from "@/hooks/useHasModule";
import { useCan } from "@/hooks/useCan";
import { CompanyScopeProvider } from "@/hooks/companyScope";
import CompanyChooser from "@/components/CompanyChooser";
import { useCustomFields } from "@/hooks/useCustomFields";
import Pagination from "@/components/Pagination";
import TeamScopeNote from "@/components/people/TeamScopeNote";
import AccountGrid from "./_components/AccountGrid";
import AccountModals from "./_components/AccountModals";
import AccountStats from "./_components/AccountStats";
import AccountTable from "./_components/AccountTable";
import AccountsHeader from "./_components/AccountsHeader";
import AccountsToolbar from "./_components/AccountsToolbar";
import { fieldsForType } from "./_components/accountForm";
import useAccountMutations from "./_components/useAccountMutations";
import useAccounts from "./_components/useAccounts";
import useCompanies from "./_components/useCompanies";
import ClientTabs, { useTypeCounts } from "./_components/ClientTabs";
import ClientFilters from "./_components/ClientFilters";
import ClientTable from "./_components/ClientTable";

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

// companyId: the company a SUPER_ADMIN chose (null: all companies, or not a SUPER_ADMIN).
function useAccountsPage(companyId) {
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
  const list = useAccounts(
    () => showToast("Failed to load data.", "error"),
    type?.id ?? null,
    companyId,
  );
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

// The Clients page for one company (or, for a SUPER_ADMIN, all companies when companyId is
// null). chooser: the SUPER_ADMIN's company picker, shown under the header.
function ClientsWorkspace({ companyId, chooser }) {
  const page = useAccountsPage(companyId);
  const { terms, list, clientType } = page;
  const can = useCan();
  const canManage = can("CLIENTS", "EDIT");
  const hasTypes = clientType.types.length > 0;
  const hasModule = useHasModule();
  const [chosenView, setView] = useState(null);
  const view = chosenView ?? (hasTypes ? "list" : "grid");
  const { fields } = useCustomFields("ACCOUNT", null);
  const typeFields = hasTypes ? fieldsForType(fields || [], clientType.type?.id) : null;
  const counts = useTypeCounts(list.version, hasTypes, companyId);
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
          canAdd={can("CLIENTS", "ADD")}
          canImport={hasTypes && hasModule("EXCEL_IMPORT")
            && ["SUPER_ADMIN", "ADMIN"].includes(page.user?.roleCode)}
          onImport={() => page.setModal({ type: "import" })}
          onAdd={() => page.setModal({ type: "form", account: null, typeId: clientType.type?.id })}
          onTransfer={() => page.setModal({ type: "transfer" })}
        />
        {chooser}
        <TeamScopeNote />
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

// A SUPER_ADMIN picks a company to work in exactly as its admin does (types, import, filters);
// "All companies" lists every company's clients. Other roles always see their own company.
export default function AccountsPage() {
  const user = useCurrentUser();
  const isSuper = user?.roleCode === "SUPER_ADMIN";
  const [chosen, setChosen] = useState(null);
  const companyId = isSuper ? chosen : null;
  const chooser = isSuper && (
    <CompanyChooser value={chosen} onChange={setChosen} blankLabel="All companies" />
  );
  return (
    <CompanyScopeProvider value={companyId}>
      <ClientsWorkspace key={companyId ?? "all"} companyId={companyId} chooser={chooser} />
    </CompanyScopeProvider>
  );
}
