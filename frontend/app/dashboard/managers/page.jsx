"use client";

import { useState } from "react";
import { ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import { useHasModule } from "@/hooks/useHasModule";
import StatTile from "@/components/StatTile";
import Paged from "@/components/Paged";
import InviteModal from "@/components/invites/InviteModal";
import { PEOPLE_STATUS_OPTIONS, peopleCounts } from "@/components/invites/inviteStatus";
import ImportModal from "@/components/import/ImportModal";
import NotSentBanner from "@/components/import/NotSentBanner";
import ManagerFormModal from "./_components/ManagerFormModal";
import ManagerViewModal from "./_components/ManagerViewModal";
import ManagersTable from "./_components/ManagersTable";
import useManagersPage from "./_components/useManagersPage";
import { managerCounts } from "./_components/managerForm";

function ManagerStats({ managers }) {
  const c = managerCounts(managers);
  const tiles = [
    ["supervisor_account", "Total managers", c.total, "Across all companies"],
    ["check_circle", "Active", c.active, "Can sign in"],
    ["mark_email_unread", "Invited", c.invited, "Waiting to accept"],
    ["badge", "Employees led", c.employees, "In their teams"],
  ];
  return (
    <div className="wk-kpis">
      {tiles.map(([icon, label, value, foot]) => (
        <StatTile key={label} icon={icon} label={label} value={value}>
          <span className="wk-stat-foot">{foot}</span>
        </StatTile>
      ))}
    </div>
  );
}

function ManagerFormDialog({ page }) {
  const { dialog } = page;
  if (!dialog) return null;
  if (dialog.kind === "view") {
    return (
      <ManagerViewModal
        manager={dialog.manager}
        onClose={page.closeDialog}
        onEdit={page.handlers.onEdit}
      />
    );
  }
  return (
    <ManagerFormModal
      manager={dialog.manager}
      companies={page.companies}
      onClose={page.closeDialog}
      onSaved={page.saved}
      showToast={page.showToast}
    />
  );
}

function ManagerDialogs({ page }) {
  const { invites } = page;
  return (
    <>
      <ManagerFormDialog page={page} />
      {invites.inviting && (
        <InviteModal
          inviteRole="MANAGER"
          user={page.user}
          companies={page.companies}
          onClose={invites.closeInvite}
          onSent={invites.sent}
          showToast={page.showToast}
        />
      )}
      <ConfirmModal
        open={!!page.deleteTarget}
        title="Delete manager?"
        message="This will permanently remove this manager. This action cannot be undone."
        onConfirm={page.confirmDelete}
        onCancel={page.cancelDelete}
      />
      <ConfirmModal
        open={!!invites.cancelTarget}
        title="Cancel this invite?"
        message="The link in their email will stop working. You can invite them again later."
        onConfirm={invites.confirmCancel}
        onCancel={invites.dismissCancel}
        confirmLabel="Yes, cancel invite"
        confirmIcon="cancel_schedule_send"
      />
    </>
  );
}

function ManagerFilters({ page }) {
  const { filters, setFilter } = page;
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search managers"
      placeholder="Name or email…"
      filters={[
        {
          key: "company",
          label: "Company filter",
          allLabel: "All companies",
          value: filters.company,
          onChange: setFilter("company"),
          options: page.companies.map((c) => ({ value: String(c.Id), label: c.Name })),
        },
        {
          key: "status",
          label: "Status filter",
          allLabel: "All statuses",
          value: filters.status,
          onChange: setFilter("status"),
          options: PEOPLE_STATUS_OPTIONS,
        },
      ]}
    />
  );
}

// "Add with password", "Import from Excel" and "Invite manager" (this page is admins only).
function HeaderActions({ page, onImport }) {
  const canImport = useHasModule()("EXCEL_IMPORT");
  return (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={page.openAdd}>
        <span className="material-symbols-outlined" aria-hidden="true">key</span>
        Add with password
      </button>
      {canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <span className="material-symbols-outlined" aria-hidden="true">upload_file</span>
          Import from Excel
        </button>
      )}
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        onClick={page.invites.openInvite}
      >
        <span className="material-symbols-outlined" aria-hidden="true">forward_to_inbox</span>
        Invite manager
      </button>
    </>
  );
}

export default function ManagersPage() {
  const page = useManagersPage();
  const [importing, setImporting] = useState(false);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader title="Managers" sub="Company managers and the field teams they lead">
          <HeaderActions page={page} onImport={() => setImporting(true)} />
        </PageHeader>
        <NotSentBanner
          count={peopleCounts(page.managers.items).notSent}
          onDone={page.managers.reload}
          showToast={page.showToast}
        />
        {importing && (
          <ImportModal
            user={page.user}
            companies={page.companies}
            onClose={() => setImporting(false)}
            onFinished={page.managers.reload}
          />
        )}
        <ManagerStats managers={page.managers.items} />
        <section className="wk-card wk-results" aria-label="Managers">
          <ManagerFilters page={page} />
          <ListBody
            list={page.managers}
            plural="managers"
            shown={page.shown.length}
            emptyTitle="No managers found"
            emptyText="Try another name, company or status."
          >
            <Paged items={page.shown}>
              {(rows) => <ManagersTable managers={rows} handlers={page.handlers} />}
            </Paged>
          </ListBody>
        </section>
        <ManagerDialogs page={page} />
      </div>
    </div>
  );
}
