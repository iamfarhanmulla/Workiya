/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../repositories/tourPlanData.repository");

const tourPlanData = require("../repositories/tourPlanData.repository");
const { toChangeRequests, diffOf } = require("./tourChangeDto");

const ROW = {
  id: 4,
  user_id: 30,
  user_json: { id: 30, name: "Eve" },
  work_date: "2027-01-05",
  status: "PENDING",
  reason_code: "ROUTE_CHANGE",
  note: null,
  before_snapshot: {
    dayTypeId: 1, name: "Field work", areas: [{ id: 7, name: "Hill" }], accountIds: [1, 2],
  },
  after_day_type: "Field work",
  after_area_names: ["Lake"],
  account_ids: [2, 3],
  move_removed_to: "2027-01-06",
  created_at: new Date("2026-12-20T00:00:00Z"),
  decided_json: null,
  decided_at: null,
  decision_note: null,
};

describe("tourChangeDto", () => {
  it("shows before and after with added and removed clients and who may act", async () => {
    // Arrange
    tourPlanData.accountsByIds.mockResolvedValue([
      {
        id: 1, name: "Alpha", type_name: "Shop", category: "A", area_id: 7, area_name: "Hill",
      },
      { id: 3, name: "Gamma" },
    ]);

    // Act
    const [owner] = await toChangeRequests(2, [ROW], {
      viewerId: 30, today: "2027-01-01", mayDecide: () => false,
    });
    const [reviewer] = await toChangeRequests(2, [ROW], {
      viewerId: 20, today: "2027-01-01", mayDecide: () => true,
    });

    // Assert
    expect(tourPlanData.accountsByIds).toHaveBeenCalledWith(2, [1, 2, 3]);
    expect(owner).toMatchObject({
      id: 4,
      reasonText: "Area or route change",
      before: { dayType: "Field work", areas: ["Hill"], clients: 2 },
      after: { dayType: "Field work", areas: ["Lake"], clients: 2 },
      added: [{ id: 3, name: "Gamma", typeName: null }],
      removed: [{ id: 1, name: "Alpha", areaName: "Hill" }],
      moveRemovedTo: "2027-01-06",
      createdAt: "2026-12-20T00:00:00.000Z",
      canDecide: false,
      canCancel: true,
    });
    expect(reviewer).toMatchObject({ canDecide: true, canCancel: false });
  });

  it("handles an unplanned day before the change and unknown clients", async () => {
    // Arrange
    tourPlanData.accountsByIds.mockResolvedValue([]);
    const row = {
      ...ROW, before_snapshot: null, reason_code: "NEW", account_ids: null, status: "APPROVED",
    };

    // Act
    const [item] = await toChangeRequests(2, [row], {
      viewerId: 30, today: "2027-01-01", mayDecide: () => true,
    });

    // Assert
    expect(item.before).toEqual({ dayType: "Not planned", areas: [], clients: 0 });
    expect(item).toMatchObject({ reasonText: "NEW", canDecide: false, canCancel: false });
    expect(diffOf({ ...ROW, account_ids: [9] }).added).toEqual([9]);
    expect(diffOf({ before_snapshot: { accountIds: [9] }, account_ids: [] }).removed).toEqual([9]);
    const unknown = await toChangeRequests(2, [{ ...ROW, account_ids: [9] }], {
      viewerId: 1, today: "2027-01-01", mayDecide: () => true,
    });
    expect(unknown[0].added[0]).toMatchObject({ id: 9, name: "Unknown" });
    const seeded = await toChangeRequests(2, [{ ...ROW, before_snapshot: { name: "Field work", areas: ["Hill"] } }], {
      viewerId: 1, today: "2027-01-01", mayDecide: () => true,
    });
    expect(seeded[0].before).toEqual({ dayType: "Field work", areas: ["Hill"], clients: 0 });
  });
});
