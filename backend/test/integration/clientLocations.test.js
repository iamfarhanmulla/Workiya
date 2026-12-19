/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const requests = require("../../src/services/clientChangeRequest.service");
const decisions = require("../../src/services/clientChangeDecide.service");
const queue = require("../../src/services/clientChangeQueue.service");
const rulesService = require("../../src/services/clientChangeRules.service");
const activityService = require("../../src/services/activity.service");
const submissionService = require("../../src/services/submission.service");
const workDayService = require("../../src/services/workDay.service");
const workDayReadService = require("../../src/services/workDayRead.service");
const { DEFAULT_CLIENT_CHANGE_RULES } = require("../../src/constants/clientChanges");
const { USERS } = require("../helpers/apiHarness");

const ctxOf = (user) => ({ user, ip: "10.0.0.1", userAgent: "integration-test" });
const RULES_CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "integration-test",
};
const QUEUE = {
  status: "PENDING", type: "LOCATION", page: 1, pageSize: 15,
};
let db;
let refs;
let auditFrom;

async function visit(accountId, status = "InProgress", userId = 30) {
  const { rows } = await db.query(`
    INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to, assigned_by, title, status, due_at, source, plan_month)
    VALUES (2, @typeId, @accountId, @userId, 20, 'Visit', @status,
      ((now() AT TIME ZONE 'Asia/Kolkata')::date + time '18:00') AT TIME ZONE 'Asia/Kolkata',
      'PLAN', date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date)
    RETURNING id`, {
    typeId: refs.typeId, accountId, status, userId,
  });
  return rows[0].id;
}

async function reportVisit(activityId, point, userId = 30) {
  await db.query(`
    INSERT INTO submissions (company_id, activity_id, submitted_by, check_in_at, check_in_latitude, check_in_longitude, check_out_at, review_status)
    VALUES (2, @activityId, @userId, now() - interval '20 minutes', @latitude, @longitude, now() - interval '5 minutes', 'Pending')`, {
    activityId, userId, ...point,
  });
  await db.query("UPDATE activities SET status = 'Completed', completed_at = now() WHERE id = @activityId", { activityId });
}

async function account(id) {
  const { rows } = await db.query("SELECT latitude::float8 AS latitude, longitude::float8 AS longitude, address FROM accounts WHERE id = @id", { id });
  return rows[0];
}

async function auditEvents(entityId) {
  const { rows } = await db.query(`SELECT event_type FROM audit_logs
    WHERE entity_type = 'CLIENT_CHANGE_REQUEST' AND entity_id = @id::text AND id > @auditFrom
    ORDER BY id`, { id: entityId, auditFrom });
  return rows.map((r) => r.event_type);
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  // audit_logs is append-only and never emptied: only this test's entries count.
  auditFrom = (await db.query("SELECT COALESCE(max(id), 0)::bigint AS id FROM audit_logs")).rows[0].id;
  const type = await db.query("INSERT INTO activity_types (company_id, code, name, requires_check_in) VALUES (2, 'VISIT', 'Visit', false) RETURNING id");
  const accounts = await db.query(`INSERT INTO accounts (company_id, name, latitude, longitude, address) VALUES
    (2, 'Alpha Store', NULL, NULL, '1 Old Road'), (2, 'Beta Store', 19.1, 72.9, '5 Hill Road'),
    (2, 'Gamma Store', 19.30005, 72.70003, NULL), (2, 'Delta Store', NULL, NULL, NULL)
    RETURNING id`);
  const [alpha, beta, gamma, delta] = accounts.rows.map((r) => r.id);
  await db.query("INSERT INTO account_assignments (company_id, account_id, user_id) VALUES (2, @alpha, 30), (2, @beta, 30), (2, @delta, 30)", { alpha, beta, delta });
  refs = {
    typeId: type.rows[0].id, alpha, beta, gamma, delta,
  };
});

