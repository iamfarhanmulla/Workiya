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
import TeamScopeNote from "@/components/people/TeamScopeNote";
import EmployeeFormModal from "./_components/EmployeeFormModal";
import EmployeeViewModal from "./_components/EmployeeViewModal";
import EmployeesTable from "./_components/EmployeesTable";
import useEmployeesPage from "./_components/useEmployeesPage";
import { employeeCounts } from "./_components/employeeForm";

const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN"];

function EmployeeStats({ employees }) {
  const c = employeeCounts(employees);
  const tiles = [
    ["group", "Total employees", c.total, "All employees"],
    ["check_circle", "Active", c.active, "Signed in and working"],
    ["mark_email_unread", "Invited", c.invited, "Waiting to accept"],
    ["cancel", "Inactive", c.inactive, "Deactivated"],
  ];
  return (
    <div className="wk-kpis">
      {tiles.map(([icon, label, value, foot]) => (
        <StatTile key={label} icon={icon} label={label} value={value.toLocaleString()}>
          <span className="wk-stat-foot">{foot}</span>
        </StatTile>
      ))}
    </div>
  );
}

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
  const statusFilter = {
    key: "status",
    label: "Status filter",
    allLabel: "All statuses",
    value: filters.status,
    onChange: setFilter("status"),
    options: PEOPLE_STATUS_OPTIONS,
  };
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search employees"
      placeholder="Name or email…"
      filters={[companyFilter, statusFilter]}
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
        <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
        Refresh
      </button>
      {isAdmin && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={page.openAdd}>
          <span className="material-symbols-outlined" aria-hidden="true">key</span>
          Add with password
        </button>
      )}
      {isAdmin && canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <span className="material-symbols-outlined" aria-hidden="true">upload_file</span>
          Import from Excel
        </button>
      )}
      <button type="button" className="wk-btn wk-btn--primary" onClick={page.invites.openInvite}>
        <span className="material-symbols-outlined" aria-hidden="true">forward_to_inbox</span>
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

export default function EmployeesPage() {
  const page = useEmployeesPage();
  const [importing, setImporting] = useState(false);
  const actions = {
    user: page.user,
    onView: page.openView,
    onEdit: page.openEdit,
    onToggle: page.toggleActive,
    onDelete: page.askDelete,
    onResend: page.invites.resend,
    onCancelInvite: page.invites.askCancel,
  };
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader title="Employees" sub="Manage field employees and their assignments">
          <HeaderActions page={page} onImport={() => setImporting(true)} />
        </PageHeader>
        <TeamScopeNote />
        <ImportParts page={page} importing={importing} onClose={() => setImporting(false)} />
        <EmployeeStats employees={page.employees.items} />
        <section className="wk-card wk-results" aria-label="Employees">
          <EmployeeFilters page={page} />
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
        </section>
        <EmployeeDialogs page={page} />
      </div>
    </div>
  );
}
