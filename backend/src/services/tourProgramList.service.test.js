/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../repositories/tourPlanData.repository");
jest.mock("../repositories/tourProgramExtras.repository");
jest.mock("./tourContext");
jest.mock("./tourAccess", () => ({ ...jest.requireActual("./tourAccess"), peopleInScope: jest.fn() }));
jest.mock("./tourProgramLoad");

const tourPlanData = require("../repositories/tourPlanData.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const { tourContext } = require("./tourContext");
const { peopleInScope } = require("./tourAccess");
const { loadPrograms, loadOne } = require("./tourProgramLoad");
const { list } = require("./tourProgramList.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CTX = { companyId: 2, today: "2026-12-18", rules: { sendByDay: 25 } };
const person = (id, name, extra = {}) => ({
  id, name, person: { id, name }, email: `${id}@x.test`, branch_id: 1, designation_id: 2, ...extra,
});
const program = (status, warningCount = 0, extra = {}) => ({
  id: status === "NOT_STARTED" ? null : 1,
  status,
  totals: {
    plannedDays: 3, workingDays: 26, fieldDays: 2, plannedVisits: 20, warningCount,
  },
  coverage: { pct: 70 },
  submittedAt: null,
  sentLate: false,
  reviewedAt: null,
  reviewer: { id: 20 },
  ...extra,
});

beforeEach(() => {
  tourContext.mockResolvedValue(CTX);
  peopleInScope.mockResolvedValue([
    person(31, "Ann"), person(32, "Bob", { branch_id: 9 }), person(33, "Cid", { email: null }), person(34, "Dee"), person(35, "Eli"),
  ]);
  loadPrograms.mockResolvedValue(new Map([
    [31, program("SUBMITTED", 0, { submittedAt: "2026-12-10T00:00:00.000Z" })],
    [32, program("SUBMITTED", 2, { submittedAt: "2026-12-09T00:00:00.000Z" })],
    [33, program("NOT_STARTED")],
    [34, program("APPROVED")],
    [35, program("SENT_BACK", 1)],
  ]));
});

describe("tourProgramList.list", () => {
  it("lists the reviewer's people with counts, kpis and their own month", async () => {
    // Arrange
    tourPlanData.people.mockResolvedValue([person(20, "Max", { role_code: "MANAGER" })]);
    loadOne.mockResolvedValue(program("DRAFT"));
    extras.teamJointFor.mockResolvedValue([{ work_date: "2027-01-05", person: { id: 31 } }]);

    // Act
    const result = await list(USERS.manager, {});

    // Assert
    expect(result).toMatchObject({
      month: "2027-01",
      deadline: "2026-12-25",
      daysLeft: 7,
      teamSize: 5,
      total: 5,
      page: 1,
      pageSize: 15,
      counts: {
        ALL: 5, SUBMITTED: 2, APPROVED: 1, SENT_BACK: 1, DRAFT: 0, NOT_STARTED: 1,
      },
      kpis: {
        submitted: 2, submittedNoWarnings: 1, approved: 1, approvedNames: ["Dee"], sentBack: 1, sentBackNames: ["Eli"], notSent: 1, drafts: 0, notStarted: 1,
      },
      own: {
        id: 1, status: "DRAFT", plannedDays: 3, reviewer: { id: 20 }, teamJointDays: [{ date: "2027-01-05", user: { id: 31 } }],
      },
    });
    expect(result.items.map((i) => i.user.name)).toEqual(["Bob", "Ann", "Eli", "Cid", "Dee"]);
    expect(result.items[0]).toMatchObject({ canReview: true, canRemind: false, warningCount: 2 });
    expect(result.items.find((i) => i.user.name === "Cid")).toMatchObject({ coveragePct: null, warningCount: null, canRemind: false });
    expect(result.items.find((i) => i.user.name === "Eli").canRemind).toBe(true);
    expect(result.items[0].meta).toBeUndefined();
  });

  it("filters by tab, branch, designation, name and warnings and pages", async () => {
    // Act
    const tab = await list(USERS.admin, { tab: "SUBMITTED", month: "2027-01" });
    const branch = await list(USERS.admin, { branchId: 9 });
    const search = await list(USERS.admin, { search: " an ", designationId: 2 });
    const warnings = await list(USERS.admin, { onlyWarnings: true, page: 2, pageSize: 1 });

    // Assert
    expect(tab.items.map((i) => i.user.id)).toEqual([32, 31]);
    expect(tab.counts.ALL).toBe(5);
    expect(tab.own).toBeNull();
    expect(branch.items.map((i) => i.user.id)).toEqual([32]);
    expect(search.items.map((i) => i.user.id)).toEqual([31]);
    expect(warnings).toMatchObject({ total: 2, page: 2 });
    expect(warnings.items.map((i) => i.user.id)).toEqual([35]);
  });

  it("has no own card for a manager who is not a planner", async () => {
    // Arrange
    tourPlanData.people.mockResolvedValue([]);

    // Act
    const result = await list(USERS.manager, { month: "2026-11" });

    // Assert
    expect(result.own).toBeNull();
    expect(result.items.every((i) => !i.canRemind)).toBe(true);
  });
});
