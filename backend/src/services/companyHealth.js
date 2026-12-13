// What needs the Super Admin's attention in a company (the dashboard's list and the
// Companies page's "Needs attention" chip both read this). row: a company.repository list()
// row. Only active companies need attention.
const QUIET_DAYS = 14;
const NEAR_LIMIT_SHARE = 0.9;
const DAY_MS = 24 * 60 * 60 * 1000;

const daysSince = (when, now) => Math.floor((now - new Date(when)) / DAY_MS);

// [{ type, ... }]: NO_ADMIN, INVITE_EXPIRED (adminUserId to resend to), QUIET (nobody signed
// in for 14+ days; days: since the last sign-in, null when never), NEAR_LIMIT (90% of the
// plan's users).
function attentionOf(row, now = new Date()) {
  if (!row.IsActive) return [];
  const items = [];
  if (row.AdminState === "NONE") items.push({ type: "NO_ADMIN" });
  if (row.AdminState === "EXPIRED") {
    items.push({ type: "INVITE_EXPIRED", adminUserId: row.AdminUserId ?? null });
  }
  const oldEnough = !row.CreatedAtUtc || daysSince(row.CreatedAtUtc, now) >= QUIET_DAYS;
  const quietFor = row.LastSignInAt ? daysSince(row.LastSignInAt, now) : null;
  if (oldEnough && (quietFor === null || quietFor >= QUIET_DAYS)) {
    items.push({ type: "QUIET", days: quietFor });
  }
  const limit = row.UserLimit;
  if (limit && row.SeatCount >= Math.ceil(limit * NEAR_LIMIT_SHARE)) {
    items.push({ type: "NEAR_LIMIT", seats: row.SeatCount, limit });
  }
  return items;
}

// The one status the lists show: INACTIVE, NO_ADMIN, INVITE_EXPIRED, INVITED (the admin has
// not accepted yet) or ACTIVE.
function statusOf(row) {
  if (!row.IsActive) return "INACTIVE";
  if (row.AdminState === "NONE") return "NO_ADMIN";
  if (row.AdminState === "EXPIRED") return "INVITE_EXPIRED";
  if (row.AdminState === "PENDING") return "INVITED";
  return "ACTIVE";
}

module.exports = {
  attentionOf, statusOf, QUIET_DAYS, NEAR_LIMIT_SHARE,
};
