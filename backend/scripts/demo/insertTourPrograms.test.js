/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { insertTourPrograms, programRows, areaIdsOf } = require("./insertTourPrograms");
const { localAt } = require("./insertTourExtras");
const { compileNamed } = require("../../src/config/namedParams");

const at = (date, minutes) => ({ date, minutes });
const CLIENTS = [
  { key: 0, branch: 0, area: 0 }, { key: 1, branch: 0, area: 0 }, { key: 2, branch: 0, area: 1 },
];
const CURRENT = {
  repKey: "r0",
  month: "2026-12",
  status: "APPROVED",
  linkVisits: true,
  createVisits: false,
  created: at("2026-11-19", 600),
  submitted: at("2026-11-26", 700),
  opened: at("2026-11-27", 600),
  reviewed: at("2026-11-27", 600),
  reviewedByKey: "m0",
  reviewNote: null,
  days: [{ date: "2026-12-18", clientKeys: [0, 2], jointKey: "m0" }, { date: "2026-12-19", clientKeys: [1], jointKey: null }],
  comments: [],
  events: [{ event: "CREATED", at: at("2026-11-19", 600), byKey: "r0" }, { event: "APPROVED", at: at("2026-11-27", 600), byKey: "m0" }],
};
const NEXT = {
  ...CURRENT,
  month: "2027-01",
  status: "SENT_BACK",
  linkVisits: false,
  createVisits: false,
  reviewNote: "Fix it",
  days: [{ date: "2027-01-04", clientKeys: [1], jointKey: null }],
  comments: [{
    date: "2027-01-04", body: "Add one", byKey: "m0", at: at("2026-12-15", 600),
  }],
  events: [{
    event: "SENT_BACK", at: at("2026-12-15", 600), byKey: "m0", note: "Fix it",
  }],
};
const APPROVED_NEXT = {
  ...NEXT, repKey: "r1", status: "APPROVED", createVisits: true, reviewNote: null, comments: [], events: [], submitted: null, opened: null, reviewed: null,
};

function planWith(programs, changeRequests = []) {
  return {
    clients: CLIENTS,
    tourPrograms: { rules: { minVisitsPerDay: 4 }, programs, changeRequests },
  };
}

const CTX = {
  company: { id: 2, time_zone: "Asia/Kolkata", today: "2026-12-17" },
  userIds: new Map([["m0", 20], ["r0", 30], ["r1", 31]]),
  typeId: 7,
  clientIds: [100, 101, 102],
};
const PLACE = { areaOf: (c) => ({ "0:0": 40, "0:1": 41 })[`${c.branch}:${c.area}`] };

// A transaction that answers by the SQL it is given and records every call.
function fakeTx({ programs = true } = {}) {
  const calls = [];
  let nextId = 500;
  const newId = () => {
    nextId += 1;
    return nextId;
  };
  const answers = [
    [/INSERT INTO tour_programs/, (p) => (programs ? JSON.parse(p.rows).map((r) => ({ id: newId(), user_id: r.user_id, month: r.plan_month.slice(0, 7) })) : [])],
    [/INSERT INTO tour_program_days/, (p) => JSON.parse(p.rows).map((r) => ({ id: newId(), tour_program_id: r.program_id, work_date: r.day }))],
    [/SELECT id, name FROM day_types/, () => [{ id: 9, name: "Field work" }]],
    [/SELECT id, name FROM areas/, () => [{ id: 40, name: "Andheri" }, { id: 41, name: "Bandra" }]],
    [/INSERT INTO activities/, (p) => p.dayIds.map((id) => ({ id: id + 1000 }))],
  ];
  const query = async (text, params = {}) => {
    calls.push({ text, params });
    compileNamed(text, params);
    const match = answers.find(([pattern]) => pattern.test(text));
    const rows = match ? match[1](params) : [];
    return { rows, rowCount: /UPDATE activities a SET tour_program_day_id/.test(text) ? 5 : rows.length };
  };
  const find = (pattern) => calls.find((c) => pattern.test(c.text));
  return { query, calls, find };
}

