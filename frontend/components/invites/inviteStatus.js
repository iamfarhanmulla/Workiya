// Invite state of a people-list row (Employees / Managers). The API sends InviteStatus:
// "NotSent" before any email went out, "Invited" while the newest link works, "Expired" after
// it lapses, null once accepted (or never invited).

const DAY_MS = 24 * 60 * 60 * 1000;

export const INVITED = "Invited";
export const EXPIRED = "Expired";
export const NOT_SENT = "NotSent";
const STATES = [INVITED, EXPIRED, NOT_SENT];

export function inviteState(row) {
  return STATES.includes(row?.InviteStatus) ? row.InviteStatus : null;
}

// Signed up with a temporary password from an admin and not replaced it yet.
export function hasTemporaryPassword(row) {
  return !inviteState(row) && Boolean(row?.MustChangePassword) && Boolean(row?.IsActive);
}

export function isPendingInvite(row) {
  return inviteState(row) !== null;
}

// Whole days until the link lapses, at least 1 while it still works.
export function daysLeft(expiresAt, now = Date.now()) {
  const ms = new Date(expiresAt).getTime() - now;
  return Number.isFinite(ms) ? Math.max(1, Math.ceil(ms / DAY_MS)) : null;
}

export function inviteLabel(row, now = Date.now()) {
  const state = inviteState(row);
  if (state === EXPIRED) return "Invite expired";
  if (state === NOT_SENT) return "Not sent yet";
  if (state !== INVITED) return "";
  const days = daysLeft(row.InviteExpiresAt, now);
  if (days === null) return "Invited";
  return `Invited · ${days} ${days === 1 ? "day" : "days"} left`;
}

// Status filter values shared by both lists: account state or invite state.
const STATUS_LABELS = { [EXPIRED]: "Invite expired", [NOT_SENT]: "Not sent yet" };
export const PEOPLE_STATUS_OPTIONS = ["Active", INVITED, NOT_SENT, EXPIRED, "Inactive"]
  .map((s) => ({ value: s, label: STATUS_LABELS[s] || s }));

export function matchesStatus(row, status) {
  if (status === "All") return true;
  const state = inviteState(row);
  if (STATES.includes(status)) return state === status;
  if (state) return false;
  return status === "Active" ? Boolean(row.IsActive) : !row.IsActive;
}

// Counts for the stat tiles: pending invites are not "active" yet.
export function peopleCounts(rows) {
  const accepted = rows.filter((r) => !isPendingInvite(r));
  return {
    total: rows.length,
    active: accepted.filter((r) => r.IsActive).length,
    inactive: accepted.filter((r) => !r.IsActive).length,
    invited: rows.length - accepted.length,
    notSent: rows.filter((r) => inviteState(r) === NOT_SENT).length,
  };
}

// Who may resend or cancel this row's invite: admins any; a manager only their own team's.
export function canManageInvite(user, row) {
  if (!user || !isPendingInvite(row)) return false;
  if (user.roleCode === "SUPER_ADMIN" || user.roleCode === "ADMIN") return true;
  return user.roleCode === "MANAGER" && Number(row.ManagerId) === Number(user.id);
}
