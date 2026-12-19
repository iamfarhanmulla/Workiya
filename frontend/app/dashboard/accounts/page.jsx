"use client";

import { useState } from "react";
import { useToast, ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useHasModule } from "@/hooks/useHasModule";
import { useCan } from "@/hooks/useCan";
import { CompanyScopeProvider } from "@/hooks/companyScope";
import CompanyChooser from "@/components/CompanyChooser";
import { useCustomFields } from "@/hooks/useCustomFields";
import TeamScopeNote from "@/components/people/TeamScopeNote";
import AccountModals from "./_components/AccountModals";
import AccountStats, { TypeStats } from "./_components/AccountStats";
import AccountsHeader from "./_components/AccountsHeader";
import ClientsCard from "./_components/ClientsCard";
import { fieldsForType } from "./_components/accountForm";
import useAccountMutations from "./_components/useAccountMutations";
import useAccounts from "./_components/useAccounts";
import useCompanies from "./_components/useCompanies";
import useClientAsking from "./_components/useClientAsking";
import { useTypeCounts } from "./_components/ClientTabs";

// Toast texts shown after a modal finishes; each closes the modal and reloads the list.
// A sent request says who answers it; picking an existing client searches the list for it.
function useCompletions(terms, finish, extra) {
  return {
    onAsked: () => finish(`Sent to ${extra.approver} for approval.`),
    onOpenExisting: (candidate) => {
      extra.setModal(null);
      extra.setSearch(candidate.name);
    },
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

// What a row's buttons open; extra: { onToggle, onDelete, ask }.
function rowHandlers(setModal, extra) {
  const open = (type) => (account) => setModal({ type, account });
  return {
    onView: open("view"),
    onEdit: open("form"),
    onAssign: open("assign"),
    onAskChange: open("askChange"),
    onAskRemove: open("askRemove"),
    ...extra,
  };
}

// companyId: the company a SUPER_ADMIN chose (null: all companies, or not a SUPER_ADMIN).
function useAccountsPage(companyId) {
  const { toasts, showToast } = useToast();
  const { t } = useTerminology();
  const user = useCurrentUser();
  const clientType = useClientType();
  const { type } = clientType;
  // all: the company's word for every client (page title); singular/plural: the chosen type.
  const terms = {
    all: t("account.plural"),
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
  const ask = useClientAsking(user, list.version);
  const completions = useCompletions(terms, (message) => {
    setModal(null);
    showToast(message, "success");
    reload();
  }, { approver: ask.approver, setModal, setSearch: list.setSearch });
  const handlers = rowHandlers(setModal, {
    onToggle: mutations.toggleActive, onDelete: setDeleteTarget, ask,
  });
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
    ask,
  };
}

function DeleteConfirm({ page }) {
  const { deleteTarget, setDeleteTarget, terms } = page;
  return (
    <ConfirmModal
      open={!!deleteTarget}
      title={`Delete ${terms.singular}`}
      message={`This will remove ${deleteTarget?.name || "this record"} from the list.`}
      onConfirm={async () => {
        if (await page.mutations.remove(deleteTarget)) setDeleteTarget(null);
      }}
      onCancel={() => setDeleteTarget(null)}
    />
  );
}

// Title and actions. With client types the title is the company's word for all of them.
function PageHead({ page, canManage }) {
  const { terms, clientType, setModal } = page;
  const can = useCan();
  const hasModule = useHasModule();
  const hasTypes = clientType.types.length > 0;
  return (
    <AccountsHeader
      singular={terms.singular}
      plural={hasTypes ? terms.all : terms.plural}
      canManage={canManage}
      canAdd={can("CLIENTS", "ADD")}
      canImport={hasTypes && hasModule("EXCEL_IMPORT")
        && ["SUPER_ADMIN", "ADMIN"].includes(page.user?.roleCode)}
      onImport={() => setModal({ type: "import" })}
      onAdd={() => setModal({ type: "form", account: null, typeId: clientType.type?.id })}
      onTransfer={() => setModal({ type: "transfer" })}
      ask={page.ask}
      onAskAdd={() => setModal({ type: "askAdd", typeId: clientType.type?.id })}
    />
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
  const [chosenView, setView] = useState(null);
  const view = chosenView ?? (hasTypes ? "list" : "grid");
  const { fields } = useCustomFields("ACCOUNT", null);
  const typeFields = hasTypes ? fieldsForType(fields || [], clientType.type?.id) : null;
  const counts = useTypeCounts(list.version, hasTypes, companyId);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <DeleteConfirm page={page} />
        <PageHead page={page} canManage={canManage} />
        {chooser}
        <TeamScopeNote />
        {hasTypes
          ? <TypeStats types={clientType.types} counts={counts} plural={terms.all} />
          : <AccountStats items={list.items} total={list.total} plural={terms.plural} />}
        <ClientsCard
          page={page}
          view={view}
          setView={setView}
          canManage={canManage}
          typeFields={typeFields}
          counts={counts}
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
          ask={page.ask}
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
