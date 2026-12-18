import {
  areaStats, changeDiff, changeRequestBody, clientRows, compareBoxes, distanceKm, formChanged,
  initForm, moveTargets, needText, saveBody, suggestAreas, suggestionText, visibleRows,
} from "@/components/tour/planDayModel";
import {
  AREA_B, AREA_J, CLIENTS, client, DAY_TYPES, FIELD, fieldDay, MEETING, program, SANJAY,
} from "@/test-utils/tourFixtures";

const DAY = {
  date: "2027-01-14",
  ...fieldDay([client(1, "Ramesh Iyer"), client(2, "Kavya Rao")]),
  joint: SANJAY,
  note: "Morning",
};

describe("initForm", () => {
  it("starts from the saved day", () => {
    // Act
    const form = initForm(DAY, DAY_TYPES);

    // Assert
    expect(form).toEqual({
      dayTypeId: 1,
      areaIds: [11],
      accountIds: [1, 2],
      jointUserId: 9,
      jointOn: true,
      note: "Morning",
    });
  });

  it("starts an empty day as field work and adds a client to plan", () => {
    // Act
    const form = initForm({ date: "2027-01-20", planned: false }, [MEETING, FIELD], {
      accountId: 4, areaId: 12,
    });
    const noField = initForm(null, [MEETING]);

    // Assert
    expect(form).toMatchObject({
      dayTypeId: 1, areaIds: [12], accountIds: [4], jointOn: false,
    });
    expect(noField.dayTypeId).toBe(2);
    expect(initForm(null, []).dayTypeId).toBeNull();
  });
});

describe("client rows", () => {
  it("counts visits on other days and what is still needed", () => {
    // Act
    const rows = clientRows(CLIENTS.clients, [1, 2], "2027-01-14");
    const elsewhere = clientRows(CLIENTS.clients, [], "2027-01-20");

    // Assert
    expect(rows[0]).toMatchObject({
      selected: true, count: 1, remaining: 2, needsVisits: true, full: false,
    });
    expect(elsewhere[1]).toMatchObject({
      selected: false, count: 1, full: true, needsVisits: false,
    });
    expect(needText(rows[0])).toMatchObject({ head: "1 of 2", tail: "with this day" });
    expect(needText(elsewhere[1]).tail).toBe("· enough");
    expect(needText(elsewhere[2]).tail).toBe("· needs more");
    expect(needText(clientRows([{ id: 9, name: "X", needed: null }], [])[0]))
      .toMatchObject({ head: "0 planned", tail: "· no target" });
  });

  it("shows clients of the chosen areas, most needed first, with search and filter", () => {
    // Arrange
    const rows = clientRows(CLIENTS.clients, [2], "2027-01-20");

    // Act
    const all = visibleRows(rows, {});
    const inB = visibleRows(rows, { areaIds: [12], needsOnly: true });
    const search = visibleRows(rows, { search: "vasavi" });

    // Assert
    expect(all.rows.map((r) => r.client.id)).toEqual([3, 1, 4, 2]);
    expect(all).toMatchObject({ needsCount: 4, allCount: 4 });
    expect(inB.rows.map((r) => r.client.id)).toEqual([4, 2]);
    expect(search.rows.map((r) => r.client.name)).toEqual(["Vasavi Stores"]);
  });
});

