/* eslint-disable @stylistic/max-len -- readable one-line fixture rows */
const { buildProgram, plannedDatesOf, groupBy } = require("./tourProgramBuild");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

const PERSON = {
  id: 30, person: { id: 30, name: "Eve" }, manager_json: { id: 20, name: "Max" }, role_code: "EMPLOYEE",
};
const CTX = {
  today: "2027-01-06", weekOff: [0], rules: { ...DEFAULT_TOUR_RULES, topCategoryIds: [] }, timeZone: "Asia/Kolkata",
};
const FIELD = {
  day_type_id: 1, dt_code: "FIELD", dt_name: "Field work", dt_icon: "route", dt_counts_as: "PRESENT", dt_visits_expected: true, dt_location_needed: true, dt_shown_to_reps: true, dt_sort_order: 1,
};
const HOLIDAY = {
  ...FIELD, day_type_id: 6, dt_code: "HOLIDAY", dt_name: "Holiday", dt_counts_as: "HOLIDAY", dt_visits_expected: false,
};
const CLIENTS = [
  {
    id: 1, name: "Alpha", needed: 2, assigned: true, areaId: 7, areaName: "Hill", typeCode: "SHOP", typeName: "Shop",
  },
  {
    id: 2, name: "Beta", needed: 1, assigned: true,
  },
];

function bundle(program, dayRows, extra = {}) {
  return {
    ctx: CTX,
    month: "2027-01",
    person: PERSON,
    program,
    days: dayRows,
    clients: CLIENTS,
    centres: new Map(),
    comments: [],
    pending: [],
    teamJoint: [],
    lastMonthVisits: 12,
    viewer: { id: 30, isOwner: true, mayReview: false },
    ...extra,
  };
}

const PROGRAM = {
  id: 5, status: "DRAFT", submitted_at: null, submitted_date: null, review_opened_at: null, reviewer_json: null, reviewed_at: null, review_note: null,
};

describe("tourProgramBuild.buildProgram", () => {
  it("builds a not started month with every date and no capabilities but edit", () => {
    // Act
    const program = buildProgram(bundle(null, []));

    // Assert
    expect(program).toMatchObject({
      id: null, month: "2027-01", status: "NOT_STARTED", user: { id: 30 }, reviewer: { id: 20 }, deadline: "2026-12-25", daysLeft: -12, sentLate: false, canEdit: true, canSend: false, canWithdraw: false, canReview: false,
    });
    expect(program.days).toHaveLength(31);
    expect(program.totals).toMatchObject({
      workingDays: 26, plannedDays: 0, weekOffs: 5, holidays: 0, lastMonthVisits: 12,
    });
    expect(program.warnings.filter((w) => w.code === "DAY_NOT_PLANNED")).toHaveLength(22);
  });

  it("builds planned days with clients, comments, change requests, joint working and done counts", () => {
    // Arrange
    const days = [
      {
        ...FIELD, id: 11, tour_program_id: 5, work_date: "2027-01-04", account_ids: [1, 2, 99], areas: [{ id: 7, name: "Hill" }], joint_json: { id: 20 }, note: "Early", done: 2,
      },
      {
        ...HOLIDAY, id: 12, tour_program_id: 5, work_date: "2027-01-26", account_ids: [], areas: [], done: 0,
      },
    ];
    const program = {
      ...PROGRAM, status: "APPROVED", submitted_date: "2026-12-27", reviewer_json: { id: 20 },
    };

    // Act
    const built = buildProgram(bundle(program, days, {
      comments: [{
        id: 3, work_date: "2027-01-04", body: "Ok", created_by: 20, created_at: new Date("2026-12-28T00:00:00Z"), by_json: { id: 20 },
      }],
      pending: [{ id: 8, work_date: "2027-01-04", status: "PENDING" }],
      teamJoint: [{ work_date: "2027-01-04", person: { id: 31 } }],
    }));

    // Assert
    const first = built.days.find((d) => d.date === "2027-01-04");
    expect(first).toMatchObject({
      planned: true, past: true, visits: 3, joint: { id: 20 }, note: "Early", done: 2, changeRequest: { id: 8, status: "PENDING" }, teamJoint: [{ id: 31 }],
    });
    expect(first.clients.map((c) => c.name)).toEqual(["Alpha", "Beta", "Unknown"]);
    expect(first.comments[0]).toMatchObject({ id: 3, canDelete: false });
    expect(first.dayType).toMatchObject({ code: "FIELD", visitsExpected: true });
    expect(built.totals).toMatchObject({
      holidays: 1, workingDays: 25, plannedDays: 1, fieldDays: 1, plannedVisits: 3,
    });
    expect(built).toMatchObject({
      sentLate: true, reviewedBy: { id: 20 }, canEdit: false, canRequestChange: true, canEditApprovedFreely: false,
    });
  });

  it("lets the owner send and withdraw, and a reviewer review", () => {
    // Arrange
    const days = [{
      ...FIELD, id: 11, tour_program_id: 5, work_date: "2027-01-07", account_ids: [1], areas: [], done: 0,
    }];

    // Act
    const draft = buildProgram(bundle(PROGRAM, days));
    const sent = buildProgram(bundle({ ...PROGRAM, status: "SUBMITTED" }, days));
    const opened = buildProgram(bundle({ ...PROGRAM, status: "SUBMITTED", review_opened_at: new Date() }, days));
    const reviewer = buildProgram(bundle({ ...PROGRAM, status: "SUBMITTED" }, days, { viewer: { id: 20, isOwner: false, mayReview: true } }));
    const freely = buildProgram(bundle({ ...PROGRAM, status: "APPROVED" }, days, { ctx: { ...CTX, rules: { ...CTX.rules, changeMode: "FREELY" } } }));

    // Assert
    expect(draft).toMatchObject({ canEdit: true, canSend: true });
    expect(sent).toMatchObject({ canEdit: false, canSend: false, canWithdraw: true });
    expect(opened.canWithdraw).toBe(false);
    expect(reviewer).toMatchObject({ canReview: true, canEdit: false });
    expect(freely).toMatchObject({ canEdit: true, canEditApprovedFreely: true, canRequestChange: false });
    expect(draft.days.find((d) => d.date === "2027-01-07").done).toBeNull();
  });

  it("groups rows and collects planned dates", () => {
    // Act / Assert
    expect(plannedDatesOf([{ work_date: "a", account_ids: [1] }, { work_date: "b", account_ids: [1, 2] }, { work_date: "c" }]))
      .toEqual(new Map([[1, ["a", "b"]], [2, ["b"]]]));
    expect(groupBy([{ k: 1 }, { k: 1 }, { k: 2 }], "k").get(1)).toHaveLength(2);
  });
});
