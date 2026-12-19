import { api } from "@/lib/apiClient";
import {
  answerLine, askClientChange, askRights, canAskAbout, changeRows, checkDuplicates,
  DEFAULT_CLIENT_CHANGE_RULES, listClientChanges, listStatusPill, sentText, valueText,
} from "./clientChanges";

jest.mock("@/lib/apiClient", () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

describe("clientChanges API helpers", () => {
  it("sends the Super Admin's company with queue reads", async () => {
    // Arrange
    api.get.mockReturnValue(ok({ items: [] }));
    // Act
    await listClientChanges({ status: "PENDING" }, 7);
    // Assert
    expect(api.get).toHaveBeenCalledWith("/client-changes", {
      params: { status: "PENDING", companyId: 7 },
    });
  });

  it("posts duplicate checks and requests as given", async () => {
    // Arrange
    api.post.mockReturnValue(ok({ candidates: [] }));
    // Act
    await checkDuplicates({ name: "Asha" });
    await askClientChange({ type: "NEW", fields: { name: "Asha" } });
    // Assert
    expect(api.post).toHaveBeenNthCalledWith(1, "/client-changes/check-duplicates", {
      name: "Asha",
    });
    expect(api.post).toHaveBeenNthCalledWith(2, "/client-changes", {
      type: "NEW", fields: { name: "Asha" },
    });
  });
});

describe("askRights", () => {
  it("lets an employee ask for what the rules allow", () => {
    // Arrange
    const rules = { ...DEFAULT_CLIENT_CHANGE_RULES, allowRemove: false };
    // Act
    const rights = askRights(rules, "EMPLOYEE", false);
    // Assert
    expect(rights).toEqual({
      asking: true, add: true, edit: true, remove: false,
    });
  });

  it("keeps managers who may edit and admins on direct changes", () => {
    // Arrange
    const rules = { ...DEFAULT_CLIENT_CHANGE_RULES, managerChangesNeedApproval: true };
    // Act
    const manager = askRights(rules, "MANAGER", true);
    const admin = askRights(rules, "ADMIN", true);
    // Assert
    expect(manager.asking).toBe(false);
    expect(admin.asking).toBe(false);
  });

  it("blocks asking when the rules are off", () => {
    // Arrange
    const rules = { ...DEFAULT_CLIENT_CHANGE_RULES, enabled: false };
    // Act
    const rights = askRights(rules, "EMPLOYEE", false);
    // Assert
    expect(rights.add).toBe(false);
  });
});

describe("list status", () => {
  it("names waiting and rejected clients", () => {
    // Arrange
    const rows = [
      { listStatus: "PENDING" },
      { listStatus: "LISTED", pendingRequest: { id: 1, type: "EDIT" } },
      { listStatus: "LISTED", pendingRequest: { id: 2, type: "REMOVE" } },
      { listStatus: "REJECTED" },
      { listStatus: "LISTED", pendingRequest: null },
    ];
    // Act
    const pills = rows.map((r) => listStatusPill(r)?.label ?? null);
    // Assert
    expect(pills).toEqual(["New · waiting", "Change waiting", "Removal waiting", "Rejected", null]);
    expect(rows.map(canAskAbout)).toEqual([false, false, false, false, true]);
  });
});

describe("text helpers", () => {
  it("shows labels for ids and a dash for nothing", () => {
    // Arrange
    const changes = {
      categoryId: {
        from: 1, to: 2, fromLabel: "Core", toLabel: "Super Core",
      },
      phoneNumber: { from: null, to: "080 2663" },
    };
    // Act
    const rows = changeRows(changes, "Patch");
    // Assert
    expect(rows).toEqual([
      {
        field: "categoryId", label: "Category", from: "Core", to: "Super Core",
      },
      {
        field: "phoneNumber", label: "Phone", from: "—", to: "080 2663",
      },
    ]);
    expect(valueText({ a: "x", b: "" })).toBe("x");
  });

  it("writes when a request was sent and who answered", () => {
    // Arrange
    const now = new Date("2026-12-19T12:00:00");
    const decided = {
      status: "APPROVED", decidedBy: { name: "Asha Rao" }, decidedAt: "2026-12-15T10:00:00Z",
    };
    // Act
    const yesterday = sentText("2026-12-18T09:00:00", now);
    const answer = answerLine(decided);
    // Assert
    expect(yesterday).toBe("Yesterday");
    expect(answer).toBe("Approved by Asha Rao, 15 Dec");
    expect(answerLine({ status: "PENDING" })).toBe("");
  });
});