describe("tagging a client's first location", () => {
  it("asks during a visit with the evidence, shows it to the approver and the visit screens, and bulk approval saves it", async () => {
    // Arrange
    const earlier = await visit(refs.alpha, "Pending", 20);
    await reportVisit(earlier, { latitude: 19.1504, longitude: 72.85 }, 20);
    await workDayService.getToday(USERS.employee);
    const fieldType = await db.query("SELECT id FROM day_types WHERE company_id = 2 AND code = 'FIELD'");
    const day = await workDayService.start(ctxOf(USERS.employee), { dayTypeId: fieldType.rows[0].id, latitude: 19.15, longitude: 72.85 });
    const now = await visit(refs.alpha, "Pending");

    // Act
    const sent = await requests.create(ctxOf(USERS.employee), {
      type: "LOCATION", accountId: refs.alpha, activityId: now, latitude: 19.15, longitude: 72.85, accuracyM: 12,
    });
    const again = await requests.create(ctxOf(USERS.employee), {
      type: "LOCATION", accountId: refs.alpha, activityId: now, latitude: 19.15, longitude: 72.85, accuracyM: 12,
    }).catch((e) => e);
    const activity = await activityService.getActivity(USERS.employee, now);
    const listed = await queue.list(USERS.manager, QUEUE);
    const firstOnly = await queue.list(USERS.manager, { ...QUEUE, kind: "MOVE" });
    const detail = await queue.detail(USERS.manager, sent.request.id);
    await reportVisit(now, { latitude: 19.15, longitude: 72.85 });
    const report = await workDayReadService.getDetail(USERS.employee, day.id);
    const bulk = await decisions.approveMany(ctxOf(USERS.manager), [sent.request.id]);
    const history = await db.query("SELECT count(*)::int AS n FROM accounts_history WHERE id = @id", { id: refs.alpha });

    // Assert
    expect(sent.request).toMatchObject({
      type: "LOCATION", status: "PENDING", source: "VISIT", activityId: now, needsLook: false,
    });
    expect(sent.request.location).toMatchObject({
      kind: "FIRST", accuracyM: 12, from: null, checks: [], evidence: { near: 1, withGps: 1, last3Near: true }, nearestClient: { id: refs.beta, name: "Beta Store" },
    });
    expect(sent.request.location.evidence.maxNearM).toBeGreaterThan(40);
    expect(again).toMatchObject({ status: 409, errorCode: "CLIENT_CHANGE_PENDING" });
    expect(activity).toMatchObject({ accountLocation: null, accountHasLocation: false, pendingLocationRequest: { id: sent.request.id, kind: "FIRST", requestedBy: 30 } });
    expect(listed.counts).toMatchObject({ LOCATION: 1, ALL: 1 });
    expect(listed.kpis.waitingByType.LOCATION).toBe(1);
    expect(listed.locationKpis).toMatchObject({
      waiting: 1, waitingByKind: { FIRST: 1, MOVE: 0 }, needsLook: 0, clientsWithLocation: 1, clientsTotal: 3, farVisitMeters: 500,
    });
    expect(firstOnly.items).toEqual([]);
    expect(detail.client).toMatchObject({
      id: refs.alpha, latitude: null, longitude: null, address: "1 Old Road",
    });
    expect(detail.checkIns).toHaveLength(1);
    expect(detail.checkIns[0]).toMatchObject({ byName: "Max Manager", latitude: 19.1504 });
    expect(detail.checkIns[0].distanceFromNewM).toBeGreaterThan(40);
    expect(report.visitList[0]).toMatchObject({ activityId: now, hasSavedLocation: false, locationRequest: { id: sent.request.id, kind: "FIRST", status: "PENDING" } });
    expect(bulk).toEqual({ approved: [sent.request.id], skipped: [] });
    expect(await account(refs.alpha)).toMatchObject({ latitude: 19.15, longitude: 72.85, address: "1 Old Road" });
    expect(history.rows[0].n).toBeGreaterThan(0);
    expect(await auditEvents(sent.request.id)).toEqual(["CLIENT_LOCATION_REQUESTED", "CLIENT_LOCATION_APPROVED"]);
  });

  it("saves a first tag at once when no approval is needed, and the MUST rule holds back an untagged visit report", async () => {
    // Arrange
    await rulesService.saveRules(RULES_CTX, { ...DEFAULT_CLIENT_CHANGE_RULES, untaggedVisitMode: "MUST" });
    const deltaVisit = await visit(refs.delta);
    const blocked = await submissionService.createSubmission(ctxOf(USERS.employee), deltaVisit, {}).catch((e) => e);
    await rulesService.saveRules(RULES_CTX, { ...DEFAULT_CLIENT_CHANGE_RULES, untaggedVisitMode: "MUST", firstTagNeedsApproval: false });

    // Act
    const sent = await requests.create(ctxOf(USERS.employee), {
      type: "LOCATION", accountId: refs.delta, activityId: deltaVisit, latitude: 19.5, longitude: 72.5, accuracyM: 9,
    });
    const report = await submissionService.createSubmission(ctxOf(USERS.employee), deltaVisit, {});
    const rules = await rulesService.rulesFor(2);

    // Assert
    expect(blocked).toMatchObject({ status: 422, errorCode: "LOCATION_TAG_REQUIRED" });
    expect(sent.request).toMatchObject({ status: "APPROVED", decidedBy: null, appliedFields: ["latitude", "longitude"] });
    expect(sent.request.decidedAt).not.toBeNull();
    expect(await account(refs.delta)).toMatchObject({ latitude: 19.5, longitude: 72.5 });
    expect(report.id).toBeGreaterThan(0);
    expect(rules).toMatchObject({
      allowTag: true, firstTagNeedsApproval: false, tagAccuracyM: 50, untaggedVisitMode: "MUST", nearClientWarnM: 15,
    });
    expect(await auditEvents(sent.request.id)).toEqual(["CLIENT_LOCATION_SAVED"]);
  });
});

