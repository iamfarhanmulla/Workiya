import {
  allWarnings, commentCount, dayChecks, dayLabel, dayMode, emptyDaysNote, firstOpenDay,
  monthSoFar, otherTypesNote, shortGroups, stepDate, visitsNote,
} from "@/components/tour/tourModel";
import {
  AREA_J, client, fieldDay, MEETING, program,
} from "@/test-utils/tourFixtures";

const dayOf = (p, date) => p.days.find((d) => d.date === date);

describe("dayMode", () => {
  it("plans future and today's dates of a draft, reads past ones, skips week offs", () => {
    // Arrange
    const p = program({}, { "2027-01-04": fieldDay([client(1, "A")]) });

    // Act
    const modes = ["2027-01-13", "2027-01-20", "2027-01-04", "2027-01-05", "2027-01-17"]
      .map((d) => dayMode(p, dayOf(p, d)));

    // Assert
    expect(modes).toEqual(["edit", "edit", "view", null, null]);
    expect(dayMode(null, null)).toBeNull();
  });

  it("asks for changes on future days of an approved plan, or edits them freely", () => {
    // Arrange
    const change = program({ status: "APPROVED", canEdit: false, canRequestChange: true });
    const freely = program({ status: "APPROVED", canEdit: false, canEditApprovedFreely: true });
    const locked = program({ status: "APPROVED", canEdit: false });

    // Act
    const modes = [
      dayMode(change, dayOf(change, "2027-01-14")),
      dayMode(change, dayOf(change, "2027-01-13")),
      dayMode(freely, dayOf(freely, "2027-01-14")),
      dayMode(locked, dayOf(locked, "2027-01-14")),
    ];

    // Assert
    expect(modes).toEqual(["change", null, "edit", "view"]);
  });
});

describe("day steps", () => {
  it("moves to the next and previous day that opens", () => {
    // Arrange
    const p = program();

    // Act
    const next = stepDate(p, "2027-01-16", 1);
    const prev = stepDate(p, "2027-01-13", -1);

    // Assert
    expect(next).toBe("2027-01-18");
    expect(prev).toBeNull();
  });

  it("finds the first empty plannable day", () => {
    // Act
    const first = firstOpenDay(program());
    const none = firstOpenDay(program({ canEdit: false }));

    // Assert
    expect(first).toBe("2027-01-13");
    expect(none).toBeNull();
  });
});

describe("KPI notes", () => {
  it("lists empty days or counts them", () => {
    // Arrange
    const full = program({}, Object.fromEntries(program().days
      .filter((d) => !d.weekOff && !["2027-01-28", "2027-01-29"].includes(d.date))
      .map((d) => [d.date, { planned: true, dayType: MEETING }])));

    // Act
    const two = emptyDaysNote(full);
    const many = emptyDaysNote(program());

    // Assert
    expect(two).toBe("28 and 29 Jan still empty");
    expect(many).toBe("24 days still empty");
    expect(emptyDaysNote({ days: [] })).toBe("every working day has a plan");
  });

  it("names the other day types and the visits per field day", () => {
    // Act
    const others = otherTypesNote(program().days);
    const visits = visitsNote({ fieldDays: 2, plannedVisits: 21, lastMonthVisits: 198 }, "2027-01");

    // Assert
    expect(others).toBe("plus meeting");
    expect(otherTypesNote([])).toBeNull();
    expect(visits).toBe("about 11 per field day · Dec: 198");
    expect(visitsNote({ fieldDays: 0, lastMonthVisits: null }, "2027-01")).toBeNull();
  });
});

describe("short clients", () => {
  it("keeps clients planned once and groups those not planned at all", () => {
    // Arrange
    const short = [
      { account: client(1, "A1"), planned: 1, needed: 2 },
      { account: client(2, "A2"), planned: 0, needed: 1 },
      { account: client(3, "A3"), planned: 0, needed: 1 },
      { account: client(4, "B1", { category: "B" }), planned: 0, needed: 1 },
    ];

    // Act
    const rows = shortGroups(short);

    // Assert
    expect(rows.map((r) => r.kind)).toEqual(["one", "group", "one"]);
    expect(rows[1].items.map((s) => s.account.name)).toEqual(["A2", "A3"]);
  });
});

describe("day checks", () => {
  it("merges warnings once, joins empty days and keeps month-wide ones", () => {
    // Arrange
    const p = program({
      warnings: [
        { code: "DAY_TOO_FEW", date: "2027-01-14", text: "2 visits planned, fewer than 8 a day" },
        { code: "DAY_NOT_PLANNED", date: "2027-01-29", text: "Not planned" },
        { code: "DAY_NOT_PLANNED", date: "2027-01-28", text: "Not planned" },
        { code: "LOW_COVERAGE", date: null, text: "Coverage 50%, below 90%" },
        {
          code: "TOP_CATEGORY_SHORT", date: null, accountId: 1, text: "1 of 2",
        },
      ],
    }, {
      "2027-01-20": fieldDay([client(1, "A")], [AREA_J, { id: 12, name: "B" }], {
        warnings: [{ code: "AREAS_FAR", date: "2027-01-20", text: "Areas about 20 km apart" }],
      }),
    });

    // Act
    const rows = dayChecks(p);

    // Assert
    expect(allWarnings(p)).toHaveLength(6);
    expect(rows.map((r) => r.title)).toEqual([
      "Thu 14 Jan · 2 visits", "Wed 20 Jan · 2 areas", "28, 29 Jan", "Coverage 50%, below 90%",
    ]);
    expect(rows[2]).toMatchObject({ sub: "Not planned yet", date: "2027-01-28" });
  });
});

describe("month so far and labels", () => {
  it("adds up done visits of past approved field days", () => {
    // Arrange
    const p = program({ status: "APPROVED" }, {
      "2027-01-04": fieldDay([client(1, "A"), client(2, "B")], [AREA_J], { done: 2 }),
      "2027-01-05": fieldDay([client(3, "C")], [AREA_J], { done: 0 }),
    });

    // Act
    const sofar = monthSoFar(p);

    // Assert
    expect(sofar).toEqual({
      planned: 3, done: 2, from: "2027-01-04", to: "2027-01-05",
    });
    expect(monthSoFar(program())).toBeNull();
  });

  it("describes a day for screen readers and counts comments", () => {
    // Arrange
    const p = program({}, {
      "2027-01-14": fieldDay([client(1, "A")], [AREA_J], {
        joint: { id: 9, name: "Sanjay" },
        comments: [{ id: 1 }, { id: 2 }],
        warnings: [{ code: "DAY_TOO_FEW" }],
        changeRequest: { id: 3, status: "PENDING" },
      }),
      "2027-01-05": fieldDay([client(1, "A")], [AREA_J], { done: 1, comments: [{ id: 3 }] }),
    });

    // Act
    const label = dayLabel(dayOf(p, "2027-01-14"));

    // Assert
    expect(label).toBe("Thu 14 Jan, Field work, Jayanagar, 1 client, joint working, 2 comments,"
      + " 1 to check, change waiting");
    expect(dayLabel(dayOf(p, "2027-01-05"))).toContain("1 of 1 visits done, 1 comment");
    expect(dayLabel(dayOf(p, "2027-01-03"))).toBe("Sun 3 Jan, week off");
    expect(dayLabel(dayOf(p, "2027-01-13"))).toBe("Wed 13 Jan, today, not planned");
    expect(commentCount(p)).toBe(3);
  });
});
