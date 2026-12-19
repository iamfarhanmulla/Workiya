/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const requests = require("../../src/services/clientChangeRequest.service");
const decisions = require("../../src/services/clientChangeDecide.service");
const queue = require("../../src/services/clientChangeQueue.service");
const rulesService = require("../../src/services/clientChangeRules.service");
const duplicates = require("../../src/services/clientDuplicates.service");
const fieldVisits = require("../../src/services/fieldVisit.service");
const accountService = require("../../src/services/account.service");
const tourPlanData = require("../../src/repositories/tourPlanData.repository");
const { requireDirectClientEdit } = require("../../src/middleware/requireDirectClientEdit");
const { DEFAULT_CLIENT_CHANGE_RULES } = require("../../src/constants/clientChanges");
const { USERS } = require("../helpers/apiHarness");

const ctxOf = (user) => ({ user, ip: "10.0.0.1", userAgent: "integration-test" });
const RULES_CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "integration-test",
};
const LIST = { page: 1, pageSize: 50 };
const QUEUE = { status: "PENDING", page: 1, pageSize: 15 };
let db;
let refs;

async function seedClients() {
  await db.query("INSERT INTO activity_types (company_id, code, name) VALUES (2, 'VISIT', 'Visit')");
  const ct = await db.query("INSERT INTO client_types (company_id, code, singular, plural) VALUES (2, 'SHOP', 'Shop', 'Shops') RETURNING id");
  const cats = await db.query("INSERT INTO client_categories (company_id, client_type_id, name, visits_per_month, sort_order) VALUES (2, @ct, 'A', 2, 1), (2, @ct, 'B', 3, 2) RETURNING id", { ct: ct.rows[0].id });
  const branch = await db.query("INSERT INTO branches (company_id, name) VALUES (2, 'North') RETURNING id");
  const area = await db.query("INSERT INTO areas (company_id, branch_id, name) VALUES (2, @b, 'Hill') RETURNING id", { b: branch.rows[0].id });
  const [catA, catB] = cats.rows.map((r) => r.id);
  const accounts = await db.query(`INSERT INTO accounts (company_id, name, phone_number, client_type_id, category_id, area_id) VALUES
    (2, 'Alpha Store', '98450 12345', @ct, @catA, @area), (2, 'Beta Store', NULL, @ct, @catA, @area), (2, 'Gamma Store', NULL, @ct, @catA, @area)
    RETURNING id`, {
    ct: ct.rows[0].id, catA, area: area.rows[0].id,
  });
  const [alpha, beta, gamma] = accounts.rows.map((r) => r.id);
  await db.query("INSERT INTO account_assignments (company_id, account_id, user_id) VALUES (2, @alpha, 30), (2, @beta, 30)", { alpha, beta });
  return {
    typeId: ct.rows[0].id, catA, catB, areaId: area.rows[0].id, alpha, beta, gamma,
  };
}

function newBody(name, extra = {}) {
  return {
    type: "NEW",
    fields: {
      name, clientTypeId: refs.typeId, categoryId: refs.catA, areaId: refs.areaId, ...extra,
    },
    reason: "Met at the market",
  };
}

async function accountRow(id) {
  const { rows } = await db.query("SELECT list_status, is_active, is_deleted, category_id, phone_number FROM accounts WHERE id = @id", { id });
  return rows[0];
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  refs = await seedClients();
});

