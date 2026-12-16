"use client";

import { useState } from "react";
import { ToastContainer } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import Icon from "@/components/Icon";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import StatStrip from "@/components/StatStrip";
import { useHasModule } from "@/hooks/useHasModule";
import Paged from "@/components/Paged";
import InviteModal from "@/components/invites/InviteModal";
import { peopleCounts } from "@/components/invites/inviteStatus";
import ImportModal from "@/components/import/ImportModal";
import NotSentBanner from "@/components/import/NotSentBanner";
import TeamScopeNote from "@/components/people/TeamScopeNote";
import EmployeeFormModal from "./_components/EmployeeFormModal";
import EmployeeViewModal from "./_components/EmployeeViewModal";
import EmployeesTable from "./_components/EmployeesTable";
import useEmployeesPage from "./_components/useEmployeesPage";
import { employeeCounts, employeeStrip } from "./_components/employeeForm";
import { ListHead, StatusTabs } from "./_components/PeopleListParts";

const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN"];

function EmployeeFilters({ page }) {
  const { filters, setFilter } = page;
  const companyFilter = {
    key: "company",
    label: "Company filter",
    allLabel: "All companies",
    value: filters.company,
    onChange: setFilter("company"),
    options: page.companies.map((c) => ({ value: String(c.Id), label: c.Name })),
  };
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search employees"
      placeholder="Name or email…"
      filters={[companyFilter]}
    />
  );
}

// Admins add with a temporary password (backup) or invite; managers invite into their team.
function HeaderActions({ page, onImport }) {
  const isAdmin = ADMIN_ROLES.includes(page.user?.roleCode);
  const canImport = useHasModule()("EXCEL_IMPORT");
  return (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={page.employees.reload}>
        <Icon name="refresh" />
        Refresh
      </button>
      {isAdmin && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={page.openAdd}>
          <Icon name="key" />
          Add with password
        </button>
      )}
      {isAdmin && canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <Icon name="upload_file" />
          Import from Excel
        </button>
      )}
      <button type="button" className="wk-btn wk-btn--primary" onClick={page.invites.openInvite}>
        <Icon name="forward_to_inbox" />
        Invite employee
      </button>
    </>
  );
}

function EmployeeDialogs({ page }) {
  const { invites } = page;
  return (
    <>
      {page.dialog && (
        <EmployeeFormModal
          employee={page.dialog.employee}
          companies={page.companies}
          onClose={page.closeDialog}
          onSaved={page.saved}
          showToast={page.showToast}
        />
      )}
      {invites.inviting && (
        <InviteModal
          inviteRole="EMPLOYEE"
          user={page.user}
          companies={page.companies}
          onClose={invites.closeInvite}
          onSent={invites.sent}
          showToast={page.showToast}
        />
      )}
      {page.viewTarget && (
        <EmployeeViewModal
          employee={page.viewTarget}
          onClose={page.closeView}
          onEdit={page.openEdit}
        />
      )}
      <ConfirmModal
        open={!!page.deleteTarget}
        title="Delete employee?"
        message="This will permanently remove this employee. This action cannot be undone."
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

// Admins only: "Import from Excel" and sending invites that were saved without an email.
function ImportParts({ page, importing, onClose }) {
  if (!ADMIN_ROLES.includes(page.user?.roleCode)) return null;
  return (
    <>
      <NotSentBanner
        count={peopleCounts(page.employees.items).notSent}
        onDone={page.employees.reload}
        showToast={page.showToast}
      />
      {importing && (
        <ImportModal
          user={page.user}
          companies={page.companies}
          onClose={onClose}
          onFinished={page.employees.reload}
        />
      )}
    </>
  );
}

function EmployeeList({ page, actions, isManager }) {
  return (
    <section className="wk-card wk-results" aria-label="Employees">
      <ListHead
        title={isManager ? "Your team" : "Employee list"}
        sub={isManager ? "Everyone who reports to you" : "Field employees who can sign in"}
      >
        <EmployeeFilters page={page} />
      </ListHead>
      <StatusTabs
        rows={page.searched}
        status={page.filters.status}
        onStatus={page.setFilter("status")}
        idPrefix="emp-status"
        label="Employee status"
      >
        <ListBody
          list={page.employees}
          plural="employees"
          shown={page.shown.length}
          emptyTitle="No employees match your search"
          emptyText="Try another name, email or status."
        >
          <Paged items={page.shown}>
            {(rows) => <EmployeesTable employees={rows} actions={actions} />}
          </Paged>
        </ListBody>
      </StatusTabs>
    </section>
  );
}

export default function EmployeesPage() {
  const page = useEmployeesPage();
  const [importing, setImporting] = useState(false);
  const isManager = page.user?.roleCode === "MANAGER";
  const actions = {
    user: page.user,
    onView: page.openView,
    onEdit: page.openEdit,
    onToggle: page.toggleActive,
    onDelete: page.askDelete,
    onResend: page.invites.resend,
    onCancelInvite: page.invites.askCancel,
  };
  const crumbs = [{ label: isManager ? "Team" : "People" }, { label: "Employees" }];
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader
          title="Employees"
          sub="Manage field employees and their assignments"
          crumbs={crumbs}
        >
          <HeaderActions page={page} onImport={() => setImporting(true)} />
        </PageHeader>
        <TeamScopeNote />
        <ImportParts page={page} importing={importing} onClose={() => setImporting(false)} />
        <StatStrip
          label="Employee summary"
          items={employeeStrip(employeeCounts(page.employees.items), page.employees.items)}
        />
        <EmployeeList page={page} actions={actions} isManager={isManager} />
        <EmployeeDialogs page={page} />
      </div>
    </div>
  );
}
