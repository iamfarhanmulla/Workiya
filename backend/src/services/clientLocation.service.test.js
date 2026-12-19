/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/clientChangeRequest.repository");
jest.mock("../repositories/clientChangeData.repository");
jest.mock("../repositories/clientLocation.repository");
jest.mock("./clientChangeAudit");
jest.mock("./clientChangeRules.service");

const requestRepository = require("../repositories/clientChangeRequest.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const locationRepository = require("../repositories/clientLocation.repository");
const { logChange } = require("./clientChangeAudit");
const rulesService = require("./clientChangeRules.service");
const requests = require("./clientChangeRequest.service");
const service = require("./clientLocation.service");
const { DEFAULT_CLIENT_CHANGE_RULES: RULES } = require("../constants/clientChanges");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const UNTAGGED = {
  id: 4, list_status: "LISTED", name: "Alpha", latitude: null, longitude: null, address: "1 Main Road",
};
const TAGGED = { ...UNTAGGED, latitude: "19.1000000", longitude: "72.9000000" };
const VISIT = {
  id: 70, account_id: 4, assigned_to: 30, status: "InProgress", done_today: false,
};
const BODY = {
  type: "LOCATION", accountId: 4, activityId: 70, latitude: 19.1, longitude: 72.9, accuracyM: 12.4,
};
const ROW = {
  id: 9, request_type: "LOCATION", status: "PENDING", account_id: 4, requested_by: 30, created_at: "2026-12-19T05:00:00Z", activity_id: 70,
};

beforeEach(() => {
  rulesService.rulesFor.mockResolvedValue({ ...RULES });
  dataRepository.findAccount.mockResolvedValue(UNTAGGED);
  locationRepository.findVisit.mockResolvedValue(VISIT);
  locationRepository.pendingFor.mockResolvedValue(null);
  locationRepository.evidence.mockResolvedValue({
    with_gps: 4, near: 4, max_near: 80, last3_near: true,
  });
  locationRepository.nearestClient.mockResolvedValue({ id: 8, name: "Beta", distance_m: 240 });
  requestRepository.insert.mockResolvedValue(9);
  requestRepository.findById.mockImplementation(async () => {
    const { changes, reason } = requestRepository.insert.mock.calls[0][1];
    return { ...ROW, changes, reason };
  });
});

describe("asking for a client location", () => {
  it("asks for a first location with the evidence and audits it", async () => {
    // Act
    const result = await requests.create(CONTEXT, BODY);

    // Assert
    expect(requestRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: "LOCATION", accountId: 4, activityId: 70, source: "VISIT",
    }));
    expect(result.request.location).toEqual({
      kind: "FIRST",
      latitude: 19.1,
      longitude: 72.9,
      accuracyM: 12,
      from: null,
      address: null,
      distanceFromSavedM: null,
      checks: [],
      evidence: {
        near: 4, withGps: 4, maxNearM: 80, last3Near: true,
      },
      nearestClient: { id: 8, name: "Beta", distanceM: 240 },
    });
    expect(result.request.needsLook).toBe(false);
    expect(locationRepository.saveLocation).not.toHaveBeenCalled();
    expect(logChange).toHaveBeenCalledWith(CONTEXT, "CLIENT_LOCATION_REQUESTED", expect.objectContaining({ entityId: 9 }));
  });

  it("saves a first location at once when the rules need no approval", async () => {
    // Arrange
    rulesService.rulesFor.mockResolvedValue({ ...RULES, firstTagNeedsApproval: false });

    // Act
    await requests.create(CONTEXT, BODY);

    // Assert
    expect(locationRepository.markSaved).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, accountId: 4, userId: 30, id: 9,
    });
    expect(locationRepository.saveLocation).toHaveBeenCalledWith(expect.anything(), { companyId: 2, accountId: 4, userId: 30 }, expect.objectContaining({ latitude: 19.1, longitude: 72.9, address: null }));
    expect(logChange).toHaveBeenCalledWith(CONTEXT, "CLIENT_LOCATION_SAVED", expect.anything());
  });

  it("asks for a move with a reason, the distance from the saved spot and the checks", async () => {
    // Arrange
    dataRepository.findAccount.mockResolvedValue(TAGGED);
    locationRepository.nearestClient.mockResolvedValue({ id: 8, name: "Beta", distance_m: 9 });

    // Act
    const result = await requests.create(CONTEXT, {
      ...BODY, latitude: 19.11, accuracyM: 70, reason: "Clinic moved", address: " 2 New Road ",
    });

    // Assert
    expect(result.request.location).toMatchObject({
      kind: "MOVE", from: { latitude: 19.1, longitude: 72.9 }, address: "2 New Road", distanceFromSavedM: 1112, checks: ["WEAK_GPS", "NEAR_CLIENT"],
    });
    expect(result.request.needsLook).toBe(true);
    expect(result.request.reason).toBe("Clinic moved");
  });

  it.each([
    ["a move without a reason", () => dataRepository.findAccount.mockResolvedValue(TAGGED), 400],
    ["someone else's visit", () => locationRepository.findVisit.mockResolvedValue({ ...VISIT, assigned_to: 31 }), 400],
    ["a visit to another client", () => locationRepository.findVisit.mockResolvedValue({ ...VISIT, account_id: 5 }), 400],
    ["a visit done on another day", () => locationRepository.findVisit.mockResolvedValue({ ...VISIT, status: "Completed" }), 400],
    ["a client waiting for approval", () => dataRepository.findAccount.mockResolvedValue({ ...UNTAGGED, list_status: "PENDING" }), 404],
    ["a location already waiting", () => locationRepository.pendingFor.mockResolvedValue({ id: 3 }), 409],
    ["tagging switched off", () => rulesService.rulesFor.mockResolvedValue({ ...RULES, allowTag: false }), 403],
  ])("refuses %s", async (name, arrange, status) => {
    // Arrange
    arrange();

    // Act
    const error = await requests.create(CONTEXT, BODY).catch((e) => e);

    // Assert
    expect(error.status).toBe(status);
    expect(requestRepository.insert).not.toHaveBeenCalled();
  });

  it("accepts a visit done today", async () => {
    // Arrange
    locationRepository.findVisit.mockResolvedValue({ ...VISIT, status: "Completed", done_today: true });

    // Act
    const result = await requests.create(CONTEXT, BODY);

    // Assert
    expect(result.request.type).toBe("LOCATION");
  });
});

