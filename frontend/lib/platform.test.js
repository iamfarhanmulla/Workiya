import { attentionRows, attentionText, lastSeenLabel } from "./platform";

describe("platform helpers", () => {
  it.each([
    [{ type: "NO_ADMIN" }, "has no Company Admin", "users"],
    [{ type: "INVITE_EXPIRED", adminUserId: 4 }, "admin invite expired", "resend"],
    [{ type: "QUIET", days: 16 }, "quiet for 16 days", "open"],
    [{ type: "QUIET", days: null }, "has never been used", "open"],
    [{ type: "NEAR_LIMIT", seats: 48, limit: 50 }, "at 48 of 50 users", "modules"],
  ])("describes %p", (item, title, kind) => {
    // Act
    const text = attentionText(item);

    // Assert
    expect(text.title).toBe(title);
    expect(text.fix.kind).toBe(kind);
  });

  it("lists every company's attention items in order", () => {
    // Act
    const rows = attentionRows([
      { Id: 1, Attention: [{ type: "QUIET", days: 20 }, { type: "NO_ADMIN" }] },
      { Id: 2 },
      { Id: 3, Attention: [{ type: "NEAR_LIMIT" }] },
    ]);

    // Assert
    expect(rows.map((r) => r.key)).toEqual(["1:QUIET", "1:NO_ADMIN", "3:NEAR_LIMIT"]);
  });

  it.each([
    [null, "Never"],
    [new Date(2026, 11, 14, 10, 42), "Today, 10:42"],
    [new Date(2026, 11, 13, 22, 0), "Yesterday"],
    [new Date(2026, 10, 28, 9, 0), "16 days ago"],
  ])("shows a last sign-in of %p as %p", (when, expected) => {
    // Act / Assert
    expect(lastSeenLabel(when && when.toISOString(), new Date(2026, 11, 14, 15, 0))).toBe(expected);
  });
});