describe("areas", () => {
  it("counts clients to plan per area and suggests near areas", () => {
    // Arrange
    const stats = areaStats(CLIENTS.areas, clientRows(CLIENTS.clients, [], "2027-01-20"));

    // Act
    const suggested = suggestAreas(stats, 2, 15);

    // Assert
    expect(stats.map((a) => a.toPlan)).toEqual([2, 1]);
    expect(suggested.map((a) => a.name)).toEqual(["Jayanagar", "Basavanagudi"]);
    expect(suggestAreas(stats, 2, 0.1).map((a) => a.name)).toEqual(["Jayanagar"]);
    expect(suggestAreas([{ ...AREA_J, toPlan: 1 }])).toEqual([{ ...AREA_J, toPlan: 1 }]);
    expect(suggestAreas([{ ...AREA_J, toPlan: 0 }])).toEqual([]);
    expect(Math.round(distanceKm(CLIENTS.areas[0], CLIENTS.areas[1]))).toBe(2);
  });

  it("words the suggestion", () => {
    // Act
    const texts = [suggestionText([]), suggestionText([AREA_J]), suggestionText([AREA_J, AREA_B])];

    // Assert
    expect(texts).toEqual([
      "",
      "Jayanagar has the most clients left to plan.",
      "Jayanagar and Basavanagudi are close to each other and have the most clients left to plan.",
    ]);
  });
});

describe("saving and changes", () => {
  it("sends no places for a day type without visits", () => {
    // Arrange
    const form = { ...initForm(DAY, DAY_TYPES), note: " Hi " };

    // Act
    const field = saveBody(form, true);
    const meeting = saveBody({ ...form, jointOn: false }, false);

    // Assert
    expect(field).toEqual({
      dayTypeId: 1, areaIds: [11], accountIds: [1, 2], jointUserId: 9, note: "Hi",
    });
    expect(meeting).toEqual({
      dayTypeId: 1, areaIds: [], accountIds: [], jointUserId: null, note: "Hi",
    });
  });

  it("knows when the form differs from the saved day", () => {
    // Arrange
    const same = initForm(DAY, DAY_TYPES);

    // Act
    const changes = [
      formChanged(DAY, same, true),
      formChanged(DAY, { ...same, accountIds: [1] }, true),
      formChanged(DAY, { ...same, accountIds: [1] }, false),
      formChanged(DAY, { ...same, note: "Evening" }, true),
      formChanged({ planned: false }, same, true),
    ];

    // Assert
    expect(changes).toEqual([false, true, false, true, true]);
  });

  it("lists added and removed clients and the boxes to compare", () => {
    // Arrange
    const byId = new Map(CLIENTS.clients.map((c) => [c.id, c]));

    // Act
    const diff = changeDiff(DAY, [1, 4, 99], byId);
    const boxes = compareBoxes(DAY, FIELD, [AREA_B], 3);

    // Assert
    expect(diff.added.map((c) => c.name)).toEqual(["Vasavi Stores", "#99"]);
    expect(diff.removed.map((c) => c.name)).toEqual(["Kavya Rao"]);
    expect(boxes).toEqual({
      before: { title: "Jayanagar", sub: "Field work · 2 clients" },
      after: { title: "Basavanagudi", sub: "Field work · 3 clients" },
    });
    expect(compareBoxes({ areas: [] }, MEETING, [], 0).before).toEqual({
      title: "Not planned", sub: "Not planned",
    });
  });

  it("builds the change request body and the days removed clients can move to", () => {
    // Arrange
    const body = saveBody(initForm(DAY, DAY_TYPES), true);
    const change = { reasonCode: "OTHER", note: " Clinic open ", moveTo: "2027-01-20" };
    const p = program({}, { "2027-01-20": fieldDay([client(3, "C")], [AREA_B]) });

    // Act
    const req = changeRequestBody({
      month: "2027-01", date: "2027-01-14", body, change, removed: 1,
    });
    const none = changeRequestBody({
      month: "2027-01", date: "2027-01-14", body, change, removed: 0,
    });

    // Assert
    expect(req).toMatchObject({
      date: "2027-01-14", dayNote: "Morning", note: "Clinic open", moveRemovedTo: "2027-01-20",
    });
    expect(none.moveRemovedTo).toBeNull();
    expect(moveTargets(p, "2027-01-14")).toEqual([
      { date: "2027-01-20", label: "Wed 20 Jan (Basavanagudi)" },
    ]);
  });
});
