// Client changes with approval: request types, statuses, the rules a company starts with and
// the client fields a request may change. A company without a client_change_rules row uses
// DEFAULT_CLIENT_CHANGE_RULES. The migrations 20261219100000_WI-TBD_client_changes and
// 20261219140000_WI-TBD_client_locations use the same defaults.

const REQUEST_TYPES = Object.freeze({
  NEW: "NEW", EDIT: "EDIT", REMOVE: "REMOVE", LOCATION: "LOCATION",
});

// A LOCATION request is the client's first saved location or a move of the saved one.
const LOCATION_KINDS = Object.freeze({ FIRST: "FIRST", MOVE: "MOVE" });

// What a visit to a client without a saved location does: ASK to tag it, MUST tag it before
// the visit report goes, or NONE (say nothing).
const UNTAGGED_VISIT_MODES = Object.freeze({ ASK: "ASK", MUST: "MUST", NONE: "NONE" });

// Checks of a location request that need a look before approving (bulk approve skips them).
const LOCATION_CHECKS = Object.freeze({ WEAK_GPS: "WEAK_GPS", NEAR_CLIENT: "NEAR_CLIENT" });

// Earlier check-ins within this many metres of a new spot count as "near" it; the review
// drawer shows at most CHECK_INS_SHOWN recent check-ins.
const NEAR_CHECK_IN_M = 100;
const CHECK_INS_SHOWN = 20;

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
  allowTag: true,
  firstTagNeedsApproval: true,
  tagAccuracyM: 50,
  untaggedVisitMode: UNTAGGED_VISIT_MODES.ASK,
  nearClientWarnM: 15,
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
  LOCATION_KINDS,
  UNTAGGED_VISIT_MODES,
  LOCATION_CHECKS,
  NEAR_CHECK_IN_M,
  CHECK_INS_SHOWN,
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
