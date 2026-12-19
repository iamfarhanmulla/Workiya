// Client changes with approval: request types, statuses, the rules a company starts with and
// the client fields a request may change. A company without a client_change_rules row uses
// DEFAULT_CLIENT_CHANGE_RULES. The migration 20261219100000_WI-TBD_client_changes uses the
// same defaults.

const REQUEST_TYPES = Object.freeze({ NEW: "NEW", EDIT: "EDIT", REMOVE: "REMOVE" });

const REQUEST_STATUSES = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  PARTLY_APPROVED: "PARTLY_APPROVED",
  REJECTED: "REJECTED",
  MERGED: "MERGED",
  WITHDRAWN: "WITHDRAWN",
});

const SOURCES = Object.freeze({ CLIENTS: "CLIENTS", VISIT: "VISIT" });

const LIST_STATUSES = Object.freeze({
  LISTED: "LISTED", PENDING: "PENDING", REJECTED: "REJECTED",
});

const APPROVERS = Object.freeze({ MANAGER: "MANAGER", ADMINS: "ADMINS" });

const DECISIONS = Object.freeze({ APPROVE: "APPROVE", REJECT: "REJECT", MERGE: "MERGE" });

// The removal reason that needs the client it duplicates.
const DUPLICATE_REASON = "Duplicate";

const DEFAULT_REMOVAL_REASONS = Object.freeze([
  "Retired", "Moved away", "Closed", DUPLICATE_REASON, "Doesn't meet reps", "Other",
]);

const DEFAULT_CLIENT_CHANGE_RULES = Object.freeze({
  enabled: true,
  allowAdd: true,
  allowEdit: true,
  allowRemove: true,
  approver: APPROVERS.MANAGER,
  managerChangesNeedApproval: false,
  duplicateCheck: true,
  removalReasons: DEFAULT_REMOVAL_REASONS,
});

// Fields a request may set, with their accounts column. Location and photo are not asked for
// here (they come with visits).
const CLIENT_FIELDS = Object.freeze({
  name: "name",
  phoneNumber: "phone_number",
  email: "email",
  address: "address",
  city: "city",
  state: "state",
  country: "country",
  notes: "notes",
  extraFields: "extra_fields",
  clientTypeId: "client_type_id",
  categoryId: "category_id",
  areaId: "area_id",
});
const FIELD_NAMES = Object.freeze(Object.keys(CLIENT_FIELDS));

// Fields an approver may correct on a NEW client before approving.
const NEW_EDIT_FIELDS = Object.freeze(["categoryId", "areaId"]);

// Possible duplicates shown at most, and since how many days a request is "old".
const MAX_CANDIDATES = 5;
const OLD_AFTER_DAYS = 3;

module.exports = {
  REQUEST_TYPES,
  REQUEST_STATUSES,
  SOURCES,
  LIST_STATUSES,
  APPROVERS,
  DECISIONS,
  DUPLICATE_REASON,
  DEFAULT_REMOVAL_REASONS,
  DEFAULT_CLIENT_CHANGE_RULES,
  CLIENT_FIELDS,
  FIELD_NAMES,
  NEW_EDIT_FIELDS,
  MAX_CANDIDATES,
  OLD_AFTER_DAYS,
};
