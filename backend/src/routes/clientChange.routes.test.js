/* eslint-disable @stylistic/max-len -- readable one-line requests and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/clientChangeRequest.service");
jest.mock("../services/clientChangeDecide.service");
jest.mock("../services/clientChangeQueue.service");
jest.mock("../services/clientDuplicates.service");
jest.mock("../services/fieldVisit.service");
jest.mock("../services/companyModule.service");

const request = require("supertest");
const app = require("../app");
const requests = require("../services/clientChangeRequest.service");
const decisions = require("../services/clientChangeDecide.service");
const queue = require("../services/clientChangeQueue.service");
const duplicates = require("../services/clientDuplicates.service");
const fieldVisits = require("../services/fieldVisit.service");
const companyModuleService = require("../services/companyModule.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function call(method, url, user) {
  return request(app)[method](`/api/v1${url}`).set(XHR).set("Cookie", authCookie(user));
}

beforeEach(() => {
  companyModuleService.isEnabled.mockResolvedValue(true);
  requests.create.mockResolvedValue({ request: { id: 9 }, activityId: null });
  requests.listMine.mockResolvedValue({ items: [] });
  requests.withdraw.mockResolvedValue({ id: 9, status: "WITHDRAWN" });
  queue.list.mockResolvedValue({ items: [] });
  queue.count.mockResolvedValue({ pending: 3 });
  queue.detail.mockResolvedValue({ request: { id: 9 } });
  decisions.decide.mockResolvedValue({ id: 9, status: "PARTLY_APPROVED" });
  decisions.approveMany.mockResolvedValue({ approved: [1, 2], skipped: [] });
  duplicates.checkDuplicates.mockResolvedValue({ candidates: [] });
  fieldVisits.addVisit.mockResolvedValue({ activityId: 77, accountId: 4 });
});

describe("client change routes", () => {
  it("lets an employee ask, list their own and withdraw", async () => {
    // Act
    const created = await call("post", "/client-changes", USERS.employee).send({ type: "REMOVE", accountId: 4, removalReason: "Closed" });
    const mine = await call("get", "/client-changes/mine?status=PENDING", USERS.employee);
    const withdrawn = await call("post", "/client-changes/9/withdraw", USERS.employee);
    const dup = await call("post", "/client-changes/check-duplicates", USERS.employee).send({ name: "Alpha" });

    // Assert
    expect(created.status).toBe(201);
    expect(created.body.message).toBe("Sent for approval.");
    expect(mine.status).toBe(200);
    expect(requests.listMine).toHaveBeenCalledWith(expect.objectContaining({ id: 30 }), expect.objectContaining({ status: "PENDING", pageSize: 15 }));
    expect(withdrawn.status).toBe(200);
    expect(dup.status).toBe(200);
  });

  it("keeps the approvers' screens from employees", async () => {
    // Act
    const list = await call("get", "/client-changes", USERS.employee);
    const decide = await call("post", "/client-changes/9/decide", USERS.employee).send({ decision: "APPROVE" });

    // Assert
    expect(list.status).toBe(403);
    expect(decide.status).toBe(403);
  });

  it("lets a manager list, count, open, decide and approve many", async () => {
    // Act
    const list = await call("get", "/client-changes?type=NEW&duplicatesOnly=true", USERS.manager);
    const count = await call("get", "/client-changes/count", USERS.manager);
    const one = await call("get", "/client-changes/9", USERS.manager);
    const decided = await call("post", "/client-changes/9/decide", USERS.manager).send({ decision: "APPROVE", fields: ["phoneNumber"] });
    const many = await call("post", "/client-changes/approve", USERS.manager).send({ ids: [1, 2] });
    const badReject = await call("post", "/client-changes/9/decide", USERS.manager).send({ decision: "REJECT" });

    // Assert
    expect(list.status).toBe(200);
    expect(queue.list).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ type: "NEW", duplicatesOnly: true, status: "PENDING" }));
    expect(count.body.data).toEqual({ pending: 3 });
    expect(one.status).toBe(200);
    expect(decided.body.message).toBe("Approved in part.");
    expect(many.body.message).toBe("2 approved.");
    expect(badReject.status).toBe(400);
  });

  it("lets only admins save the rules, and everyone read them", async () => {
    // Act
    const read = await call("get", "/client-changes/rules", USERS.employee);
    const save = await call("put", "/client-changes/rules", USERS.manager).send({ rules: {} });

    // Assert
    expect(read.status).toBe(200);
    expect(read.body.data).toMatchObject({ enabled: true, approver: "MANAGER" });
    expect(save.status).toBe(403);
  });

  it("adds a visit during the day", async () => {
    // Act
    const res = await call("post", "/days/visits", USERS.employee).send({ accountId: 4 });

    // Assert
    expect(res.status).toBe(201);
    expect(fieldVisits.addVisit).toHaveBeenCalledWith(expect.objectContaining({ user: expect.objectContaining({ id: 30 }) }), { accountId: 4 });
  });
});
