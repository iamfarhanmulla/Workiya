"use client";

import ClientImportModal from "@/components/import/ClientImportModal";
import AskAddDrawer from "@/components/clientChanges/AskAddDrawer";
import AskChangeDrawer from "@/components/clientChanges/AskChangeDrawer";
import AskRemoveModal from "@/components/clientChanges/AskRemoveModal";
import { fromAccount } from "@/components/clientChanges/askForm";
import AccountFormModal from "./AccountFormModal";
import AccountViewPanel from "./AccountViewPanel";
import AssignRepsModal from "./AssignRepsModal";
import TransferModal from "./TransferModal";

// The drawers and modal of people who ask for client changes. ask: useClientAsking().
function AskModal({
  modal, setModal, terms, ask, completions,
}) {
  const close = () => setModal(null);
  const common = {
    approver: ask.approver, onClose: close, onSent: completions.onAsked,
  };
  if (modal.type === "askAdd") {
    return (
      <AskAddDrawer
        {...common}
        initial={modal.initial}
        defaultTypeId={modal.typeId}
        rules={ask.rules}
        onOpenExisting={completions.onOpenExisting}
      />
    );
  }
  if (modal.type === "askChange") {
    const toRemove = () => setModal({ type: "askRemove", account: modal.account });
    return (
      <AskChangeDrawer
        {...common}
        account={modal.account}
        initial={modal.initial}
        onAskRemove={ask.remove ? toRemove : null}
      />
    );
  }
  return (
    <AskRemoveModal
      {...common}
      account={modal.account}
      rules={ask.rules}
      singular={terms.singular}
    />
  );
}

// A Manager whose changes need approval (409 CHANGE_NEEDS_APPROVAL) sends the form as a request.
function needsApproval(setModal, modal) {
  return (form) => setModal({
    type: modal.account ? "askChange" : "askAdd",
    account: modal.account,
    typeId: modal.typeId,
    initial: fromAccount(form),
  });
}

const ASK_TYPES = ["askAdd", "askChange", "askRemove"];

function FormModal({
  modal, setModal, terms, user, companies, completions, ask,
}) {
  return (
    <AccountFormModal
      account={modal.account}
      singular={terms.singular}
      companies={companies}
      isSuperAdmin={user?.roleCode === "SUPER_ADMIN"}
      defaultTypeId={modal.typeId}
      onClose={() => setModal(null)}
      onSaved={completions.onFormSaved}
      onNeedsApproval={ask ? needsApproval(setModal, modal) : null}
    />
  );
}

// Renders the one open modal. modal = { type: "form" | "view" | "assign" | "transfer" | "import"
// | "askAdd" | "askChange" | "askRemove", account }. completions = { onFormSaved(edited),
// onAssigned(), onTransferred(moved), onAsked(request), onOpenExisting(candidate) }.
export default function AccountModals(props) {
  const {
    modal, setModal, terms, user, canManage, completions,
  } = props;
  if (!modal) return null;
  if (ASK_TYPES.includes(modal.type)) return <AskModal {...props} />;
  const close = () => setModal(null);
  const callerRole = user?.roleCode;
  switch (modal.type) {
    case "form":
      return <FormModal {...props} />;
    case "view":
      return (
        <AccountViewPanel
          account={modal.account}
          singular={terms.singular}
          canManage={canManage}
          onClose={close}
          onEdit={(a) => setModal({ type: "form", account: a })}
        />
      );
    case "assign":
      return (
        <AssignRepsModal
          account={modal.account}
          callerRole={callerRole}
          onClose={close}
          onSaved={completions.onAssigned}
        />
      );
    case "transfer":
      return (
        <TransferModal
          plural={terms.plural}
          callerRole={callerRole}
          onClose={close}
          onDone={completions.onTransferred}
        />
      );
    case "import":
      return <ClientImportModal onClose={close} onDone={completions.onImported} />;
    default:
      return null;
  }
}
