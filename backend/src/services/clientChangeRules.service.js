// Settings -> client changes: whether people ask for client changes, which ones, who approves,
// the duplicate check, the reasons for removing a client and the client location rules.
const db = require("../config/db");
const rulesRepository = require("../repositories/clientChangeRules.repository");
const { audit } = require("./settings.service");
const { invalid } = require("./clientChangeErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const {
  DEFAULT_CLIENT_CHANGE_RULES, DUPLICATE_REASON,
} = require("../constants/clientChanges");

function defaultRules() {
  return {
    ...DEFAULT_CLIENT_CHANGE_RULES,
    removalReasons: [...DEFAULT_CLIENT_CHANGE_RULES.removalReasons],
  };
}

// A client_change_rules row (snake_case) as the API's Rules; null -> the defaults.
function toRules(row) {
  if (!row) return defaultRules();
  return {
    enabled: Boolean(row.enabled),
    allowAdd: Boolean(row.allow_add),
    allowEdit: Boolean(row.allow_edit),
    allowRemove: Boolean(row.allow_remove),
    approver: row.approver,
    managerChangesNeedApproval: Boolean(row.manager_changes_need_approval),
    duplicateCheck: Boolean(row.duplicate_check),
    removalReasons: Array.isArray(row.removal_reasons) ? row.removal_reasons.map(String) : [],
    allowTag: Boolean(row.allow_tag),
    firstTagNeedsApproval: Boolean(row.first_tag_needs_approval),
    tagAccuracyM: row.tag_accuracy_m,
    untaggedVisitMode: row.untagged_visit_mode,
    nearClientWarnM: row.near_client_warn_m,
  };
}

// The company's Rules (defaults when it never saved any). q: a transaction or the pool.
async function rulesFor(companyId, q = db) {
  return toRules(await rulesRepository.findRules(companyId, q));
}

// Trimmed, without blanks and repeats (case-insensitive), in the order given.
function cleanReasons(reasons) {
  const seen = new Set();
  return reasons.map((r) => r.trim()).filter((r) => {
    const key = r.toLowerCase();
    if (!r || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ctx: { companyId, userId, ip, userAgent }; rules: the Rules shape (the location rules may be
// left out: they keep their saved values).
async function saveRules(ctx, rules) {
  const before = await rulesFor(ctx.companyId);
  const given = Object.fromEntries(Object.entries(rules).filter(([, v]) => v !== undefined));
  const clean = { ...before, ...given, removalReasons: cleanReasons(rules.removalReasons) };
  if (clean.removalReasons.length === 0) throw invalid("Keep at least one reason for removing.");
  await db.withTransaction((tx) => rulesRepository.saveRules(
    tx,
    ctx.companyId,
    clean,
    ctx.userId,
  ));
  const after = await rulesFor(ctx.companyId);
  await audit(
    ctx,
    AUDIT_EVENTS.CLIENT_CHANGE_RULES_UPDATED,
    "CLIENT_CHANGE_RULES",
    ctx.companyId,
    before,
    after,
  );
  return after;
}

// Whether a removal reason is the one that needs the duplicated client.
function isDuplicateReason(reason) {
  return String(reason || "").toLowerCase() === DUPLICATE_REASON.toLowerCase();
}

module.exports = {
  rulesFor, saveRules, toRules, cleanReasons, isDuplicateReason,
};
