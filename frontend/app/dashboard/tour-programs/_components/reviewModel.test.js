import {
  CSV_COLUMNS, dueIn, dueText, jointByPerson, kpiTiles, namesText, preselectIds, reviewedLine,
  rowAction, statusMeta, subLine, toQuery,
} from "./reviewModel";

const item = (extra) => ({
  id: 1,
  status: "SUBMITTED",
  canReview: true,
  warningCount: 0,
  user: { id: 9, name: "A B" },
  ...extra,
});

describe("reviewModel", () => {
  it("builds the list query and leaves empty filters out", () => {
    // Arrange
    const filters = {
      search: " asha ", branchId: 3, designationId: "", onlyWarnings: true,
    };

    // Act
    const query = toQuery("2027-01", "SUBMITTED", filters, 2);

    // Assert
    expect(query).toEqual({
      month: "2027-01",
      tab: "SUBMITTED",
      page: 2,
      pageSize: 15,
      search: "asha",
      branchId: 3,
      onlyWarnings: true,
    });
  });

  it("preselects sent plans without warnings that this person may review", () => {
    // Arrange
    const items = [
      item({ id: 1 }),
      item({ id: 2, warningCount: 3 }),
      item({ id: 3, canReview: false }),
      item({ id: 4, status: "DRAFT" }),
      item({ id: null, status: "NOT_STARTED", warningCount: null }),
    ];

    // Act / Assert
    expect(preselectIds(items)).toEqual([1]);
    expect(preselectIds()).toEqual([]);
  });

  it("picks the row action and the status words", () => {
    // Act / Assert
    expect(rowAction(item())).toBe("REVIEW");
    expect(rowAction(item({ status: "DRAFT", canRemind: true }))).toBe("REMIND");
    expect(rowAction(item({ status: "APPROVED" }))).toBe("VIEW");
    expect(rowAction(item({ id: null, status: "NOT_STARTED" }))).toBeNull();
    expect(statusMeta("SUBMITTED").label).toBe("Sent for approval");
    expect(statusMeta("APPROVED")).toMatchObject({ label: "Approved", tone: "success" });
    expect(statusMeta("ODD").label).toBe("ODD");
  });

  it("writes the deadline and names", () => {
    // Act / Assert
    expect(dueText(8)).toBe("8 days left");
    expect(dueText(1)).toBe("1 day left");
    expect(dueText(0)).toBe("due today");
    expect(dueText(-1)).toBe("1 day late");
    expect(dueText(-4)).toBe("4 days late");
    expect(dueText(null)).toBe("");
    expect(dueIn(8)).toBe("due in 8 days");
    expect(dueIn(1)).toBe("due in 1 day");
    expect(dueIn(-2)).toBe("2 days late");
    expect(namesText(["A", "B", "C", "D", "E"])).toBe("A, B, C +2 more");
  });

  it("builds the KPI tiles from the API numbers only", () => {
    // Arrange
    const kpis = {
      submitted: 4,
      submittedNoWarnings: 3,
      approved: 2,
      approvedNames: ["Rohit Kapoor", "Sneha Saxena"],
      sentBack: 1,
      sentBackNames: ["Divya Nair"],
      notSent: 2,
      drafts: 1,
      notStarted: 1,
    };

    // Act
    const tiles = kpiTiles(kpis, 8);
    const empty = kpiTiles({}, null);

    // Assert
    expect(tiles.map((x) => x.note)).toEqual([
      "3 have no warnings", "Rohit Kapoor, Sneha Saxena", "Divya Nair is fixing it",
      "1 draft · 1 not started · due in 8 days",
    ]);
    expect(tiles[2].tone).toBe("danger");
    expect(empty.map((x) => x.note)).toEqual([
      "nothing waiting", "none yet", "none", "0 drafts · 0 not started",
    ]);
  });

  it("writes the page line for a manager and an admin", () => {
    // Arrange
    const data = { teamSize: 9, deadline: "2026-12-25", daysLeft: 8 };

    // Act
    const manager = subLine(data, "January 2027", true);
    const admin = subLine({ ...data, teamSize: 1, deadline: null }, "January 2027", false);

    // Assert
    expect(manager).toMatch(/^January 2027 · 9 people report to you · due by /);
    expect(manager).toMatch(/25 Dec \(8 days left\)$/);
    expect(admin).toBe("January 2027 · 1 person");
    expect(subLine(null, "January 2027", true)).toBe("January 2027");
  });

  it("writes the reviewed line, joint days per person and CSV cells", () => {
    // Arrange
    const days = [
      { date: "2027-01-21", user: { id: 2, name: "Nandini Desai" } },
      { date: "2027-01-07", user: { id: 2, name: "Nandini Desai" } },
      { date: "2027-01-13", user: { id: 3, name: "Kiran Shetty" } },
    ];

    // Act
    const joint = jointByPerson(days);

    // Assert
    expect(reviewedLine(item({ status: "APPROVED", reviewedAt: "2026-12-15T10:00:00Z" })))
      .toBe("approved 15 Dec");
    expect(reviewedLine(item({ status: "SENT_BACK", reviewedAt: "2026-12-16T10:00:00Z" })))
      .toBe("sent back 16 Dec");
    expect(reviewedLine(item({ reviewedAt: null }))).toBeNull();
    expect(joint.map((j) => [j.user.name, j.dates])).toEqual([
      ["Nandini Desai", ["2027-01-07", "2027-01-21"]], ["Kiran Shetty", ["2027-01-13"]],
    ]);
    const status = CSV_COLUMNS.find((c) => c.label === "Status");
    expect(status.value(item())).toBe("Sent for approval");
  });
});
