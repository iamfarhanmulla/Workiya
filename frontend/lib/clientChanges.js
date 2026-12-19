// Client changes with approval: employees ask to add, change or remove a client; their manager
// (or an admin) decides. Each API call returns the response's data. A Super Admin names the
// company: as a query parameter on reads, in the body on writes.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;
const withCompany = (params = {}, companyId = null) => (
  companyId ? { ...params, companyId } : params
);

export const getClientChangeRules = async (companyId = null) => unwrap(
  await api.get("/client-changes/rules", { params: withCompany({}, companyId) }),
);
export const saveClientChangeRules = async (rules, companyId = null) => unwrap(
  await api.put("/client-changes/rules", withCompany({ rules }, companyId)),
);
// body: { name, phoneNumber, areaId, clientTypeId, excludeAccountId? } -> { candidates }.
export const checkDuplicates = async (body) => unwrap(
  await api.post("/client-changes/check-duplicates", body),
);
export const listMyRequests = async (params) => unwrap(
  await api.get("/client-changes/mine", { params }),
);
export const countPending = async (companyId = null) => unwrap(
  await api.get("/client-changes/count", { params: withCompany({}, companyId) }),
);
export const listClientChanges = async (params, companyId = null) => unwrap(
  await api.get("/client-changes", { params: withCompany(params, companyId) }),
);
export const approveRequests = async (ids, companyId = null) => unwrap(
  await api.post("/client-changes/approve", withCompany({ ids }, companyId)),
);
// body: { type, accountId?, fields?, reason?, removalReason?, duplicateOfAccountId?, source?,
// visitNow? } -> { request, activityId }.
export const askClientChange = async (body) => unwrap(await api.post("/client-changes", body));
export const getClientChange = async (id, companyId = null) => unwrap(
  await api.get(`/client-changes/${id}`, { params: withCompany({}, companyId) }),
);
export const withdrawRequest = async (id) => unwrap(
  await api.post(`/client-changes/${id}/withdraw`),
);
// body: { decision: APPROVE | REJECT | MERGE, fields?, edits?, mergeIntoAccountId?,
// applyToExisting?, note? }.
export const decideRequest = async (id, body, companyId = null) => unwrap(
  await api.post(`/client-changes/${id}/decide`, withCompany(body, companyId)),
);
// "Add a visit" to one of the person's own clients today -> { activityId, accountId }.
export const addVisit = async (accountId) => unwrap(
  await api.post("/days/visits", { accountId }),
);

export const DUPLICATE_REASON = "Duplicate";
export const NEEDS_APPROVAL = "CHANGE_NEEDS_APPROVAL";
// Sent after a decision so the menu's pending count reloads.
export const CHANGED_EVENT = "wk-client-changes";

export const announceChange = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED_EVENT));
};

export const DEFAULT_CLIENT_CHANGE_RULES = Object.freeze({
  enabled: true,
  allowAdd: true,
  allowEdit: true,
  allowRemove: true,
  approver: "MANAGER",
  managerChangesNeedApproval: false,
  duplicateCheck: true,
  removalReasons: Object.freeze([
    "Retired", "Moved away", "Closed", DUPLICATE_REASON, "Doesn't meet reps", "Other",
  ]),
});

// Request types as the tables show them.
export const REQUEST_META = Object.freeze({
  NEW: { label: "New", icon: "person_add", tone: "acc" },
  EDIT: { label: "Change", icon: "edit", tone: "or" },
  REMOVE: { label: "Remove", icon: "person_remove", tone: "rd" },
  LOCATION: { label: "Location", icon: "location_on", tone: "acc" },
});

