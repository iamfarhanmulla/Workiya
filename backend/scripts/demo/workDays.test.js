/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { buildDemoPlan, summarize, describePlan } = require("./plan");
const { workDates, SENT_BACK_NOTE } = require("./workDays");
const { insertWorkDays, dayRows } = require("./insertWorkDays");
const { mockDb, rows } = require("../../test/helpers/mockDb");
const { dayKm } = require("../../src/services/dayKm");

const TODAY = "2026-12-17"; // a Thursday
const affected0 = () => ({ rows: [], rowCount: 0 });

function planAt(nowMinutes, companyId = 1) {
  return buildDemoPlan({
    companyId,
    companyKey: "acme",
    industry: "PHARMA",
    features: { categories: true },
    today: TODAY,
    nowMinutes,
    taken: { usernames: new Set(), emails: new Set() },
  });
}

describe("demo work days", () => {
  it("covers every rep on the visit dates, Monday to Saturday, up to today", () => {
    // Act
    const { workDays, reps } = planAt(780);

    // Assert
    const dates = workDates(TODAY);
    expect(dates[0]).toBe("2026-10-22");
    expect(dates[dates.length - 1]).toBe(TODAY);
    expect(dates.some((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0)).toBe(false);
    reps.forEach((rep) => {
      const mine = workDays.filter((d) => d.repKey === rep.key);
      expect(mine.length).toBe(dates.length);
    });
    expect(workDays.every((d) => d.date <= TODAY)).toBe(true);
  });

  it("starts field days 9:00-10:30 with a few late starts and ends them 18:00-19:30", () => {
    // Act
    const field = planAt(780).workDays.filter((d) => d.type === "FIELD");

    // Assert
    field.forEach((d) => expect(d.startMinutes).toBeGreaterThanOrEqual(540));
    const late = field.filter((d) => d.startMinutes > 630);
    expect(late.length).toBeGreaterThan(0);
    expect(late.length).toBeLessThan(field.length * 0.25);
    field.filter((d) => d.status !== "IN_PROGRESS" && !d.autoClosed).forEach((d) => {
      expect(d.endMinutes).toBeGreaterThanOrEqual(1080);
      expect(d.endMinutes).toBeLessThanOrEqual(1170);
    });
  });

  it("approves older days, leaves the last two days for review, one sent back, one auto-closed, two leaves", () => {
    // Act
    const { workDays, reps } = planAt(780);

    // Assert
    const past = workDays.filter((d) => d.date < TODAY);
    const byStatus = (status) => past.filter((d) => d.status === status);
    expect(byStatus("SENT_BACK")).toHaveLength(1);
    expect(byStatus("SENT_BACK")[0]).toMatchObject({ repKey: reps[0].key, reviewNote: SENT_BACK_NOTE });
    expect(byStatus("AUTO_CLOSED")).toHaveLength(1);
    expect(byStatus("AUTO_CLOSED")[0]).toMatchObject({
      repKey: reps[reps.length - 1].key, autoClosed: true, endMinutes: 1439, sentMinutes: null, end: null,
    });
    expect(past.filter((d) => d.type === "LEAVE")).toHaveLength(2);
    expect(past.filter((d) => d.date >= "2026-12-15").every((d) => ["SUBMITTED", "AUTO_CLOSED"].includes(d.status))).toBe(true);
    expect(past.filter((d) => d.date < "2026-12-12" && d.type === "FIELD").every((d) => ["APPROVED", "SENT_BACK"].includes(d.status))).toBe(true);
  });

  it("starts each field day before its first visit and ends it after its last", () => {
    // Act
    const { workDays, visits } = planAt(780);

    // Assert
    workDays.filter((d) => d.type === "FIELD" && d.date < TODAY && !d.autoClosed).forEach((d) => {
      const done = visits.filter((v) => v.repKey === d.repKey && v.date === d.date && v.status === "Completed");
      done.forEach((v) => {
        expect(d.startMinutes).toBeLessThan(v.slot);
        expect(d.endMinutes).toBeGreaterThan(v.slot + v.minutes);
      });
    });
  });

  it("works km out from all of the day's visit points, start to end", () => {
    // Act
    const { workDays, visits, clients } = planAt(780);

    // Assert
    const day = workDays.find((d) => d.type === "FIELD" && d.status === "APPROVED" && d.kmReported === null);
    const points = visits.filter((v) => v.repKey === day.repKey && v.date === day.date && v.status === "Completed")
      .map((v) => ({ at: v.slot, latitude: clients[v.clientKey].latitude, longitude: clients[v.clientKey].longitude }));
    expect(points.length).toBeGreaterThanOrEqual(2);
    expect(day.kmAuto).toBe(dayKm(day.start, points, day.end));
  });

  it("works km out from the visit points and edits a few by hand; some days have a companion", () => {
    // Act
    const field = planAt(780).workDays.filter((d) => d.type === "FIELD" && d.status !== "IN_PROGRESS");

    // Assert
    expect(field.every((d) => d.kmAuto === null || d.kmAuto >= 0)).toBe(true);
    expect(field.some((d) => d.kmAuto > 0)).toBe(true);
    expect(field.some((d) => d.kmReported !== null && d.kmReported > d.kmAuto)).toBe(true);
    expect(field.some((d) => d.companionKey !== null)).toBe(true);
  });

  it("starts today's day only for reps whose start time has passed", () => {
    // Act
    const early = planAt(500).workDays.filter((d) => d.date === TODAY);
    const late = planAt(1200).workDays.filter((d) => d.date === TODAY);

    // Assert
    expect(early).toHaveLength(0);
    expect(late.length).toBeGreaterThan(0);
    late.forEach((d) => expect(d).toMatchObject({ status: "IN_PROGRESS", endMinutes: null, sentMinutes: null }));
  });

  it("is the same on every run and is counted in the summary", () => {
    // Act
    const first = planAt(780, 3);
    const second = planAt(780, 3);
    const summary = summarize(first, TODAY);

    // Assert
    expect(second.workDays).toEqual(first.workDays);
    expect(summary.workDays.APPROVED).toBeGreaterThan(0);
    expect(describePlan(summary)).toMatch(/daily reports APPROVED \d+/);
  });
});

describe("insertWorkDays", () => {
  const ctxFor = (plan) => ({
    company: { id: 4, time_zone: "Asia/Kolkata" },
    userIds: new Map([...plan.managers, ...plan.reps].map((p, i) => [p.key, 100 + i])),
  });

  it("writes the days, their companions and their areas", async () => {
    // Arrange
    const plan = planAt(780);
    const ctx = ctxFor(plan);
    const returned = dayRows(ctx, plan, { FIELD: 1, LEAVE: 5 })
      .map((row, i) => ({ id: i + 1, user_id: row.user_id, work_date: row.day }));
    const db = mockDb([affected0(), affected0(), rows({ id: 1, code: "FIELD" }, { id: 5, code: "LEAVE" }), rows(...returned)]);

    // Act
    const written = await db.withTransaction((tx) => insertWorkDays(tx, ctx, plan, { areaOf: () => 7 }));

    // Assert
    expect(written).toBe(plan.workDays.length);
    const statements = db.statements();
    expect(statements[0].text).toMatch(/INSERT INTO day_types/);
    expect(statements[3].text).toMatch(/INSERT INTO work_days/);
    expect(statements[3].params).toMatchObject({ companyId: 4, timeZone: "Asia/Kolkata" });
    const companions = statements.find((s) => /work_day_companions/.test(s.text));
    const areas = statements.find((s) => /work_day_areas/.test(s.text));
    expect(JSON.parse(companions.params.rows).length).toBe(plan.workDays.filter((d) => d.companionKey).length);
    expect(JSON.parse(areas.params.rows).every((r) => r.ref_id === 7 && r.day_id > 0)).toBe(true);
  });

  it("maps reviewers only onto reviewed days and skips areas without territory", async () => {
    // Arrange
    const plan = planAt(780);
    const ctx = ctxFor(plan);

    // Act
    const mapped = dayRows(ctx, plan, { FIELD: 1, LEAVE: 5 });
    const db = mockDb([affected0(), affected0(), rows({ id: 1, code: "FIELD" }), rows()]);
    await db.withTransaction((tx) => insertWorkDays(tx, ctx, { ...plan, workDays: plan.workDays.filter((d) => !d.companionKey) }, { areaOf: () => null }));
    const none = await insertWorkDays(mockDb(), ctx, { ...plan, workDays: [] }, { areaOf: () => null });

    // Assert
    mapped.forEach((row) => {
      if (row.status === "SUBMITTED" || row.status === "AUTO_CLOSED" || row.status === "IN_PROGRESS") {
        expect(row).toMatchObject({ reviewer: null, review_min: null });
      } else {
        expect(row.reviewer).toBeGreaterThanOrEqual(100);
      }
    });
    expect(mapped.find((r) => r.leave_reason)).toMatchObject({ day_type_id: 5, stay: null });
    expect(db.statements()).toHaveLength(4);
    expect(none).toBe(0);
  });
});
