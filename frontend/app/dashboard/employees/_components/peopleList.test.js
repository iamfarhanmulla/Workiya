import { expiredInvites, inviteNote, statusTabs } from "./peopleList";

const ROWS = [
  { Id: 1, IsActive: true },
  { Id: 2, IsActive: false },
  { Id: 3, IsActive: true, InviteStatus: "Invited" },
  { Id: 4, IsActive: true, InviteStatus: "Expired" },
];

describe("statusTabs", () => {
  it("counts each status and hides empty rare invite states", () => {
    // Arrange / Act
    const tabs = statusTabs(ROWS, "All");

    // Assert
    expect(tabs.map((t) => [t.label, t.count])).toEqual([
      ["Everyone", 4], ["Active", 1], ["Invited", 1], ["Invite expired", 1], ["Inactive", 1],
    ]);
  });

  it("keeps the chosen tab even when nobody is in it", () => {
    // Arrange / Act
    const tabs = statusTabs([], "NotSent");

    // Assert
    expect(tabs.map((t) => t.key)).toEqual(["All", "Active", "Invited", "NotSent", "Inactive"]);
    expect(tabs.every((t) => t.count === 0)).toBe(true);
  });
});

describe("invite notes", () => {
  it("counts expired invites and says so, else that they wait", () => {
    // Arrange
    const fresh = ROWS.filter((r) => r.InviteStatus !== "Expired");

    // Act
    const expired = expiredInvites(ROWS);

    // Assert
    expect(expired).toBe(1);
    expect(inviteNote(ROWS)).toBe("1 expired");
    expect(inviteNote(fresh)).toBe("Waiting to accept");
  });
});
