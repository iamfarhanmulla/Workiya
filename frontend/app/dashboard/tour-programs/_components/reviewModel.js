// The reviewer's Monthly plans list: tabs, filters -> API query, which rows can be approved
// together, and the texts the KPI tiles, the table and the CSV share. Only numbers the API sent.
import { fmtDay } from "@/lib/workDays";
import { TOUR_STATUS } from "@/lib/tourPrograms";

export const PAGE_SIZE = 15;

export const TABS = Object.freeze([
  { key: "ALL", label: "All" },
  { key: "SUBMITTED", label: "Sent for approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "SENT_BACK", label: "Sent back" },
  { key: "DRAFT", label: "Draft" },
  { key: "NOT_STARTED", label: "Not started" },
]);

export const NO_FILTERS = Object.freeze({
  search: "", branchId: "", designationId: "", onlyWarnings: false,
});

// month + tab + filters + page -> GET /tour-programs params (empty filters left out).
export function toQuery(month, tab, filters, page, pageSize = PAGE_SIZE) {
  const params = {
    month, tab, page, pageSize,
  };
  if (filters.search?.trim()) params.search = filters.search.trim();
  if (filters.branchId) params.branchId = filters.branchId;
  if (filters.designationId) params.designationId = filters.designationId;
  if (filters.onlyWarnings) params.onlyWarnings = true;
  return params;
}

// A status as the reviewer reads it ("Sent for approval" rather than "Waiting for review").
export function statusMeta(status) {
  const meta = TOUR_STATUS[status] || { label: status, tone: "neutral" };
  return status === "SUBMITTED" ? { ...meta, label: "Sent for approval" } : meta;
}

// A row that can be ticked for "Approve selected": sent, and this person may review it.
export const canPick = (item) => Boolean(item.id && item.status === "SUBMITTED" && item.canReview);

// The rows "Approve selected" starts with: sent plans without any warning.
export function preselectIds(items = []) {
  return items.filter((i) => canPick(i) && i.warningCount === 0).map((i) => i.id);
}

// What the row's button does: open the review, remind the person, or just view the plan.
export function rowAction(item) {
  if (item.id && item.status === "SUBMITTED" && item.canReview) return "REVIEW";
  if (item.canRemind) return "REMIND";
  return item.id ? "VIEW" : null;
}

// "8 days left", "1 day left", "due today", "3 days late"; "" when unknown.
export function dueText(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return "";
  if (daysLeft > 1) return `${daysLeft} days left`;
  if (daysLeft === 1) return "1 day left";
  if (daysLeft === 0) return "due today";
  return daysLeft === -1 ? "1 day late" : `${-daysLeft} days late`;
}

// "due in 8 days", "due in 1 day", "due today", "3 days late"; "" when unknown.
export function dueIn(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return "";
  if (daysLeft > 0) return `due in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;
  return dueText(daysLeft);
}

// "Rohit Kapoor, Sneha Saxena" or "A, B, C +2 more".
export function namesText(names = [], max = 3) {
  const shown = names.slice(0, max).join(", ");
  return names.length > max ? `${shown} +${names.length - max} more` : shown;
}

const plural = (n, one, many) => (n === 1 ? one : many);

// The four KPI tiles from the API's kpis and daysLeft.
export function kpiTiles(k = {}, daysLeft = null) {
  const sentBack = k.sentBackNames || [];
  return [
    {
      key: "sent",
      icon: "send",
      label: "Sent for approval",
      value: k.submitted ?? 0,
      note: k.submitted ? `${k.submittedNoWarnings ?? 0} ${plural(
        k.submittedNoWarnings,
        "has",
        "have",
      )} no warnings` : "nothing waiting",
    },
    {
      key: "approved",
      icon: "check_circle",
      iconTone: "ok",
      label: "Approved",
      value: k.approved ?? 0,
      note: namesText(k.approvedNames) || "none yet",
    },
    {
      key: "back",
      icon: "undo",
      label: "Sent back",
      value: k.sentBack ?? 0,
      tone: k.sentBack ? "danger" : undefined,
      note: sentBack.length
        ? `${namesText(sentBack)} ${plural(sentBack.length, "is", "are")} fixing it` : "none",
    },
    {
      key: "notSent",
      icon: "hourglass_top",
      label: "Not sent yet",
      value: k.notSent ?? 0,
      tone: k.notSent ? "warning" : undefined,
      note: [`${k.drafts ?? 0} ${plural(k.drafts, "draft", "drafts")}`,
        `${k.notStarted ?? 0} not started`, dueIn(daysLeft)]
        .filter(Boolean).join(" · "),
    },
  ];
}

// "January 2027 · 9 people report to you · due by Fri, 25 Dec (8 days left)".
export function subLine(data, monthName, isManager) {
  if (!data) return monthName;
  const people = isManager
    ? `${data.teamSize} ${plural(data.teamSize, "person reports", "people report")} to you`
    : `${data.teamSize} ${plural(data.teamSize, "person", "people")}`;
  const left = dueText(data.daysLeft);
  const due = data.deadline
    ? `due by ${fmtDay(data.deadline, true)}${left ? ` (${left})` : ""}` : null;
  return [monthName, people, due].filter(Boolean).join(" · ");
}

// "approved 15 Dec" / "sent back 16 Dec" under the sent time, or null.
export function reviewedLine(item) {
  if (!item.reviewedAt) return null;
  const day = fmtDay(item.reviewedAt.slice(0, 10));
  if (item.status === "APPROVED") return `approved ${day}`;
  if (item.status === "SENT_BACK") return `sent back ${day}`;
  return null;
}

// Columns of the CSV export (the current filter, every page).
export const CSV_COLUMNS = Object.freeze([
  { label: "Person", value: (i) => i.user?.name },
  { label: "Designation", value: (i) => i.user?.designation },
  { label: "HQ", value: (i) => i.user?.branch },
  { label: "Status", value: (i) => statusMeta(i.status).label },
  { label: "Days planned", value: (i) => i.plannedDays },
  { label: "Working days", value: (i) => i.workingDays },
  { label: "Field days", value: (i) => i.fieldDays },
  { label: "Planned visits", value: (i) => i.plannedVisits },
  { label: "Coverage %", value: (i) => i.coveragePct },
  { label: "Warnings", value: (i) => i.warningCount },
  { label: "Sent at", value: (i) => i.submittedAt },
  { label: "Sent late", value: (i) => (i.sentLate ? "Yes" : "") },
  { label: "Reviewed at", value: (i) => i.reviewedAt },
]);

// [{ user, dates: [] }] from own.teamJointDays ([{ date, user }]), in first-date order.
export function jointByPerson(days = []) {
  const byUser = new Map();
  [...days].sort((a, b) => a.date.localeCompare(b.date)).forEach(({ date, user }) => {
    const entry = byUser.get(user.id) || { user, dates: [] };
    entry.dates.push(date);
    byUser.set(user.id, entry);
  });
  return [...byUser.values()];
}
