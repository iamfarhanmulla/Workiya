import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import SystemPage from "./page";
import healthCards from "./_components/healthLook";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
const today = () => new Date().toISOString();

const DATA = {
  "/system/health": {
    api: { state: "OK" },
    database: { state: "OK", ms: 41 },
    emails: { state: "WARN", failed24h: 2 },
    nightly: { state: "OK", lastRun: today() },
  },
  "/system/failed-emails": [
    {
      id: 1,
      failedAt: today(),
      kind: "INVITE",
      userId: 77,
      email: "rahul@king.test",
      companyName: "King Pharma",
    },
    {
      id: 2,
      failedAt: today(),
      kind: "PASSWORD_RESET",
      userId: 78,
      email: "o@sawant.test",
      companyName: "Sawant",
    },
  ],
  "/system/announcements": [{
    id: 5,
    title: "Maintenance",
    body: "Sunday 2-3 am",
    level: "WARNING",
    companyIds: null,
    roleCodes: ["ADMIN"],
    startsAt: null,
    endsAt: null,
    isActive: true,
    dismissals: 3,
  }],
  "/system/security": {
    lockedAccounts: [{
      userId: 30,
      name: "Eve Employee",
      email: "eve@globex.test",
      companyName: "Globex",
      failedCount: 5,
      lockedUntil: today(),
    }],
    failedSignIns: [{
      userId: 30,
      name: "Eve Employee",
      email: "eve@globex.test",
      companyName: "Globex",
      attempts: 6,
      lastAt: today(),
      lastIp: "49.36.0.1",
    }],
  },
  "/auth/sessions": [
    {
      id: 1, signedInAt: today(), userAgent: "Edge", ip: "10.0.0.1", current: true,
    },
    {
      id: 2, signedInAt: today(), userAgent: "Phone", ip: "10.0.0.2", current: false,
    },
  ],
  "/companies": [{ Id: 2, Name: "Globex" }],
  "/audit-logs": {
    items: [{
      id: 9,
      performedAt: today(),
      eventType: "NIGHTLY_JOB_RAN",
      newValue: { marked: 46, companies: 3 },
    }],
    total: 1,
  },
};

async function openTab(name) {
  const user = userEvent.setup();
  render(<SystemPage />);
  await screen.findByText("Answered in 41 ms");
  if (name) await user.click(screen.getByRole("tab", { name }));
  return user;
}

