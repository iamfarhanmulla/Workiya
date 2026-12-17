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
import { moneyShort } from "./_components/platform/platformStats";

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
    visitsLastMonth: 7518,
    visitsChange: 12,
    pendingInvites: 23,
    expiredInvites: 5,
    failedEmails: 2,
  },
  weekly: [
    { label: "W48", visits: 1500 },
    { label: "W49", visits: 1650 },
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
  company(4, "Nexa Foods", { Plan: "PRO", PlanName: "Professional", SeatCount: 10 }),
];

const PLANS = [
  { code: "STARTUP", pricePerUser: 149, currency: "INR" },
  { code: "PRO", pricePerUser: 299, currency: "INR" },
];

function mockApi({ overview = ok(OVERVIEW), plans = ok(PLANS) } = {}) {
  api.get.mockImplementation((url) => {
    if (url === "/platform/overview") return overview;
    if (url === "/companies") return ok(COMPANIES);
    if (url === "/plans") return plans;
    return ok({});
  });
}

function renderAsSuperAdmin() {
  const store = configureStore({ reducer: { auth: authReducer, settings: settingsReducer } });
  store.dispatch(setUser({ id: 1, firstName: "Farhan", roleCode: "SUPER_ADMIN" }));
  const user = userEvent.setup();
  render(<Provider store={store}><DashboardPage /></Provider>);
  return user;
}

const card = (label) => screen.getByText(label).closest(".wk-stat");

