"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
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
        <div className="wk-card-hd"><h2 className="wk-card-title">{t("branch.plural")}</h2></div>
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

// Only WorKiya (the SUPER_ADMIN) switches features on; a company admin asks for it.
function OffBanner({ isSuper }) {
  const how = isSuper ? "Switch it on in Settings → Industry & features."
    : "Contact WorKiya to switch it on.";
  return (
    <div className="wk-banner wk-banner--info" style={{ marginBottom: 16 }}>
      <span className="material-symbols-outlined" aria-hidden="true">info</span>
      <span>{`Territory is off, so people do not get clients by area yet. ${how}`}</span>
    </div>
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
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const saved = (message) => {
    close();
    notify(message, "success");
    data.refresh();
  };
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
        >
          <button
            type="button"
            className="wk-btn wk-btn--primary"
            disabled={isSuper && !companyId}
            onClick={() => setDialog({ kind: "branch", item: null })}
          >
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            {`Add ${t("branch.singular")}`}
          </button>
        </PageHeader>
        {isSuper && <CompanyChooser value={companyId} onChange={setCompanyId} />}
        {isSuper && !companyId ? (
          <EmptyState icon="domain" title="Choose a company to see its territory" />
        ) : (
          <>
            {!loading && !features.territory && <OffBanner isSuper={isSuper} />}
            <TerritorySummary summary={data.summary} t={t} />
            <TerritoryBody data={data} t={t} setDialog={setDialog} />
          </>
        )}
        <TerritoryDialogs
          dialog={dialog}
          data={data}
          t={t}
          notify={notify}
          close={close}
          saved={saved}
        />
      </div>
    </div>
  );
}
