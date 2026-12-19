/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../repositories/clientChangeRequest.repository");
jest.mock("../repositories/clientChangeQueue.repository");
jest.mock("../repositories/clientChangeData.repository");
jest.mock("../repositories/clientChangeInfo.repository");
jest.mock("./clientChangeRules.service");
jest.mock("./clientChangeAccess");
jest.mock("./clientDuplicates.service");
jest.mock("../repositories/clientLocation.repository");
jest.mock("../repositories/clientLocationKpis.repository");
jest.mock("./dayRules.service");

const requestRepository = require("../repositories/clientChangeRequest.repository");
const queueRepository = require("../repositories/clientChangeQueue.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const infoRepository = require("../repositories/clientChangeInfo.repository");
const rulesService = require("./clientChangeRules.service");
const access = require("./clientChangeAccess");
const duplicates = require("./clientDuplicates.service");
const locationRepository = require("../repositories/clientLocation.repository");
const locationKpisRepository = require("../repositories/clientLocationKpis.repository");
const dayRules = require("./dayRules.service");
const service = require("./clientChangeQueue.service");
const { DEFAULT_CLIENT_CHANGE_RULES: RULES } = require("../constants/clientChanges");
const { USERS } = require("../../test/helpers/apiHarness");

const QUERY = { status: "PENDING", page: 1, pageSize: 15 };
const ROW = {
  id: 9, request_type: "EDIT", status: "PENDING", account_id: 4, requested_by: 30, changes: { categoryId: { from: 5, to: 6 } },
};

beforeEach(() => {
  rulesService.rulesFor.mockResolvedValue(RULES);
  access.queueScope.mockReturnValue({ teamManagerId: 20, exceptUserId: 20 });
  access.mayDecide.mockResolvedValue(true);
  requestRepository.findById.mockResolvedValue(ROW);
  requestRepository.decidedForAccount.mockResolvedValue([]);
  dataRepository.findAccount.mockResolvedValue({
    id: 4, name: "Alpha", category_visits: 2, list_status: "LISTED",
  });
  infoRepository.futureVisitDates.mockResolvedValue([{ date: "2026-12-22" }]);
  infoRepository.categoryVisits.mockResolvedValue(3);
  infoRepository.visitStats.mockResolvedValue({ visits: 19, months: 6 });
  dayRules.getRules.mockResolvedValue({ farVisitMeters: 500 });
  locationKpisRepository.locationKpis.mockResolvedValue({
    waiting: 3, first: 2, move: 1, needs_look: 1, total: 40, tagged: 31, far_visits: 6,
  });
});

describe("clientChangeQueue.list and count", () => {
  it("returns rows, counts by type and the cards", async () => {
    // Arrange
    queueRepository.list.mockResolvedValue({ rows: [ROW], total: 1, byType: [{ request_type: "EDIT", n: 1 }] });
    queueRepository.kpis.mockResolvedValue({
      waiting: 1, by_type: { EDIT: 1 }, over_days: 0, oldest_days: 2, oldest_names: ["Eve"], duplicates: 0, approved_month: 3, rejected_month: 1,
    });

    // Act
    const result = await service.list(USERS.manager, QUERY);

    // Assert
    expect(queueRepository.list).toHaveBeenCalledWith(2, { teamManagerId: 20, exceptUserId: 20 }, QUERY);
    expect(result).toMatchObject({
      total: 1,
      counts: {
        NEW: 0, EDIT: 1, REMOVE: 0, ALL: 1,
      },
      kpis: {
        waiting: 1,
        waitingByType: {
          NEW: 0, EDIT: 1, REMOVE: 0, LOCATION: 0,
        },
        over3Days: 0,
        oldestDays: 2,
        oldestNames: ["Eve"],
        possibleDuplicates: 0,
        doneThisMonth: { approved: 3, rejected: 1 },
      },
      locationKpis: {
        waiting: 3, waitingByKind: { FIRST: 2, MOVE: 1 }, needsLook: 1, clientsWithLocation: 31, clientsTotal: 40, farVisitsThisMonth: 6, farVisitMeters: 500,
      },
    });
    expect(locationKpisRepository.locationKpis).toHaveBeenCalledWith(2, { teamManagerId: 20, exceptUserId: 20 }, 500);
  });

  it("returns an empty list and zero count to someone who decides nothing", async () => {
    // Arrange
    access.queueScope.mockReturnValue(null);

    // Act
    const result = await service.list(USERS.employee, QUERY);
    const count = await service.count(USERS.employee, {});

    // Assert
    expect(result).toMatchObject({ items: [], total: 0, kpis: { waiting: 0 } });
    expect(count).toEqual({ pending: 0 });
    expect(queueRepository.list).not.toHaveBeenCalled();
  });

  it("counts waiting requests for the badge", async () => {
    // Arrange
    queueRepository.pendingCount.mockResolvedValue(14);

    // Act / Assert
    expect(await service.count(USERS.manager, {})).toEqual({ pending: 14 });
  });
});

describe("clientChangeQueue.detail", () => {
  it("shows the request with its client, effect and history", async () => {
    // Act
    const detail = await service.detail(USERS.manager, 9);

    // Assert
    expect(detail).toMatchObject({
      request: { id: 9, type: "EDIT" },
      mayDecide: true,
      client: { id: 4, name: "Alpha" },
      candidates: [],
      effect: { plannedVisitsAffected: [{ date: "2026-12-22" }], visitsNeededFrom: 2, visitsNeededTo: 3 },
      history: { requests: [], visitsLast6Months: 19, monthsWithVisits: 6 },
    });
    expect(duplicates.findCandidates).not.toHaveBeenCalled();
  });

  it("checks duplicates of a new client live", async () => {
    // Arrange
    requestRepository.findById.mockResolvedValue({ ...ROW, request_type: "NEW", changes: {} });
    duplicates.findCandidates.mockResolvedValue([{ id: 7, reason: "SAME_PHONE" }]);

    // Act
    const detail = await service.detail(USERS.manager, 9);

    // Assert
    expect(detail.candidates).toEqual([{ id: 7, reason: "SAME_PHONE" }]);
    expect(detail.effect.visitsNeededTo).toBe(2);
  });

  it("adds the recent check-ins of a location request with their distance from the new spot", async () => {
    // Arrange
    requestRepository.findById.mockResolvedValue({
      ...ROW,
      request_type: "LOCATION",
      changes: {
        kind: "FIRST", latitude: 19.1, longitude: 72.9, accuracyM: 12, checks: [],
      },
    });
    locationRepository.recentCheckIns.mockResolvedValue([
      {
        latitude: "19.1003", longitude: "72.9", at: "2026-12-18T05:00:00Z", by_name: "Eve",
      },
    ]);

    // Act
    const detail = await service.detail(USERS.manager, 9);

    // Assert
    expect(locationRepository.recentCheckIns).toHaveBeenCalledWith(2, 4, 20);
    expect(detail.request.location).toMatchObject({ kind: "FIRST", accuracyM: 12, checks: [] });
    expect(detail.checkIns).toEqual([{
      latitude: 19.1003, longitude: 72.9, at: "2026-12-18T05:00:00.000Z", byName: "Eve", distanceFromNewM: 33,
    }]);
  });

  it("lets the requester open their own and hides it from others", async () => {
    // Arrange
    access.mayDecide.mockResolvedValue(false);

    // Act
    const own = await service.detail(USERS.employee, 9);
    const other = await service.detail({ ...USERS.employee, id: 31 }, 9).catch((e) => e);

    // Assert
    expect(own.mayDecide).toBe(false);
    expect(other.status).toBe(404);
  });
});
