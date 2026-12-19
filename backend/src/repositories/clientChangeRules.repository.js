const db = require("../config/db");

// A company's client change rules (client_change_rules). q: the caller's transaction
// (withTransaction) or the pool when omitted.

async function findRules(companyId, q = db) {
  const { rows } = await q.query(`
    SELECT enabled, allow_add, allow_edit, allow_remove, approver,
      manager_changes_need_approval, duplicate_check, removal_reasons, allow_tag,
      first_tag_needs_approval, tag_accuracy_m, untagged_visit_mode, near_client_warn_m
    FROM client_change_rules
    WHERE company_id = @companyId AND NOT is_deleted`, { companyId });
  return rows[0] || null;
}

// rules: the full Rules shape (camelCase).
async function saveRules(tx, companyId, rules, userId) {
  await tx.query(`
    INSERT INTO client_change_rules (company_id, enabled, allow_add, allow_edit, allow_remove,
      approver, manager_changes_need_approval, duplicate_check, removal_reasons, allow_tag,
      first_tag_needs_approval, tag_accuracy_m, untagged_visit_mode, near_client_warn_m,
      created_by, updated_by)
    VALUES (@companyId, @enabled, @allowAdd, @allowEdit, @allowRemove, @approver,
      @managerChangesNeedApproval, @duplicateCheck, @removalReasons::jsonb, @allowTag,
      @firstTagNeedsApproval, @tagAccuracyM, @untaggedVisitMode, @nearClientWarnM, @userId,
      @userId)
    ON CONFLICT (company_id) DO UPDATE SET
      enabled = EXCLUDED.enabled, allow_add = EXCLUDED.allow_add,
      allow_edit = EXCLUDED.allow_edit, allow_remove = EXCLUDED.allow_remove,
      approver = EXCLUDED.approver,
      manager_changes_need_approval = EXCLUDED.manager_changes_need_approval,
      duplicate_check = EXCLUDED.duplicate_check, removal_reasons = EXCLUDED.removal_reasons,
      allow_tag = EXCLUDED.allow_tag,
      first_tag_needs_approval = EXCLUDED.first_tag_needs_approval,
      tag_accuracy_m = EXCLUDED.tag_accuracy_m,
      untagged_visit_mode = EXCLUDED.untagged_visit_mode,
      near_client_warn_m = EXCLUDED.near_client_warn_m,
      is_deleted = false, updated_at = now(), updated_by = EXCLUDED.updated_by`, {
    companyId,
    enabled: rules.enabled,
    allowAdd: rules.allowAdd,
    allowEdit: rules.allowEdit,
    allowRemove: rules.allowRemove,
    approver: rules.approver,
    managerChangesNeedApproval: rules.managerChangesNeedApproval,
    duplicateCheck: rules.duplicateCheck,
    removalReasons: JSON.stringify(rules.removalReasons),
    allowTag: rules.allowTag,
    firstTagNeedsApproval: rules.firstTagNeedsApproval,
    tagAccuracyM: rules.tagAccuracyM,
    untaggedVisitMode: rules.untaggedVisitMode,
    nearClientWarnM: rules.nearClientWarnM,
    userId,
  });
}

module.exports = { findRules, saveRules };
