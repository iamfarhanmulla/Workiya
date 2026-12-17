"use client";

import { useState } from "react";
import { ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import Icon from "@/components/Icon";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import { useHasModule } from "@/hooks/useHasModule";
import StatStrip from "@/components/StatStrip";
import Paged from "@/components/Paged";
import InviteModal from "@/components/invites/InviteModal";
import { peopleCounts } from "@/components/invites/inviteStatus";
import ImportModal from "@/components/import/ImportModal";
import NotSentBanner from "@/components/import/NotSentBanner";
import { ListHead, StatusTabs } from "@/app/dashboard/employees/_components/PeopleListParts";
import ManagerFormModal from "./_components/ManagerFormModal";
import ManagerViewModal from "./_components/ManagerViewModal";
import ManagersTable from "./_components/ManagersTable";
import useManagersPage from "./_components/useManagersPage";
import { managerCounts, managerStrip } from "./_components/managerForm";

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
        <Icon name="key" />
        Add with password
      </button>
      {canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <Icon name="upload_file" />
          Import from Excel
        </button>
      )}
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        onClick={page.invites.openInvite}
      >
        <Icon name="forward_to_inbox" />
        Invite manager
      </button>
    </>
  );
}

function ManagerList({ page }) {
  return (
    <section className="wk-card wk-results" aria-label="Managers">
      <ListHead title="Manager list" sub="Managers and the field teams they lead">
        <ManagerFilters page={page} />
      </ListHead>
      <StatusTabs
        rows={page.searched}
        status={page.filters.status}
        onStatus={page.setFilter("status")}
        idPrefix="mgr-status"
        label="Manager status"
      >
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
      </StatusTabs>
    </section>
  );
}

const CRUMBS = [{ label: "People" }, { label: "Managers" }];

export default function ManagersPage() {
  const page = useManagersPage();
  const [importing, setImporting] = useState(false);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader
          title="Managers"
          sub="Company managers and the field teams they lead"
          crumbs={CRUMBS}
        >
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
        <StatStrip
          label="Manager summary"
          items={managerStrip(managerCounts(page.managers.items), page.managers.items)}
        />
        <ManagerList page={page} />
        <ManagerDialogs page={page} />
      </div>
    </div>
  );
}
