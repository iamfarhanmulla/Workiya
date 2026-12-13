const { attentionOf, statusOf } = require("./companyHealth");

const NOW = new Date("2026-12-14T10:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);
const company = (overrides) => ({
  IsActive: true,
  AdminState: "ACTIVE",
  CreatedAtUtc: daysAgo(60),
  LastSignInAt: daysAgo(1),
  SeatCount: 10,
  UserLimit: 50,
  ...overrides,
});

describe("companyHealth.attentionOf", () => {
  it("is quiet for a healthy company", () => {
    // Act / Assert
    expect(attentionOf(company({}), NOW)).toEqual([]);
  });

  it.each([
    [{ AdminState: "NONE" }, [{ type: "NO_ADMIN" }]],
    [{ AdminState: "EXPIRED", AdminUserId: 9 }, [{ type: "INVITE_EXPIRED", adminUserId: 9 }]],
    [{ LastSignInAt: daysAgo(16) }, [{ type: "QUIET", days: 16 }]],
    [{ LastSignInAt: null }, [{ type: "QUIET", days: null }]],
    [{ SeatCount: 45 }, [{ type: "NEAR_LIMIT", seats: 45, limit: 50 }]],
  ])("flags %p", (overrides, expected) => {
    // Act / Assert
    expect(attentionOf(company(overrides), NOW)).toEqual(expected);
  });

  it("gives a new company two weeks before calling it quiet", () => {
    // Act / Assert
    expect(attentionOf(company({ CreatedAtUtc: daysAgo(5), LastSignInAt: null }), NOW)).toEqual([]);
  });

  it("never flags an unlimited plan or an inactive company", () => {
    // Act / Assert
    expect(attentionOf(company({ UserLimit: null, SeatCount: 900 }), NOW)).toEqual([]);
    expect(attentionOf(company({ IsActive: false, AdminState: "NONE" }), NOW)).toEqual([]);
  });

  it("uses the current time when none is given", () => {
    // Act / Assert
    const fresh = company({ LastSignInAt: new Date(), CreatedAtUtc: new Date() });
    expect(attentionOf(fresh)).toEqual([]);
  });
});

describe("companyHealth.statusOf", () => {
  it.each([
    [{ IsActive: false }, "INACTIVE"],
    [{ AdminState: "NONE" }, "NO_ADMIN"],
    [{ AdminState: "EXPIRED" }, "INVITE_EXPIRED"],
    [{ AdminState: "PENDING" }, "INVITED"],
    [{}, "ACTIVE"],
  ])("shows %p as %s", (overrides, expected) => {
    // Act / Assert
    expect(statusOf(company(overrides))).toBe(expected);
  });
});
