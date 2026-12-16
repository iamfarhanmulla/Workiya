"use client";

import { useState } from "react";
import { ToastContainer } from "@/components/Toast";
import Dropdown from "@/components/Dropdown";
import Icon from "@/components/Icon";
import InviteModal from "@/components/invites/InviteModal";
import ImportModal from "@/components/import/ImportModal";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useHasModule } from "@/hooks/useHasModule";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ListBody } from "@/components/DataStates";
import ListToolbar from "@/components/ListToolbar";
import PageHeader from "@/components/PageHeader";
import Paged from "@/components/Paged";
import Tabs, { tabPanelProps } from "@/components/Tabs";
import UserFormModal from "./_components/UserFormModal";
import UserStats from "./_components/UserStats";
import UsersTable from "./_components/UsersTable";
import useUsersPage from "./_components/useUsersPage";
import { USER_VIEWS, userViewCounts } from "./_components/userForm";

const TABS_ID = "users-view";
const CRUMBS = [{ label: "People" }, { label: "Users" }];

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
      ]}
    />
  );
}

// Everyone / Active / Invited / Temporary password / Inactive, each with its count.
function StatusTabs({ page }) {
  const counts = userViewCounts(page.users.items);
  return (
    <Tabs
      label="Show users"
      idPrefix={TABS_ID}
      active={page.filters.status}
      onChange={page.setFilter("status")}
      items={USER_VIEWS.map((v) => ({ key: v.value, label: v.label, count: counts[v.value] }))}
    />
  );
}

function UserResults({ page, sub }) {
  const actions = {
    onEdit: page.openEdit,
    onDelete: page.askDelete,
    onResend: page.invites.resend,
    onCancelInvite: page.invites.askCancel,
  };
  return (
    <section className="wk-card wk-results wk-co-list" aria-labelledby="users-list-title">
      <div className="wk-card-hd wk-co-list-hd">
        <div>
          <h2 className="wk-card-title" id="users-list-title">Team members</h2>
          <p className="wk-card-sub">{sub}</p>
        </div>
        <UserFilters page={page} />
      </div>
      <StatusTabs page={page} />
      <div {...tabPanelProps(TABS_ID, page.filters.status)}>
        <ListBody
          list={page.users}
          plural="users"
          shown={page.shown.length}
          emptyTitle="No users match your search"
          emptyText="Try another name, company, role or tab."
        >
          <Paged items={page.shown}>
            {(rows) => <UsersTable users={rows} actions={actions} />}
          </Paged>
        </ListBody>
      </div>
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
          <Icon name="upload_file" />
          Import
        </button>
      )}
      <Dropdown
        align="end"
        triggerClassName="wk-btn wk-btn--secondary"
        triggerContent={(
          <>
            <Icon name="forward_to_inbox" />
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
        <Icon name="person_add" />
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
  const sub = me?.roleCode === "SUPER_ADMIN"
    ? "Everyone on WorKiya, in every company" : "Everyone who can sign in to your company";
  return (
    <div className="wk-app">
      <div className="wk-main">
        <ToastContainer toasts={page.toasts} />
        <PageHeader title="Users" crumbs={CRUMBS}>
          <HeaderActions
            page={page}
            onImport={() => setImporting(true)}
            onInvite={(role) => {
              setInviteRole(role);
              page.invites.openInvite();
            }}
          />
        </PageHeader>
        {!page.users.loading && !page.users.error && <UserStats users={page.users.items} />}
        <UserResults page={page} sub={sub} />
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