describe("SystemPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation((url) => ok(DATA[url]));
  });

  it("shows the health cards and the emails that failed, resending an invite", async () => {
    // Arrange
    const user = await openTab();
    api.post.mockResolvedValue({ data: { success: true } });

    // Act
    const table = within(screen.getByRole("table"));
    expect(table.getAllByRole("button", { name: "Resend" })).toHaveLength(1);
    await user.click(table.getByRole("button", { name: "Resend" }));

    // Assert
    expect(screen.getByText("2 failed in the last 24 h")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/invites/77/resend");
    expect(await screen.findByText("Invite sent again to rahul@king.test.")).toBeInTheDocument();
  });

  it("shows each health card with its status, the tab counts and the nightly runs", async () => {
    // Arrange / Act
    await openTab();

    // Assert
    const db = within(screen.getByRole("group", { name: "Database" }));
    expect(db.getByText("Healthy")).toHaveClass("wk-pill--ok");
    const emails = within(screen.getByRole("group", { name: "Emails" }));
    expect(emails.getByText("Some failed")).toHaveClass("wk-pill--warn");
    expect(screen.getByRole("tab", { name: "Health" })).toHaveTextContent("Health2");
    expect(screen.getByRole("tab", { name: "Announcements" })).toHaveTextContent("Announcements1");
    expect(screen.getByRole("tab", { name: "Security" })).toHaveTextContent("Security1");
    expect(await screen.findByText("46 activities marked missed")).toBeInTheDocument();
    expect(screen.getByText("in 3 companies")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/audit-logs", {
      params: { page: 1, eventType: "NIGHTLY_JOB_RAN" },
    });
  });

  it("checks the health again on Check now", async () => {
    // Arrange
    const user = await openTab();
    const before = api.get.mock.calls.filter(([url]) => url === "/system/health").length;

    // Act
    await user.click(screen.getByRole("button", { name: "Check now" }));

    // Assert
    await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === "/system/health"))
      .toHaveLength(before + 1));
  });

  it("lists announcements and publishes a new one for chosen roles", async () => {
    // Arrange
    const user = await openTab("Announcements");
    api.post.mockResolvedValue({ data: { success: true, data: { id: 6 } } });
    expect(await screen.findByText(/Company Admins in all companies/)).toBeInTheDocument();
    expect(screen.getByText("Live")).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole("button", { name: /New announcement/ }));
    const dialog = within(screen.getByRole("dialog", { name: "New announcement" }));
    await user.click(dialog.getByRole("button", { name: /Save/ }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Add a title.");
    await user.type(dialog.getByRole("textbox", { name: /Title/ }), "New report");
    await user.type(dialog.getByRole("textbox", { name: /Message/ }), "Coverage is live");
    await user.click(dialog.getByRole("checkbox", { name: "Managers" }));
    await user.click(dialog.getByRole("button", { name: /Save/ }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/system/announcements", expect.objectContaining({
      title: "New report",
      body: "Coverage is live",
      level: "INFO",
      roleCodes: ["MANAGER"],
      companyIds: [],
    }));
    expect(await screen.findByText("Announcement published.")).toBeInTheDocument();
  });

  it("deletes an announcement after asking", async () => {
    // Arrange
    const user = await openTab("Announcements");
    api.delete.mockResolvedValue({ data: { success: true } });
    await screen.findByText(/Company Admins in all companies/);

    // Act
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Yes, Delete" }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/system/announcements/5");
  });

  it("unlocks an account and signs out the other sessions", async () => {
    // Arrange
    const user = await openTab("Security");
    api.post.mockImplementation((url) => Promise.resolve({
      data: {
        success: true,
        message: url.endsWith("revoke-others") ? "1 other session ended." : "",
      },
    }));

    // Act
    await user.click(await screen.findByRole("button", { name: "Unlock" }));
    const signOut = () => screen.getByRole("button", { name: "Sign out other sessions" });
    await waitFor(() => expect(signOut()).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Sign out other sessions" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/system/users/30/unlock");
    expect(api.post).toHaveBeenCalledWith("/auth/sessions/revoke-others");
    expect(await screen.findByText("1 other session ended.")).toBeInTheDocument();
    expect(screen.getByText("This browser")).toBeInTheDocument();
    expect(screen.getByText("49.36.0.1")).toBeInTheDocument();
  });

  it("is closed to everyone but WorKiya", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 10, roleCode: "ADMIN" });

    // Act
    render(<SystemPage />);

    // Assert
    expect(screen.getByText("Only WorKiya can open System")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe("healthCards", () => {
  it("shows a database that does not answer as down and a job that never ran", () => {
    // Arrange
    const health = {
      api: { state: "OK" },
      database: { state: "DOWN", ms: null },
      emails: { state: "WARN", failed24h: null },
      nightly: { state: "WARN", lastRun: null },
    };

    // Act
    const [, db, emails, nightly] = healthCards(health);

    // Assert
    expect(db).toMatchObject({
      value: "—", unit: null, status: "Down", text: "Not answering",
    });
    expect(emails).toMatchObject({ value: "—", unit: null, status: "Some failed" });
    expect(nightly).toMatchObject({
      value: "—", status: "No run yet", text: "No run recorded yet",
    });
  });

  it("says Late for a nightly job that ran but too long ago", () => {
    // Act
    const nightly = healthCards({
      api: { state: "OK" },
      database: { state: "OK", ms: 5 },
      emails: { state: "OK", failed24h: 0 },
      nightly: { state: "WARN", lastRun: "2026-12-10T18:47:00Z" },
    })[3];

    // Assert
    expect(nightly.status).toBe("Late");
    expect(nightly.value).toMatch(/^\d{2}:\d{2}$/);
  });
});