describe("checksOf", () => {
  it("leaves out the near-client check when its distance is 0", () => {
    // Act
    const checks = service.checksOf({ accuracyM: 10 }, { distanceM: 0 }, { ...RULES, nearClientWarnM: 0 });

    // Assert
    expect(checks).toEqual([]);
  });
});

describe("prepareLocation", () => {
  const ctx = { target: { companyId: 2, accountId: 4, userId: 20 } };
  const row = { ...ROW, changes: { latitude: 19.11, longitude: 72.9, address: "2 New Road" } };

  it("saves the spot and, when asked, the new address", async () => {
    // Act
    const plan = service.prepareLocation(ctx, row, TAGGED, { decision: "APPROVE", updateAddress: true });
    await plan.run("tx");

    // Assert
    expect(plan).toMatchObject({
      status: "APPROVED",
      appliedFields: ["latitude", "longitude", "address"],
      before: { latitude: 19.1, longitude: 72.9, address: "1 Main Road" },
      after: { latitude: 19.11, longitude: 72.9, address: "2 New Road" },
    });
    expect(locationRepository.saveLocation).toHaveBeenCalledWith("tx", ctx.target, { latitude: 19.11, longitude: 72.9, address: "2 New Road" });
  });

  it("keeps the address unless asked, rejects without saving and never merges", async () => {
    // Act
    const approved = service.prepareLocation(ctx, row, TAGGED, { decision: "APPROVE" });
    const rejected = service.prepareLocation(ctx, row, TAGGED, { decision: "REJECT", note: "No" });
    await rejected.run("tx");
    const merge = (() => {
      try {
        return service.prepareLocation(ctx, row, TAGGED, { decision: "MERGE" });
      } catch (e) {
        return e;
      }
    })();

    // Assert
    expect(approved.appliedFields).toEqual(["latitude", "longitude"]);
    expect(rejected.status).toBe("REJECTED");
    expect(locationRepository.saveLocation).not.toHaveBeenCalled();
    expect(merge.status).toBe(400);
  });
});
