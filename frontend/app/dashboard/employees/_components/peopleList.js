import {
  EXPIRED, PEOPLE_STATUS_OPTIONS, inviteState, matchesStatus,
} from "@/components/invites/inviteStatus";

// Shared by the Employees and Managers lists ("_components" is private: no route).

// Tabs that always show; the rarer invite states only appear while someone is in them
// (or while their tab is the chosen one, so it never disappears under the cursor).
const ALWAYS = ["All", "Active", "Invited", "Inactive"];

// Status tabs with counts. rows: the list after the search and company filters, so a tab's
// count is what the list shows when it is chosen.
export function statusTabs(rows, active) {
  const everyone = { key: "All", label: "Everyone", count: rows.length };
  const states = PEOPLE_STATUS_OPTIONS.map((o) => ({
    key: o.value,
    label: o.label,
    count: rows.filter((r) => matchesStatus(r, o.value)).length,
  }));
  return [everyone, ...states]
    .filter((tab) => ALWAYS.includes(tab.key) || tab.count > 0 || tab.key === active);
}

// Invites whose link lapsed: shown as a note under "Open invites".
export function expiredInvites(rows) {
  return rows.filter((r) => inviteState(r) === EXPIRED).length;
}

// The note under "Open invites": how many lapsed, else that they wait to be accepted.
export function inviteNote(rows) {
  const expired = expiredInvites(rows);
  return expired > 0 ? `${expired} expired` : "Waiting to accept";
}