describe("asking to add a client", () => {
  it("creates a waiting client with a visit, flags the duplicate, hides it from planning, and merging moves the visit", async () => {
    // Act
    const sent = await requests.create(ctxOf(USERS.employee), {
      ...newBody("Alpha Stores", { phoneNumber: "+91 9845012345" }), source: "VISIT", visitNow: true,
    });
    const pendingId = sent.request.client.id;
    const employeeList = await accountService.list(USERS.employee, LIST);
    const managerList = await accountService.list(USERS.manager, LIST);
    const waiting = await accountService.list(USERS.manager, { ...LIST, listStatus: "PENDING" });
    const planning = await tourPlanData.clientsFor(2, [30]);
    const listed = await queue.list(USERS.manager, QUEUE);
    const bulk = await decisions.approveMany(ctxOf(USERS.manager), [sent.request.id]);
    const detail = await queue.detail(USERS.manager, sent.request.id);
    const merged = await decisions.decide(ctxOf(USERS.manager), sent.request.id, {
      decision: "MERGE", mergeIntoAccountId: refs.alpha, applyToExisting: ["phoneNumber"],
    });
    const visit = await db.query("SELECT account_id, source FROM activities WHERE id = @id", { id: sent.activityId });

    // Assert
    expect(sent.request).toMatchObject({
      type: "NEW", status: "PENDING", source: "VISIT", possibleDuplicate: true, visitCount: 1,
    });
    expect(sent.request.candidates).toEqual([{ id: refs.alpha, name: "Alpha Store", reason: "SAME_PHONE" }]);
    expect(employeeList.items.find((a) => a.id === pendingId)).toMatchObject({ listStatus: "PENDING", pendingRequest: { id: sent.request.id, type: "NEW" } });
    expect(managerList.items.some((a) => a.id === pendingId)).toBe(false);
    expect(waiting.items.map((a) => a.id)).toEqual([pendingId]);
    expect(planning.some((c) => c.id === pendingId)).toBe(false);
    expect(listed.kpis).toMatchObject({ waiting: 1, possibleDuplicates: 1, waitingByType: { NEW: 1, EDIT: 0, REMOVE: 0 } });
    expect(listed.counts).toEqual({
      NEW: 1, EDIT: 0, REMOVE: 0, LOCATION: 0, ALL: 1,
    });
    expect(bulk).toEqual({ approved: [], skipped: [{ id: sent.request.id, reason: "POSSIBLE_DUPLICATE" }] });
    expect(detail.mayDecide).toBe(true);
    expect(detail.candidates[0]).toMatchObject({ id: refs.alpha, reason: "SAME_PHONE", ownerName: "Eve Employee" });
    expect(merged).toMatchObject({ status: "MERGED", duplicateOf: { id: refs.alpha }, decidedBy: { id: 20 } });
    expect(visit.rows[0]).toEqual({ account_id: refs.alpha, source: "FIELD" });
    expect(await accountRow(pendingId)).toMatchObject({ is_deleted: true });
    expect((await accountRow(refs.alpha)).phone_number).toBe("+91 9845012345");
  });

  it("approves with the approver's corrections and puts the client on the requester's list", async () => {
    // Arrange
    const sent = await requests.create(ctxOf(USERS.employee), newBody("Delta Traders"));

    // Act
    const approved = await decisions.decide(ctxOf(USERS.manager), sent.request.id, {
      decision: "APPROVE", edits: { categoryId: refs.catB },
    });
    const mine = await accountService.list(USERS.employee, LIST);
    const audit = await db.query("SELECT event_type FROM audit_logs WHERE entity_type = 'CLIENT_CHANGE_REQUEST' AND entity_id = @id ORDER BY id DESC LIMIT 2", { id: String(sent.request.id) });

    // Assert
    expect(approved).toMatchObject({ status: "APPROVED", client: { listStatus: "LISTED", categoryId: refs.catB } });
    expect(mine.items.find((a) => a.name === "Delta Traders")).toMatchObject({ listStatus: "LISTED", pendingRequest: null });
    expect(audit.rows.map((r) => r.event_type)).toEqual(["CLIENT_CHANGE_APPROVED", "CLIENT_CHANGE_REQUESTED"]);
  });

  it("withdraws: a client without visits goes, one with visits stays rejected", async () => {
    // Arrange
    const plain = await requests.create(ctxOf(USERS.employee), newBody("Epsilon Mart"));
    const visited = await requests.create(ctxOf(USERS.employee), { ...newBody("Zeta Mart"), source: "VISIT", visitNow: true });

    // Act
    await requests.withdraw(ctxOf(USERS.employee), plain.request.id);
    const second = await requests.withdraw(ctxOf(USERS.employee), visited.request.id);
    const again = await requests.withdraw(ctxOf(USERS.employee), plain.request.id).catch((e) => e);
    const mine = await requests.listMine(USERS.employee, { status: "ALL", page: 1, pageSize: 15 });

    // Assert
    expect(await accountRow(plain.request.client.id)).toMatchObject({ is_deleted: true });
    expect(await accountRow(visited.request.client.id)).toMatchObject({ list_status: "REJECTED", is_active: false, is_deleted: false });
    expect(second.status).toBe("WITHDRAWN");
    expect(again.status).toBe(422);
    expect(mine.counts).toMatchObject({ WITHDRAWN: 2, ALL: 2 });
  });

  it("checks duplicates live by phone and similar name", async () => {
    // Act
    const found = await duplicates.checkDuplicates(USERS.employee, { name: "Beta Stores", clientTypeId: refs.typeId });

    // Assert
    expect(found.candidates.map((c) => [c.id, c.reason])).toEqual([[refs.beta, "SIMILAR_NAME"]]);
  });
});

