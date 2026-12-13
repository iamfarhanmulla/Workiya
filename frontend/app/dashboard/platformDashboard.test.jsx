import { configureStore } from "@reduxjs/toolkit";
import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import authReducer, { setUser } from "@/store/authSlice";
import settingsReducer from "@/store/settingsSlice";
import DashboardPage from "./page";
import { niceMax } from "./_components/platform/WeeklyVisitsChart";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), post: jest.fn() },
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const OVERVIEW = {
  totals: {
    activeCompanies: 12,
    inactiveCompanies: 1,
    newCompanies: 2,
    users: 486,
    activeUsers: 392,
    visitsThisMonth: 8420,
    visitsChange: 12,
    pendingInvites: 23,
    expiredInvites: 5,
    failedEmails: 2,
  },
  weekly: [
    { label: "W50", visits: 1800 },
    { label: "W51", visits: 2010 },
  ],
  recent: [{
    id: 9,
    performedAt: new Date().toISOString(),
    eventType: "COMPANY_CREATED",
    entityType: "Company",
    company: { id: 3, name: "Sawant" },
    actor: { name: "Farhan M." },
    oldValue: null,
    newValue: { name: "Sawant", plan: "STARTUP" },
  }],
};

const company = (id, name, extra) => ({
  Id: id,
  Name: name,
  Key: name.toLowerCase(),
  Plan: "STARTUP",
  PlanName: "Startup",
  UserLimit: 50,
  SeatCount: 6,
  IsActive: true,
  Modules: ["REPORTS"],
  Attention: [],
  Health: "ACTIVE",
  ...extra,
});

const COMPANIES = [
  company(1, "King Pharma", {
    SeatCount: 48, Attention: [{ type: "NEAR_LIMIT", seats: 48, limit: 50 }],
  }),
  company(2, "Medilife", {
    Health: "INVITE_EXPIRED", Attention: [{ type: "INVITE_EXPIRED", adminUserId: 77 }],
  }),
  company(3, "Sawant", { Health: "NO_ADMIN", Attention: [{ type: "NO_ADMIN" }] }),
  company(4, "Nexa Foods"),
];

function renderAsSuperAdmin() {
  const store = configureStore({ reducer: { auth: authReducer, settings: settingsReducer } });
  store.dispatch(setUser({ id: 1, firstName: "Farhan", roleCode: "SUPER_ADMIN" }));
  const user = userEvent.setup();
  render(<Provider store={store}><DashboardPage /></Provider>);
  return user;
}

describe("Super Admin dashboard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === "/platform/overview") return ok(OVERVIEW);
      if (url === "/companies") return ok(COMPANIES);
      return ok({});
    });
  });

  it("shows the totals across every company and how many need attention", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    expect(await screen.findByText("+12% vs last month")).toBeInTheDocument();
    expect(screen.getByText("486")).toBeInTheDocument();
    expect(screen.getByText("5 expired · 2 emails failed")).toBeInTheDocument();
    const attention = screen.getByText("Need attention").closest(".wk-stat");
    expect(within(attention).getByText("3")).toBeInTheDocument();
  });

  it("lists what needs attention with a fix for each", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const list = within(await screen.findByRole("region", { name: "Needs attention" }));
    expect(list.getByText(/at 48 of 50 users/)).toBeInTheDocument();
    expect(list.getByRole("link", { name: "Change plan" }))
      .toHaveAttribute("href", "/dashboard/permissions?company=1");
    expect(list.getByRole("link", { name: "Add admin" }))
      .toHaveAttribute("href", "/dashboard/users");
  });

  it("resends an expired admin invite from the list", async () => {
    // Arrange
    const user = renderAsSuperAdmin();
    api.post.mockResolvedValue({ data: { success: true } });
    const list = within(await screen.findByRole("region", { name: "Needs attention" }));

    // Act
    await user.click(list.getByRole("button", { name: "Resend" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/invites/77/resend");
    expect(await screen.findByText("Invite sent again.")).toBeInTheDocument();
  });

  it("draws the weekly visits and shows them as a table on request", async () => {
    // Arrange
    const user = renderAsSuperAdmin();
    const chart = await screen.findByRole("img", { name: /Completed visits per week/ });
    expect(within(chart).getByText("W51: 2,010 visits")).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole("button", { name: "View as table" }));

    // Assert
    expect(screen.getByRole("cell", { name: "2,010" })).toBeInTheDocument();
  });

  it("shows recent changes and companies needing attention first", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const recent = within(await screen.findByRole("region", { name: "Recent activity" }));
    expect(recent.getByText("Added Sawant · plan STARTUP")).toBeInTheDocument();
    const table = within(screen.getByRole("region", { name: "Companies" }));
    const names = table.getAllByRole("row").slice(1).map((r) => r.querySelector("td").textContent);
    expect(names[3]).toContain("Nexa Foods");
    expect(table.getByRole("link", { name: "See all 4" }))
      .toHaveAttribute("href", "/dashboard/companies");
  });

  it("shows a retry when the overview cannot load", async () => {
    // Arrange
    api.get.mockImplementation((url) => (url === "/platform/overview"
      ? Promise.reject(new Error("down")) : ok(COMPANIES)));

    // Act
    renderAsSuperAdmin();

    // Assert
    expect(await screen.findByText(/Couldn't load the overview/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
  });
});

describe("niceMax", () => {
  it.each([
    [0, 4], [7, 10], [180, 200], [2010, 5000], [48, 50],
  ])("rounds %p up to %p", (max, expected) => {
    // Act / Assert
    expect(niceMax(max)).toBe(expected);
  });
});
