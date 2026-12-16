import { attentionReasons, companyStrip } from "./companyStats";

const NOW = new Date("2026-12-16T10:00:00Z");

const COMPANIES = [
  {
    Id: 1,
    IsActive: true,
    TotalUsers: "12",
    SeatCount: 10,
    CreatedAtUtc: "2026-12-02T10:00:00Z",
    Attention: [{ type: "NO_ADMIN" }, { type: "QUIET", days: 20 }],
  },
  {
    Id: 2,
    IsActive: true,
    TotalUsers: 4,
    SeatCount: 4,
    CreatedAtUtc: "2026-10-01T10:00:00Z",
    Attention: [{ type: "NO_ADMIN" }],
  },
  {
    Id: 3, IsActive: false, EmployeeCount: 2, CreatedAtUtc: "2025-12-05T10:00:00Z",
  },
];

const byLabel = (items, label) => items.find((i) => i.label === label);

describe("attentionReasons", () => {
  it("names each kind of problem once", () => {
    // Arrange / Act
    const text = attentionReasons(COMPANIES);

    // Assert
    expect(text).toBe("no admin · quiet");
  });

  it("is empty when nothing needs attention", () => {
    // Arrange / Act
    const text = attentionReasons([{ Attention: [] }, {}]);

    // Assert
    expect(text).toBe("");
  });
});

describe("companyStrip", () => {
  it("counts companies, people and problems from the list", () => {
    // Arrange / Act
    const items = companyStrip(COMPANIES, NOW);

    // Assert
    expect(byLabel(items, "Companies")).toMatchObject({ value: 3, note: "1 new this month" });
    expect(byLabel(items, "Active")).toMatchObject({ value: 2, note: "1 inactive" });
    expect(byLabel(items, "People on WorKiya")).toMatchObject({ value: 18, note: "14 active" });
    expect(byLabel(items, "Need attention")).toMatchObject({ value: 2, note: "no admin · quiet" });
  });

  it("leaves out the new-this-month note when nobody joined this month", () => {
    // Arrange
    const old = COMPANIES.map((c) => ({ ...c, CreatedAtUtc: "2024-01-01T00:00:00Z" }));

    // Act
    const items = companyStrip(old, NOW);

    // Assert
    expect(byLabel(items, "Companies").note).toBe("");
  });
});