describe("asking to change or remove a client", () => {
  it("approves part of an edit and refuses a second request for the same client", async () => {
    // Arrange
    const sent = await requests.create(ctxOf(USERS.employee), {
      type: "EDIT", accountId: refs.alpha, fields: { categoryId: refs.catB, phoneNumber: "080 1111" }, reason: "Bigger now",
    });
    const second = await requests.create(ctxOf(USERS.employee), {
      type: "REMOVE", accountId: refs.alpha, removalReason: "Closed",
    }).catch((e) => e);

    // Act
    const detail = await queue.detail(USERS.manager, sent.request.id);
    const decided = await decisions.decide(ctxOf(USERS.manager), sent.request.id, { decision: "APPROVE", fields: ["categoryId"] });

    // Assert
    expect(sent.request.changes.categoryId).toEqual({
      from: refs.catA, to: refs.catB, fromLabel: "A", toLabel: "B",
    });
    expect(second.errorCode).toBe("CLIENT_CHANGE_PENDING");
    expect(detail.effect).toMatchObject({ visitsNeededFrom: 2, visitsNeededTo: 3 });
    expect(decided).toMatchObject({ status: "PARTLY_APPROVED", appliedFields: ["categoryId"] });
    expect(await accountRow(refs.alpha)).toMatchObject({ category_id: refs.catB, phone_number: "98450 12345" });
  });

  it("removes a client: switched off and future visits cancelled; nobody decides their own", async () => {
    // Arrange
    const future = await db.query(`INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to, assigned_by, title, due_at)
      SELECT 2, id, @beta, 30, 20, 'Visit', now() + interval '3 days' FROM activity_types WHERE company_id = 2 RETURNING id`, { beta: refs.beta });
    const sent = await requests.create(ctxOf(USERS.employee), { type: "REMOVE", accountId: refs.beta, removalReason: "moved away" });

    // Act
    const own = await decisions.decide(ctxOf(USERS.employee), sent.request.id, { decision: "APPROVE" }).catch((e) => e);
    const noNote = await decisions.decide(ctxOf(USERS.admin), sent.request.id, { decision: "REJECT" }).catch((e) => e);
    const done = await decisions.decide(ctxOf(USERS.admin), sent.request.id, { decision: "APPROVE" });
    const visit = await db.query("SELECT status FROM activities WHERE id = @id", { id: future.rows[0].id });

    // Assert
    expect(sent.request).toMatchObject({ removalReason: "Moved away", plannedVisits: { count: 1 } });
    expect(own.status).toBe(403);
    expect(noNote.status).toBe(400);
    expect(done.status).toBe("APPROVED");
    expect(await accountRow(refs.beta)).toMatchObject({ is_active: false, is_deleted: false });
    expect(visit.rows[0].status).toBe("Cancelled");
  });

  it("refuses clients that are not the person's own", async () => {
    // Act
    const result = await requests.create(ctxOf(USERS.employee), { type: "REMOVE", accountId: refs.gamma, removalReason: "Closed" }).catch((e) => e);

    // Assert
    expect(result.status).toBe(404);
  });
});

describe("rules", () => {
  it("reads defaults, saves rules, and the rules switch asking and deciding", async () => {
    // Arrange
    const defaults = await rulesService.rulesFor(2);
    await rulesService.saveRules(RULES_CTX, {
      ...DEFAULT_CLIENT_CHANGE_RULES, enabled: false, approver: "ADMINS", managerChangesNeedApproval: true, removalReasons: ["Closed", " closed ", "Other"],
    });
    const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
    const next = jest.fn();

    // Act
    const saved = await rulesService.rulesFor(2);
    const off = await requests.create(ctxOf(USERS.employee), newBody("Theta")).catch((e) => e);
    const managerQueue = await queue.count(USERS.manager, {});
    await rulesService.saveRules(RULES_CTX, { ...DEFAULT_CLIENT_CHANGE_RULES, managerChangesNeedApproval: true });
    await requireDirectClientEdit({ user: USERS.manager }, res, next);

    // Assert
    expect(defaults).toEqual({ ...DEFAULT_CLIENT_CHANGE_RULES, removalReasons: [...DEFAULT_CLIENT_CHANGE_RULES.removalReasons] });
    expect(saved).toMatchObject({ enabled: false, approver: "ADMINS", removalReasons: ["Closed", "Other"] });
    expect(off.errorCode).toBe("CLIENT_CHANGES_OFF");
    expect(managerQueue).toEqual({ pending: 0 });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
  });
});

describe("adding a visit during the day", () => {
  it("adds a FIELD visit for an own client once a day", async () => {
    // Act
    const added = await fieldVisits.addVisit(ctxOf(USERS.employee), { accountId: refs.beta });
    const twice = await fieldVisits.addVisit(ctxOf(USERS.employee), { accountId: refs.beta }).catch((e) => e);
    const notOwn = await fieldVisits.addVisit(ctxOf(USERS.employee), { accountId: refs.gamma }).catch((e) => e);
    const row = await db.query("SELECT source, assigned_to, status FROM activities WHERE id = @id", { id: added.activityId });

    // Assert
    expect(row.rows[0]).toEqual({ source: "FIELD", assigned_to: 30, status: "Pending" });
    expect(twice.errorCode).toBe("VISIT_ALREADY_OPEN");
    expect(notOwn.status).toBe(404);
  });
});