describe("Super Admin dashboard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi();
  });

  it("greets by name and sums up the platform under the breadcrumb", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const sub = await screen.findByText(/8,420 activities completed across 12 companies/);
    expect(sub).toHaveTextContent(/this month, 3 companies need you\.$/);
    expect(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByText("Overview"))
      .toHaveAttribute("aria-current", "page");
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent(/Farhan$/);
    expect(within(heading).getByText("Farhan")).toHaveClass("wk-hl");
    expect(screen.getByRole("button", { name: "Add company" })).toHaveClass("wk-btn--soft");
  });

  it("shows this month's completed visits in the hero with the last five weeks", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const hero = (await screen.findByRole("heading", { name: /Activities completed/ }))
      .closest(".wk-hero");
    expect(within(hero).getByText("8,420")).toBeInTheDocument();
    expect(within(hero).getByText("+12%")).toBeInTheDocument();
    expect(within(hero).getByText(/vs\. 7,518 in the same days of/)).toBeInTheDocument();
    expect(within(hero).getByText("W51").closest(".wk-hbar")).toHaveClass("wk-hbar--now");
    expect(hero.querySelector(".wk-goal")).toBeNull();
  });

  it("shows the KPI cards from the overview, the company list and the plans", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    expect(within(await screen.findByText("Active companies").then((n) => n.closest(".wk-stat")))
      .getByText("1 inactive", { exact: false })).toBeInTheDocument();
    expect(within(card("People")).getByText("392 active in the last 7 days")).toBeInTheDocument();
    expect(within(card("Pending invites")).getByText("5 expired")).toBeInTheDocument();
    expect(within(card("Emails failed")).getByRole("link", { name: "See System" }))
      .toHaveAttribute("href", "/dashboard/system");
    expect(within(card("Need attention")).getByText("3")).toBeInTheDocument();
    const revenue = card("Estimated monthly revenue");
    expect(within(revenue).getByText(moneyShort(60 * 149 + 10 * 299))).toBeInTheDocument();
  });

  it("leaves the revenue card out when the plans cannot load", async () => {
    // Arrange
    mockApi({ plans: Promise.reject(new Error("down")) });

    // Act
    renderAsSuperAdmin();

    // Assert
    expect(await screen.findByText("Active companies")).toBeInTheDocument();
    expect(screen.queryByText("Estimated monthly revenue")).not.toBeInTheDocument();
  });

  it("lists what needs attention with a fix for each", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const list = within(await screen.findByRole("region", { name: "Needs your attention" }));
    expect(list.getByText("3 items · fix these first")).toBeInTheDocument();
    expect(list.getByText(/King Pharma at 48 of 50 users/)).toBeInTheDocument();
    expect(list.getByRole("link", { name: "Change plan" }))
      .toHaveAttribute("href", "/dashboard/companies/1?tab=plan");
    expect(list.getByRole("link", { name: "Add admin" }))
      .toHaveAttribute("href", "/dashboard/users");
  });

  it("resends an expired admin invite from the list", async () => {
    // Arrange
    const user = renderAsSuperAdmin();
    api.post.mockResolvedValue({ data: { success: true } });
    const list = within(await screen.findByRole("region", { name: "Needs your attention" }));

    // Act
    await user.click(list.getByRole("button", { name: "Resend" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/invites/77/resend");
    expect(await screen.findByText("Invite sent again.")).toBeInTheDocument();
  });

  it("draws the weekly visits with their totals and shows them as a table on request", async () => {
    // Arrange
    const user = renderAsSuperAdmin();
    const region = within(await screen.findByRole("region", { name: /per week, all companies/ }));
    const chart = region.getByRole("group", { name: /Completed activities per week/ });
    expect(within(chart).getByRole("img", { name: /^W51: 2,010 activities/ })).toBeInTheDocument();
    expect(region.getByText("Best week").nextSibling).toHaveTextContent("W51");

    // Act
    await user.click(region.getByRole("button", { name: "View as table" }));

    // Assert
    expect(region.getByRole("cell", { name: "2,010" })).toBeInTheDocument();
  });

  it("splits the companies by plan", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const mix = within(await screen.findByRole("region", { name: "Companies by plan" }));
    expect(mix.getByRole("group", { name: "Companies by plan: Startup 3, Professional 1" }))
      .toBeInTheDocument();
    expect(mix.getByText("75%")).toBeInTheDocument();
    expect(mix.getByRole("link", { name: "Plans" })).toHaveAttribute("href", "/dashboard/plans");
  });

  it("names a plan in the middle of the ring and in a tooltip while it is hovered", async () => {
    // Arrange
    const user = renderAsSuperAdmin();
    const mix = within(await screen.findByRole("region", { name: "Companies by plan" }));
    const startup = mix.getByRole("img", { name: /^Startup: 3 companies/ });

    // Act
    await user.hover(startup);

    // Assert
    expect(startup).toHaveClass("is-active");
    expect(mix.getByText("75% of all companies")).toBeInTheDocument();
    expect(mix.getAllByText("Startup").length).toBeGreaterThan(1);

    // Act
    await user.unhover(startup);

    // Assert
    expect(mix.queryByText("75% of all companies")).not.toBeInTheDocument();
  });

  it("shows a week's total and change in a tooltip while it is hovered", async () => {
    // Arrange
    const user = renderAsSuperAdmin();
    const region = within(await screen.findByRole("region", { name: /per week, all companies/ }));
    const week = region.getByRole("img", { name: /^W51: 2,010 activities/ });

    // Act
    await user.hover(week);

    // Assert
    expect(region.getByText(/% on W50$/)).toBeInTheDocument();
  });

  it("shows recent changes and companies needing attention first", async () => {
    // Act
    renderAsSuperAdmin();

    // Assert
    const recent = within(await screen.findByRole("region", { name: "Recent activity" }));
    expect(recent.getByText("Added Sawant · plan STARTUP")).toBeInTheDocument();
    expect(recent.getByText("by Farhan M.")).toBeInTheDocument();
    const table = within(screen.getByRole("region", { name: "Companies" }));
    const names = table.getAllByRole("row").slice(1).map((r) => r.querySelector("td").textContent);
    expect(names[3]).toContain("Nexa Foods");
    expect(table.getByRole("link", { name: "See all 4" }))
      .toHaveAttribute("href", "/dashboard/companies");
  });

  it("shows a retry when the overview cannot load", async () => {
    // Arrange
    mockApi({ overview: Promise.reject(new Error("down")) });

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