describe("moving a saved location", () => {
  it("needs a reason, flags weak GPS and a nearby client, is skipped in bulk and saves the address when asked", async () => {
    // Arrange
    const betaVisit = await visit(refs.beta);
    const body = {
      type: "LOCATION", accountId: refs.beta, activityId: betaVisit, latitude: 19.3, longitude: 72.7, accuracyM: 80, address: "2 New Road",
    };
    const noReason = await requests.create(ctxOf(USERS.employee), body).catch((e) => e);
    const otherVisit = await requests.create(ctxOf(USERS.employee), { ...body, accountId: refs.alpha, reason: "Moved" }).catch((e) => e);

    // Act
    const sent = await requests.create(ctxOf(USERS.employee), { ...body, reason: "Clinic moved" });
    const bulk = await decisions.approveMany(ctxOf(USERS.manager), [sent.request.id]);
    const merge = await decisions.decide(ctxOf(USERS.manager), sent.request.id, { decision: "MERGE", mergeIntoAccountId: refs.gamma }).catch((e) => e);
    const approved = await decisions.decide(ctxOf(USERS.manager), sent.request.id, { decision: "APPROVE", updateAddress: true });

    // Assert
    expect(noReason.status).toBe(400);
    expect(otherVisit.status).toBe(400);
    expect(sent.request.location).toMatchObject({
      kind: "MOVE", from: { latitude: 19.1, longitude: 72.9 }, address: "2 New Road", checks: ["WEAK_GPS", "NEAR_CLIENT"], nearestClient: { id: refs.gamma },
    });
    expect(sent.request.location.distanceFromSavedM).toBeGreaterThan(29000);
    expect(sent.request.needsLook).toBe(true);
    expect(bulk).toEqual({ approved: [], skipped: [{ id: sent.request.id, reason: "NEEDS_LOOK" }] });
    expect(merge.status).toBe(400);
    expect(approved).toMatchObject({ status: "APPROVED", appliedFields: ["latitude", "longitude", "address"], decidedBy: { id: 20 } });
    expect(await account(refs.beta)).toEqual({ latitude: 19.3, longitude: 72.7, address: "2 New Road" });
  });

  it("keeps the saved location when rejected", async () => {
    // Arrange
    const betaVisit = await visit(refs.beta);
    const sent = await requests.create(ctxOf(USERS.employee), {
      type: "LOCATION", accountId: refs.beta, activityId: betaVisit, latitude: 19.11, longitude: 72.9, accuracyM: 10, reason: "Moved next door",
    });

    // Act
    const rejected = await decisions.decide(ctxOf(USERS.manager), sent.request.id, { decision: "REJECT", note: "Same place" });

    // Assert
    expect(rejected).toMatchObject({ status: "REJECTED", decisionNote: "Same place", needsLook: false });
    expect(await account(refs.beta)).toMatchObject({ latitude: 19.1, longitude: 72.9 });
    expect(await auditEvents(sent.request.id)).toEqual(["CLIENT_LOCATION_REQUESTED", "CLIENT_LOCATION_REJECTED"]);
  });
});
