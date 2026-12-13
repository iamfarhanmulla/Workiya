"use client";

import { useState } from "react";
import { ToastContainer } from "@/components/Toast";
import Dropdown from "@/components/Dropdown";
import InviteModal from "@/components/invites/InviteModal";
import ImportModal from "@/components/import/ImportModal";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useHasModule } from "@/hooks/useHasModule";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import StatTile from "@/components/StatTile";
import Paged from "@/components/Paged";
import UserFormModal from "./_components/UserFormModal";
import UsersTable from "./_components/UsersTable";
import useUsersPage from "./_components/useUsersPage";
import { STATUS_OPTIONS, userCounts } from "./_components/userForm";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function UserStats({ users }) {
  const c = userCounts(users);
  const tiles = [
    ["group", "All users", c.total, `in ${plural(c.companies, "company", "companies")}`],
    ["supervisor_account", "Admins & managers", c.admins + c.managers,
      `${plural(c.admins, "admin", "admins")} · ${plural(c.managers, "manager", "managers")}`],
    ["schedule_send", "Waiting to join", c.waiting, c.expired > 0
      ? `invited, no password yet · ${c.expired} expired` : "invited, no password yet"],
    ["key", "Temporary password", c.tempPassword, "must change it at sign-in"],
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

function UserFilters({ page }) {
  const { filters, setFilter } = page;
  const toOptions = (rows) => rows.map((r) => ({ value: String(r.Id), label: r.Name }));
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search users"
      placeholder="Name, email or phone…"
      filters={[
        {
          key: "company",
          label: "Company filter",
          allLabel: "All companies",
          value: filters.company,
          onChange: setFilter("company"),
          options: toOptions(page.companies),
        },
        {
          key: "role",
          label: "Role filter",
          allLabel: "All roles",
          value: filters.role,
          onChange: setFilter("role"),
          options: page.roles.map((r) => ({ value: r.Name, label: r.Name })),
        },
        {
          key: "status",
          label: "Status filter",
          allLabel: "Any status",
          value: filters.status,
          onChange: setFilter("status"),
          options: STATUS_OPTIONS,
        },
      ]}
    />
  );
}

function UserResults({ page }) {
  const actions = {
    onEdit: page.openEdit,
    onDelete: page.askDelete,
    onResend: page.invites.resend,
    onCancelInvite: page.invites.askCancel,
  };
  return (
    <section className="wk-card wk-results" aria-label="Users">
      <UserFilters page={page} />
      <ListBody
        list={page.users}
        plural="users"
        shown={page.shown.length}
        emptyTitle="No users match your search"
        emptyText="Try another name, company, role or status."
      >
        <Paged items={page.shown}>
          {(rows) => <UsersTable users={rows} actions={actions} />}
        </Paged>
      </ListBody>
    </section>
  );
}

const INVITE_CHOICES = Object.freeze([
  ["MANAGER", "Invite manager"],
  ["EMPLOYEE", "Invite employee"],
]);

// Import, Invite (manager or employee) and Add user.
function HeaderActions({ page, onImport, onInvite }) {
  const canImport = useHasModule()("EXCEL_IMPORT");
  return (
    <>
      {canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <span className="material-symbols-outlined" aria-hidden="true">upload_file</span>
          Import
        </button>
      )}
      <Dropdown
        align="end"
        triggerClassName="wk-btn wk-btn--secondary"
        triggerContent={(
          <>
            <span className="material-symbols-outlined" aria-hidden="true">forward_to_inbox</span>
            Invite
          </>
        )}
      >
        {(close) => INVITE_CHOICES.map(([role, label]) => (
          <button
            key={role}
            type="button"
            className="wk-menu-item"
            onClick={() => {
              close();
              onInvite(role);
            }}
          >
            {label}
          </button>
        ))}
      </Dropdown>
      <button type="button" className="wk-btn wk-btn--primary" onClick={page.openAdd}>
        <span className="material-symbols-outlined" aria-hidden="true">person_add</span>
        Add user
      </button>
    </>
  );
}

// Invite and Import dialogs; both reload the list when they finish.
function JoinDialogs({
  page, me, inviteRole, importing, onCloseImport,
}) {
  return (
    <>
      {page.invites.inviting && inviteRole && (
        <InviteModal
          inviteRole={inviteRole}
          user={me}
          companies={page.companies}
          onClose={page.invites.closeInvite}
          onSent={page.invites.sent}
          showToast={page.showToast}
        />
      )}
      {importing && (
        <ImportModal
          user={me}
          companies={page.companies}
          onClose={onCloseImport}
          onFinished={page.users.reload}
        />
      )}
    </>
  );
}

// Delete a user, cancel an invite.
function UserConfirms({ page }) {
  return (
    <>
      <ConfirmModal
        open={!!page.deleteTarget}
        title="Delete user?"
        message="This will permanently remove this user. This action cannot be undone."
        onConfirm={page.confirmDelete}
        onCancel={page.cancelDelete}
      />
      <ConfirmModal
        open={!!page.invites.cancelTarget}
        title="Cancel this invite?"
        message="The link in their email will stop working. You can invite them again later."
        onConfirm={page.invites.confirmCancel}
        onCancel={page.invites.dismissCancel}
        confirmLabel="Yes, cancel invite"
        confirmIcon="cancel_schedule_send"
      />
    </>
  );
}

export default function UsersPage() {
  const page = useUsersPage();
  const me = useCurrentUser();
  const [inviteRole, setInviteRole] = useState(null);
  const [importing, setImporting] = useState(false);
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader
          title="Users"
          sub={me?.roleCode === "SUPER_ADMIN"
            ? "Everyone on WorKiya, in every company" : "Everyone who can sign in to your company"}
        >
          <HeaderActions
            page={page}
            onImport={() => setImporting(true)}
            onInvite={(role) => {
              setInviteRole(role);
              page.invites.openInvite();
            }}
          />
        </PageHeader>
        <UserStats users={page.users.items} />
        <UserResults page={page} />
        <JoinDialogs
          page={page}
          me={me}
          inviteRole={inviteRole}
          importing={importing}
          onCloseImport={() => setImporting(false)}
        />
        {page.dialog && (
          <UserFormModal
            user={page.dialog.user}
            roles={page.roles}
            companies={page.companies}
            onClose={page.closeDialog}
            onSaved={page.saved}
            showToast={page.showToast}
          />
        )}
        <UserConfirms page={page} />
      </div>
    </div>
  );
}