describe("insertTourPrograms", () => {
  it("writes plans, days with areas and clients, links this month's visits and adds the extras", async () => {
    // Arrange
    const tx = fakeTx();
    const changeRequests = [{
      repKey: "r0", month: "2026-12", date: "2026-12-18", reasonCode: "ROUTE_CHANGE", note: "Road works", beforeKeys: [0, 2], clientKeys: [0, 1], at: at(CTX.company.today, 600),
    }, {
      repKey: "r9", month: "2026-12", date: "2026-12-18", reasonCode: "OTHER", note: null, beforeKeys: [0], clientKeys: [1], at: at(CTX.company.today, 600),
    }];

    // Act
    const result = await insertTourPrograms(tx, CTX, planWith([CURRENT, NEXT], changeRequests), PLACE);

    // Assert
    expect(result).toEqual({
      programs: 2, days: 3, linkedVisits: 5, createdVisits: 0, changeRequests: 1,
    });
    expect(tx.find(/INSERT INTO tour_program_rules/).params).toEqual({ companyId: 2, minVisitsPerDay: 4, userId: 20 });
    const days = JSON.parse(tx.find(/INSERT INTO tour_program_days/).params.rows);
    expect(days[0]).toEqual({
      program_id: 501, day: "2026-12-18", joint_user_id: 20, user_id: 30,
    });
    expect(tx.find(/INSERT INTO tour_program_days/).params.dayTypeId).toBe(9);
    const areas = JSON.parse(tx.find(/INSERT INTO tour_program_day_areas/).params.rows);
    expect(areas.map((a) => [a.day_id, a.ref_id])).toEqual([[503, 40], [503, 41], [504, 40], [505, 40]]);
    const clients = JSON.parse(tx.find(/INSERT INTO tour_program_day_clients/).params.rows);
    expect(clients.map((c) => [c.day_id, c.ref_id, c.sort_order])).toEqual([[503, 100, 1], [503, 102, 2], [504, 101, 1], [505, 101, 1]]);
    expect(tx.find(/UPDATE activities a SET tour_program_day_id/).params).toMatchObject({ programIds: [501], timeZone: "Asia/Kolkata" });
    const comments = JSON.parse(tx.find(/INSERT INTO tour_program_comments/).params.rows);
    expect(comments).toEqual([{
      program_id: 502, day: "2027-01-04", body: "Add one", by_id: 20, at_day: "2026-12-15", at_min: 600,
    }]);
    const changes = JSON.parse(tx.find(/INSERT INTO tour_program_change_requests/).params.rows);
    expect(changes).toEqual([expect.objectContaining({
      program_id: 501,
      area_ids: [40],
      account_ids: [100, 101],
      before: {
        dayTypeId: 9, name: "Field work", areas: ["Andheri", "Bandra"], accountIds: [100, 102],
      },
      by_id: 30,
    })]);
    const events = JSON.parse(tx.find(/INSERT INTO tour_program_events/).params.rows);
    expect(events.map((e) => [e.program_id, e.event, e.by_id, e.day])).toEqual([
      [501, "CREATED", 30, null], [501, "APPROVED", 20, null], [502, "SENT_BACK", 20, null], [501, "CHANGE_REQUESTED", 30, "2026-12-18"],
    ]);
    expect(events[2]).toMatchObject({ note: "Fix it", plan_month: "2027-01-01", user_id: 30 });
  });

  it("gives next month's approved plans their own planned visits and cancels the others", async () => {
    // Arrange
    const tx = fakeTx();

    // Act
    const result = await insertTourPrograms(tx, CTX, planWith([APPROVED_NEXT]), PLACE);

    // Assert
    expect(result).toMatchObject({ programs: 1, createdVisits: 1, linkedVisits: 0 });
    expect(tx.find(/INSERT INTO activities/).params).toMatchObject({
      companyId: 2, dayIds: [502], today: "2026-12-17", activityTypeId: 7, actorId: 20,
    });
    expect(tx.find(/SET status = 'Cancelled'/).params).toMatchObject({ userId: 31, planMonth: "2027-01-01" });
    expect(tx.find(/UPDATE activities a SET tour_program_day_id/)).toBeUndefined();
  });

  it("writes nothing without plans, and stops when no plan row comes back", async () => {
    // Arrange
    const empty = fakeTx();
    const lost = fakeTx({ programs: false });

    // Act
    const none = await insertTourPrograms(empty, CTX, planWith([]), PLACE);
    const missing = await insertTourPrograms(lost, CTX, planWith([CURRENT]), PLACE);
    const noTours = await insertTourPrograms(empty, CTX, { clients: [] }, PLACE);

    // Assert
    const zero = {
      programs: 0, days: 0, linkedVisits: 0, createdVisits: 0, changeRequests: 0,
    };
    expect(none).toEqual(zero);
    expect(missing).toEqual(zero);
    expect(noTours).toEqual(zero);
    expect(empty.calls).toHaveLength(0);
    expect(lost.find(/INSERT INTO tour_program_days/)).toBeUndefined();
  });

  it("maps plan times and reviewers to rows, and areas once per day", () => {
    // Act
    const rows = programRows(CTX, planWith([CURRENT, { ...NEXT, submitted: null, reviewed: null }]).tourPrograms);

    // Assert
    expect(rows[0]).toEqual({
      user_id: 30, plan_month: "2026-12-01", status: "APPROVED", sent_day: "2026-11-26", sent_min: 700, open_day: "2026-11-27", open_min: 600, reviewer: 20, review_day: "2026-11-27", review_min: 600, review_note: null, created_day: "2026-11-19", created_min: 600,
    });
    expect(rows[1]).toMatchObject({
      sent_day: null, sent_min: null, reviewer: null, review_day: null,
    });
    expect(areaIdsOf({ clients: CLIENTS }, PLACE, [0, 1, 2])).toEqual([40, 41]);
    expect(areaIdsOf({ clients: CLIENTS }, { areaOf: () => null }, [0])).toEqual([]);
    expect(localAt("r.d", "r.m")).toMatch(/LEAST\(now\(\),\s+\(r\.d \+ make_interval\(mins => r\.m\)\) AT TIME ZONE @timeZone\)/);
  });
});