export const STATUS_META = Object.freeze({
  PENDING: { label: "Waiting", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  PARTLY_APPROVED: { label: "Partly approved", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
  MERGED: { label: "Kept existing", tone: "info" },
  WITHDRAWN: { label: "Withdrawn", tone: "neutral" },
});

const FIELD_LABELS = Object.freeze({
  name: "Name",
  phoneNumber: "Phone",
  email: "Email",
  address: "Address",
  city: "City",
  state: "State",
  country: "Country",
  notes: "Notes",
  extraFields: "Other details",
  clientTypeId: "Type",
  categoryId: "Category",
  areaId: "Area",
});

// areaWord: the company's word for an area.
export function fieldLabel(field, areaWord = "Area") {
  if (field === "areaId") return areaWord;
  return FIELD_LABELS[field] || field;
}

// A stored value as text: labels for ids, "—" for nothing, custom fields as "a, b".
export function valueText(value, label) {
  if (label) return label;
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") {
    const parts = Object.values(value).filter((v) => v !== null && v !== "");
    return parts.length ? parts.join(", ") : "—";
  }
  return String(value);
}

// One asked change as { field, label, from, to }.
export function changeRows(changes = {}, areaWord = "Area") {
  return Object.entries(changes).map(([field, c]) => ({
    field,
    label: fieldLabel(field, areaWord),
    from: valueText(c?.from, c?.fromLabel),
    to: valueText(c?.to, c?.toLabel),
  }));
}

// A client's waiting state on the Clients list as { label, tone }, or null when listed.
export function listStatusPill(account) {
  if (account.listStatus === "PENDING") return { label: "New · waiting", tone: "warning" };
  if (account.listStatus === "REJECTED") return { label: "Rejected", tone: "danger" };
  const type = account.pendingRequest?.type;
  if (type === "EDIT") return { label: "Change waiting", tone: "warning" };
  if (type === "REMOVE") return { label: "Removal waiting", tone: "danger" };
  if (type === "LOCATION") return { label: "Location waiting", tone: "warning" };
  return null;
}

// Whether a client can be asked about (listed, nothing waiting on it).
export const canAskAbout = (account) => (account.listStatus || "LISTED") === "LISTED"
  && !account.pendingRequest;

// What the person may ask for, from the rules and their role. An Employee asks when the
// rules are on; a Manager only when Role access does not let them change clients directly
// (otherwise they edit as before, and a 409 CHANGE_NEEDS_APPROVAL offers a request instead).
// Admins change clients directly.
export function askRights(rules, roleCode, canDirect) {
  const r = rules || DEFAULT_CLIENT_CHANGE_RULES;
  const asker = roleCode === "EMPLOYEE" || (roleCode === "MANAGER" && !canDirect);
  const on = Boolean(r.enabled) && asker;
  return {
    asking: on,
    add: on && r.allowAdd,
    edit: on && r.allowEdit,
    remove: on && r.allowRemove,
  };
}

// "your manager" -> "Your manager" (a sentence's start).
export const capitalize = (text = "") => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

// Who answers the person's requests, for sentences: "your manager" / "an admin".
export const approverWord = (rules) => (rules?.approver === "ADMINS" ? "an admin" : "your manager");

// "1 visit" / "3 visits".
export const visitCount = (n, word = "visit") => `${n} ${n === 1 ? word : `${word}s`}`;

// Short date for tables: "14 Dec".
export function shortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

// "Today, 10:05 am" / "Yesterday" / "14 Dec".
export function sentText(iso, now = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) {
    const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    return `Today, ${time.toLowerCase()}`;
  }
  if (diff === 1) return "Yesterday";
  return shortDate(iso);
}

// The manager's answer on a decided request: "Approved by Asha Rao, 15 Dec".
export function answerLine(request) {
  if (request.status === "PENDING" || request.status === "WITHDRAWN") return "";
  const meta = STATUS_META[request.status] || { label: request.status };
  const by = request.decidedBy?.name ? ` by ${request.decidedBy.name}` : "";
  const when = request.decidedAt ? `, ${shortDate(request.decidedAt)}` : "";
  return `${meta.label}${by}${when}`;
}
