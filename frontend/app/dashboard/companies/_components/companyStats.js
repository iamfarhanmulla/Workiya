// The numbers above the Companies list, all worked out from GET /companies rows.
import { userCount, viewCounts } from "./companyForm";

const REASONS = Object.freeze({
  NO_ADMIN: "no admin",
  INVITE_EXPIRED: "invite expired",
  QUIET: "quiet",
  NEAR_LIMIT: "near limit",
});

const sameMonth = (iso, now) => {
  if (!iso) return false;
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
};

// "no admin · invite expired": each kind of problem once, in the order first seen.
export function attentionReasons(companies) {
  const types = new Set(companies.flatMap((c) => (c.Attention || []).map((a) => a.type)));
  return [...types].map((type) => REASONS[type] || type.toLowerCase()).join(" · ");
}

// Items for StatStrip. TotalUsers may arrive as text from the database, so it is turned into
// a number before adding up.
export function companyStrip(companies, now = new Date()) {
  const counts = viewCounts(companies);
  const added = companies.filter((c) => sameMonth(c.CreatedAtUtc, now)).length;
  const people = companies.reduce((sum, c) => sum + (Number(userCount(c)) || 0), 0);
  const active = companies.reduce((sum, c) => sum + (Number(c.SeatCount) || 0), 0);
  return [
    {
      label: "Companies",
      value: counts.all,
      icon: "apartment",
      tone: "acc",
      note: added > 0 ? `${added} new this month` : "",
      noteTone: "up",
    },
    {
      label: "Active",
      value: counts.active,
      icon: "check_circle",
      tone: "gr",
      note: `${counts.inactive} inactive`,
    },
    {
      label: "People on WorKiya",
      value: people,
      icon: "group",
      tone: "gr",
      note: `${active} active`,
    },
    {
      label: "Need attention",
      value: counts.attention,
      icon: "warning",
      tone: "gr",
      note: attentionReasons(companies),
      noteTone: "down",
    },
  ];
}
