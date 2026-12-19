// What a decision does to the client, worked out and checked before the transaction:
// prepare() returns { status, appliedFields, duplicateOfAccountId, before, after, run(tx) }.
// - NEW approve: listed, approver's corrections, assigned to the requester (or assignTo).
// - NEW merge: its visits, assignments and plan days move to the existing client, chosen
//   details are copied over, and the waiting client is deleted.
// - NEW reject: kept (its visits stay) but rejected and switched off.
// - EDIT approve: all or some of the asked fields are written (history keeps the old row).
// - REMOVE approve: switched off, future visits cancelled, out of future plan days.
// - LOCATION approve: the new spot (and address when asked) saved (clientLocation.service).
const dataRepository = require("../repositories/clientChangeData.repository");
const activityRepository = require("../repositories/activity.repository");
const territoryRepository = require("../repositories/territory.repository");
const { checkedClassification } = require("./account.service");
const { getFeatures } = require("./companySetup.service");
const { approvedValues, storedValue } = require("./clientChangeInput");
const { invalid } = require("./clientChangeErrors");
const { prepareLocation } = require("./clientLocation.service");
const {
  REQUEST_STATUSES: S, LIST_STATUSES: L, DECISIONS: D, FIELD_NAMES, NEW_EDIT_FIELDS,
} = require("../constants/clientChanges");

const nothing = async () => {};

function rejected() {
  return { status: S.REJECTED, run: nothing };
}

async function followArea(tx, target) {
  const { territory } = await getFeatures(target.companyId, tx);
  if (!territory) return;
  await territoryRepository.syncAreaAssignments(
    target.companyId,
    { accountIds: [target.accountId] },
    target.userId,
    tx,
  );
}

// The approver's corrections of a NEW client: category, area and whose list it joins.
async function newEdits(ctx, row, account, edits = {}) {
  const picked = Object.fromEntries(NEW_EDIT_FIELDS.filter((k) => edits[k] !== undefined)
    .map((k) => [k, edits[k]]));
  const values = Object.keys(picked).length === 0 ? {}
    : await checkedClassification(ctx.companyId, picked, account);
  const fields = Object.fromEntries(Object.keys(picked).map((k) => [k, values[k]]));
  const assignTo = edits.assignTo ?? row.requested_by;
  if (edits.assignTo && !(await activityRepository.checkReferences(ctx.companyId, {
    assignedTo: edits.assignTo,
  }))) {
    throw invalid("Choose an active person of the company to assign the client to.");
  }
  return { fields, assignTo };
}

async function approveNew(ctx, row, account, body) {
  const { fields, assignTo } = await newEdits(ctx, row, account, body.edits);
  return {
    status: S.APPROVED,
    after: { listStatus: L.LISTED, assignedTo: assignTo, ...fields },
    run: async (tx) => {
      await dataRepository.applyFields(tx, ctx.target, fields);
      await dataRepository.setListStatus(tx, ctx.target, L.LISTED, true);
      await dataRepository.addAssignment(tx, ctx.target, assignTo);
      await followArea(tx, ctx.target);
    },
  };
}

async function mergeNew(ctx, account, body) {
  const target = body.mergeIntoAccountId
    ? await dataRepository.findAccount(ctx.companyId, body.mergeIntoAccountId) : null;
  if (!target || target.id === account.id || target.list_status !== L.LISTED) {
    throw invalid("Choose the existing client to keep.");
  }
  const keys = (body.applyToExisting || []).filter((k) => FIELD_NAMES.includes(k));
  const copied = Object.fromEntries(keys.map((k) => [k, storedValue(account, k)]));
  const checked = keys.length === 0 ? {} : await checkedClassification(
    ctx.companyId,
    copied,
    target,
  );
  ["clientTypeId", "categoryId", "areaId"].filter((k) => keys.includes(k)).forEach((k) => {
    copied[k] = checked[k];
  });
  const onTarget = { ...ctx.target, accountId: target.id };
  return {
    status: S.MERGED,
    duplicateOfAccountId: target.id,
    appliedFields: keys.length > 0 ? keys : null,
    after: { mergedInto: target.id, copied },
    run: async (tx) => {
      await dataRepository.applyFields(tx, onTarget, copied);
      await dataRepository.mergeInto(tx, ctx.target, target.id);
      await dataRepository.softDelete(tx, ctx.target);
    },
  };
}

function prepareNew(ctx, row, account, body) {
  if (body.decision === D.APPROVE) return approveNew(ctx, row, account, body);
  if (body.decision === D.MERGE) return mergeNew(ctx, account, body);
  return {
    status: S.REJECTED,
    after: { listStatus: L.REJECTED },
    run: (tx) => dataRepository.setListStatus(tx, ctx.target, L.REJECTED, false),
  };
}

async function prepareEdit(ctx, row, account, body) {
  if (body.decision === D.REJECT) return rejected();
  const asked = Object.keys(row.changes || {});
  const keys = body.fields && body.fields.length > 0 ? [...new Set(body.fields)] : asked;
  if (keys.some((k) => !asked.includes(k))) throw invalid("Approve only fields that were asked.");
  const values = await approvedValues(ctx.companyId, account, row.changes, keys);
  const areaChanged = keys.includes("areaId");
  return {
    status: keys.length < asked.length ? S.PARTLY_APPROVED : S.APPROVED,
    appliedFields: keys,
    before: Object.fromEntries(keys.map((k) => [k, storedValue(account, k)])),
    after: values,
    run: async (tx) => {
      await dataRepository.applyFields(tx, ctx.target, values);
      if (areaChanged) await followArea(tx, ctx.target);
    },
  };
}

function prepareRemove(ctx, body) {
  if (body.decision === D.REJECT) return rejected();
  return {
    status: S.APPROVED,
    after: { isActive: false },
    run: (tx) => dataRepository.retire(tx, ctx.target),
  };
}

// ctx: { companyId, userId }; row: the request (REQUEST_SELECT); account: findAccount's row.
async function prepare(ctx, row, account, body) {
  if (body.decision === D.MERGE && row.request_type !== "NEW") {
    throw invalid("Only a new client can be kept as an existing one.");
  }
  const full = {
    ...ctx, target: { companyId: ctx.companyId, accountId: account.id, userId: ctx.userId },
  };
  if (row.request_type === "NEW") return prepareNew(full, row, account, body);
  if (row.request_type === "EDIT") return prepareEdit(full, row, account, body);
  if (row.request_type === "LOCATION") return prepareLocation(full, row, account, body);
  return prepareRemove(full, body);
}

module.exports = { prepare };
