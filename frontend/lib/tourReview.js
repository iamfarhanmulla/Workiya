// Tour programs (monthly plans) for reviewers and admins: the team list, bulk approve,
// reminders, change requests and the company's rules. Each API call returns the response's
// data. A Super Admin names the company: as a query parameter on reads, in the body on writes.
import { api } from "@/lib/apiClient";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/tourPrograms";

const unwrap = (res) => res.data.data;
const withCompany = (params = {}, companyId = null) => (
  companyId ? { ...params, companyId } : params
);

// Reviewer list: GET /tour-programs?month&tab&branchId&designationId&search&onlyWarnings&page...
export const listTourPrograms = async (params, companyId = null) => unwrap(
  await api.get("/tour-programs", { params: withCompany(params, companyId) }),
);
export const approveTourPrograms = async (ids, companyId = null) => unwrap(
  await api.post("/tour-programs/approve", withCompany({ ids }, companyId)),
);
export const remindTourPrograms = async (month, userIds, companyId = null) => unwrap(
  await api.post("/tour-programs/remind", withCompany({ month, userIds }, companyId)),
);

// Change requests on approved plans: params { month, status: 'PENDING' | 'ALL' }.
export const listChangeRequests = async (params, companyId = null) => unwrap(
  await api.get("/tour-programs/change-requests", { params: withCompany(params, companyId) }),
);
// body: { decision: 'APPROVE' | 'DECLINE', note? }.
export const decideChangeRequest = async (id, body, companyId = null) => unwrap(
  await api.post(`/tour-programs/change-requests/${id}/decide`, withCompany(body, companyId)),
);

// Rules (Settings): { rules, categories, activityTypes }.
export const getTourRules = async (companyId = null) => unwrap(
  await api.get("/tour-program-rules", { params: withCompany({}, companyId) }),
);
export const saveTourRules = async (rules, companyId = null) => unwrap(
  await api.put("/tour-program-rules", withCompany({ rules }, companyId)),
);

// The code defaults a company without its own rules uses (SPEC "Rules").
export const DEFAULT_TOUR_RULES = Object.freeze({
  approvalRequired: true,
  sendByDay: 25,
  changeMode: "WITH_APPROVAL",
  createPlannedVisits: true,
  jointOnManagerPlan: true,
  autoFillMaxAreas: 2,
  maxVisitsPerDay: 12,
  minVisitsPerDay: 8,
  minFieldDays: 18,
  minCoveragePct: 90,
  topCategoryIds: Object.freeze([]),
  flagOffPlan: true,
  farAreaKm: 15,
  activityTypeId: null,
});

// A word inside a sentence: "Monthly plan" -> "monthly plan"; an acronym ("TP") stays.
export function inSentence(text = "") {
  return text === text.toUpperCase() ? text : text.toLowerCase();
}

// The month a reviewer starts on: next month (plans are made ahead).
export function defaultReviewMonth(today = new Date()) {
  return shiftMonth(currentMonth(today), 1);
}

// Month choices for the reviewer, newest first: the two plannable months ahead, this month and
// the six before it ([{ value: 'YYYY-MM', label }]).
export function reviewMonthOptions(today = new Date(), ahead = 2, back = 6) {
  const now = currentMonth(today);
  return Array.from({ length: ahead + back + 1 }, (_, i) => {
    const value = shiftMonth(now, ahead - i);
    return { value, label: monthLabel(value) };
  });
}
