"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import { ConfirmModal } from "@/components/ConfirmModal";
import { EmptyState } from "@/components/DataStates";
import { useToast, ToastContainer } from "@/components/Toast";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import useStableNotify from "@/hooks/useStableNotify";
import { SETTINGS_ROLES } from "@/components/navConfig";
import CompanyChooser from "@/components/CompanyChooser";
import { BranchTable } from "./_components/TerritoryTables";
import { AreaModal, BranchModal } from "./_components/TerritoryModals";
import { AreasCard, TerritorySummary } from "./_components/TerritoryCards";
import useTerritory from "./_components/useTerritory";

function TerritoryDialogs({
  dialog, data, t, notify, close, saved,
}) {
  if (!dialog) return null;
  if (dialog.kind === "branch") {
    return (
      <BranchModal
        branch={dialog.item}
        companyId={data.companyId}
        t={t}
        notify={notify}
        onClose={close}
        onSaved={saved}
      />
    );
  }
  if (dialog.kind === "area") {
    return (
      <AreaModal
        area={dialog.item}
        branchId={data.selectedId}
        branches={data.branches}
        people={data.people}
        companyId={data.companyId}
        t={t}
        notify={notify}
        onClose={close}
        onSaved={saved}
      />
    );
  }
  const confirm = () => {
    close();
    data.remove("area", dialog.item);
  };
  return (
    <ConfirmModal
      open
      title={`Delete ${dialog.item.name}?`}
      message="Only possible when no client is in it."
      onConfirm={confirm}
      onCancel={close}
    />
  );
}

function TerritoryBody({ data, t, setDialog }) {
  return (
    <div className="wk-split">
      <section className="wk-card">
        <div className="wk-card-hd">
          <div>
            <h2 className="wk-card-title">{t("branch.plural")}</h2>
            <p className="wk-card-sub">
              {`Choose one to see its ${t("area.plural").toLowerCase()}`}
            </p>
          </div>
        </div>
        <BranchTable
          branches={data.branches}
          loading={data.loading}
          selectedId={data.selectedId}
          onSelect={data.setSelectedId}
          t={t}
        />
      </section>
      <AreasCard
        data={data}
        t={t}
        onAdd={() => setDialog({ kind: "area", item: null })}
        onEditBranch={() => setDialog({ kind: "branch", item: data.selected })}
        onEdit={(a) => setDialog({ kind: "area", item: a })}
        onDelete={(a) => setDialog({ kind: "deleteArea", item: a })}
      />
    </div>
  );
}

const CRUMBS = [{ label: "Field work" }, { label: "Territory" }];

// Only WorKiya (the SUPER_ADMIN) switches features on; a company admin asks for it.
function OffBanner({ isSuper, accounts }) {
  const how = isSuper ? "Switch it on in Settings → Industry & features."
    : "Contact WorKiya to switch it on.";
  return (
    <div className="wk-banner wk-banner--info">
      <Icon name="info" size={20} />
      <span>
        {`Territory is off, so people do not get ${accounts.toLowerCase()} by area yet. ${how}`}
      </span>
    </div>
  );
}

// The open dialog (HQ, area or delete) and what a save does: close, tell, refresh.
function useDialog(notify, data) {
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const saved = (message) => {
    close();
    notify(message, "success");
    data.refresh();
  };
  return {
    dialog, setDialog, close, saved,
  };
}

function TerritoryContent({
  isSuper, companyId, features, loading, data, t, setDialog,
}) {
  if (isSuper && !companyId) {
    return <EmptyState icon="domain" title="Choose a company to see its territory" />;
  }
  return (
    <>
      {!loading && !features.territory && (
        <OffBanner isSuper={isSuper} accounts={t("account.plural")} />
      )}
      <TerritorySummary summary={data.summary} t={t} />
      <TerritoryBody data={data} t={t} setDialog={setDialog} />
    </>
  );
}

// Territory (admins): head-office cities (HQs) on the left, the chosen one's areas on the right.
export default function TerritoryPage() {
  const user = useCurrentUser();
  const isSuper = user?.roleCode === "SUPER_ADMIN";
  const [companyId, setCompanyId] = useState(null);
  const { t } = useTerminology(companyId);
  const { features, loading } = useCompanySetup(companyId);
  const { toasts, notify } = useStableNotify(useToast());
  const allowed = Boolean(user) && SETTINGS_ROLES.includes(user.roleCode);
  const data = useTerritory(notify, {
    companyId, enabled: allowed && (!isSuper || Boolean(companyId)),
  });
  const dlg = useDialog(notify, data);
  if (user && !SETTINGS_ROLES.includes(user.roleCode)) {
    return <EmptyState icon="lock" title="Territory is managed by your admin" />;
  }
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={toasts} />
        <PageHeader
          title="Territory"
          sub={`${t("branch.plural")} and the ${t("area.plural").toLowerCase()} your team covers`}
          crumbs={CRUMBS}
        >
          <button
            type="button"
            className="wk-btn wk-btn--primary"
            disabled={isSuper && !companyId}
            onClick={() => dlg.setDialog({ kind: "branch", item: null })}
          >
            <Icon name="add" />
            {`Add ${t("branch.singular")}`}
          </button>
        </PageHeader>
        {isSuper && <CompanyChooser value={companyId} onChange={setCompanyId} />}
        <TerritoryContent
          {...{
            isSuper, companyId, features, loading, data, t,
          }}
          setDialog={dlg.setDialog}
        />
        <TerritoryDialogs {...dlg} data={data} t={t} notify={notify} />
      </div>
    </div>
  );
}
