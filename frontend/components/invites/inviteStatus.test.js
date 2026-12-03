import {
  canManageInvite, daysLeft, inviteLabel, matchesStatus, peopleCounts,
} from "./inviteStatus";

const NOW = Date.UTC(2026, 11, 3, 10, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;
const invited = (extra = {}) => ({
  Id: 1,
  IsActive: true,
  InviteStatus: "Invited",
  InviteExpiresAt: new Date(NOW + 2.2 * DAY_MS).toISOString(),
  ManagerId: 9,
  ...extra,
});
const ACTIVE = { Id: 2, IsActive: true, InviteStatus: null };
const INACTIVE = { Id: 3, IsActive: false, InviteStatus: null };
const EXPIRED = { Id: 4, IsActive: true, InviteStatus: "Expired" };

describe("inviteStatus", () => {
  it("labels an invite with the days left, rounding up", () => {
    // Act
    const label = inviteLabel(invited(), NOW);
    const soon = invited({ InviteExpiresAt: new Date(NOW + 1000).toISOString() });
    const lastDay = inviteLabel(soon, NOW);

    // Assert
    expect(label).toBe("Invited · 3 days left");
    expect(lastDay).toBe("Invited · 1 day left");
    expect(inviteLabel(EXPIRED, NOW)).toBe("Invite expired");
    expect(inviteLabel(ACTIVE, NOW)).toBe("");
    expect(daysLeft("not a date", NOW)).toBeNull();
  });

  it("keeps pending invites out of Active and Inactive", () => {
    // Arrange
    const rows = [invited(), ACTIVE, INACTIVE, EXPIRED];

    // Act
    const active = rows.filter((r) => matchesStatus(r, "Active"));
    const pending = rows.filter((r) => matchesStatus(r, "Invited"));
    const counts = peopleCounts(rows);

    // Assert
    expect(active).toEqual([ACTIVE]);
    expect(pending).toHaveLength(1);
    expect(rows.filter((r) => matchesStatus(r, "Expired"))).toEqual([EXPIRED]);
    expect(counts).toEqual({
      total: 4, active: 1, inactive: 1, invited: 2, notSent: 0,
    });
  });

  it("lets admins manage any invite and a manager only their team's", () => {
    // Arrange
    const row = invited();

    // Act / Assert
    expect(canManageInvite({ id: 1, roleCode: "ADMIN" }, row)).toBe(true);
    expect(canManageInvite({ id: 9, roleCode: "MANAGER" }, row)).toBe(true);
    expect(canManageInvite({ id: 8, roleCode: "MANAGER" }, row)).toBe(false);
    expect(canManageInvite({ id: 9, roleCode: "MANAGER" }, ACTIVE)).toBe(false);
    expect(canManageInvite(null, row)).toBe(false);
  });
});
