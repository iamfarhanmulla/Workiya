import { configureStore } from "@reduxjs/toolkit";
import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import { resetCompanySetup } from "@/hooks/useCompanySetup";
import authReducer, { setUser } from "@/store/authSlice";
import settingsReducer from "@/store/settingsSlice";
import DashboardPage from "./page";

jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn() } }));
jest.mock("./_components/day/DayCard", () => {
  const DayCard = () => <section aria-label="Day card" />;
  return DayCard;
});

const ok = (data) => ({ data: { success: true, data } });
const page = (items, total = items.length) => ok({ items, total });

function activity(id, status, [assignedTo, assignedToName], accountName, dueAtUtc) {
  return {
    id, status, assignedTo, assignedToName, accountName, dueAtUtc,
  };
}

const PRIYA = [7, "Priya Deshmukh"];
const IMRAN = [8, "Imran Qureshi"];
const ACTIVITIES = [
  activity(1, "Completed", PRIYA, "Dr. Meera Iyer", "2026-10-22T05:00:00Z"),
  activity(2, "Pending", PRIYA, "Dr. Ananya K", "2026-10-22T09:30:00Z"),
  activity(3, "Missed", IMRAN, "Dr. Farida Shaikh", "2026-10-22T04:00:00Z"),
];

const REVIEW = {
  id: 50,
  submittedBy: 9,
  submittedByName: "Neha Gupta",
  accountName: "Dr. Lakshmi Narayanan",
  submittedAtUtc: "2026-10-22T06:00:00Z",
};

const COVERAGE = {
  totals: {
    coveragePercent: 76, completed: 38, target: 50, scheduled: 52,
  },
};
const TREND = [
  { weekStart: "2026-10-12", completed: 10, missed: 2 },
  { weekStart: "2026-10-19", completed: 14, missed: 3 },
];

function setupData(modules, access) {
  return {
    industry: null, features: {}, industries: [], modules, access,
  };
}

function mockApi({
  activities = ACTIVITIES, total, reviews = [REVIEW], fail = false,
  modules = [], access = null,
} = {}) {
  const routes = {
    "/settings/terminology": () => ok({}),
    "/setup": () => ok(setupData(modules, access)),
    "/setup/designations": () => ok([]),
    "/setup/client-types": () => ok([]),
    "/activities": () => page(activities, total ?? activities.length),
    "/submissions": () => page(reviews, reviews.length ? 12 : 0),
    "/reports/coverage": () => ok(COVERAGE),
    "/reports/trend": () => ok(TREND),
  };
  api.get.mockImplementation((path) => {
    if (fail && (path === "/activities" || path === "/submissions")) {
      return Promise.reject(new Error("500"));
    }
    if (routes[path]) return Promise.resolve(routes[path]());
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

function renderPage(roleCode) {
  const store = configureStore({
    reducer: { auth: authReducer, settings: settingsReducer },
  });
  store.dispatch(setUser({ id: 7, firstName: "Asha", roleCode }));
  render(<Provider store={store}><DashboardPage /></Provider>);
}

const reportCalls = () => api.get.mock.calls.filter(([path]) => path.startsWith("/reports"));

describe("DashboardPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetCompanySetup();
  });

  it("shows managers today's plan, their team and the review queue", async () => {
    // Arrange
    mockApi();

    // Act
    renderPage("MANAGER");

    // Assert
    const team = await screen.findByRole("region", { name: "Your team today" });
    const priyaRow = within(team).getByText("Priya Deshmukh").closest("tr");
    expect(priyaRow).toHaveTextContent("Priya Deshmukh1 still to do2150%0");
    expect(within(team).getByText("Imran Qureshi")).toBeInTheDocument();
    const hero = screen.getByRole("region", { name: "Team activities today" });
    expect(hero).toHaveTextContent("1of 3 planned33%");
    expect(hero).toHaveTextContent("2 people have activities today · 1 still to do · 1 missed");
    const reviewTile = screen.getByText("Waiting for review", { selector: "span" }).parentElement;
    expect(reviewTile).toHaveTextContent("12");
    expect(screen.getByText("Dr. Lakshmi Narayanan")).toBeInTheDocument();
    expect(screen.getByText("Newest first (showing newest 5)")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/activities", {
      params: expect.objectContaining({ page: 1, pageSize: 200, dateFrom: expect.any(String) }),
    });
  });

  it("names the page in the crumbs and highlights the first name", async () => {
    // Arrange
    mockApi();

    // Act
    renderPage("MANAGER");

    // Assert
    const crumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
    expect(crumbs).toHaveTextContent("DashboardsMy team");
    expect(screen.getByRole("heading", { level: 1 }))
      .toHaveTextContent(/^Good (morning|afternoon|evening), Asha$/);
    expect(screen.getByText("Asha")).toHaveClass("wk-hl");
    expect(await screen.findByText(/2 people have activities today, 12 waiting for review/))
      .toBeInTheDocument();
  });

  it("puts each person's activities on the field timeline", async () => {
    // Arrange
    mockApi();

    // Act
    renderPage("ADMIN");

    // Assert
    const timeline = await screen.findByRole("region", { name: "Field timeline" });
    const priya = within(timeline).getByRole("list", { name: "Priya Deshmukh's day" });
    expect(within(priya).getAllByRole("listitem")).toHaveLength(2);
    expect(within(priya).getByText(/^Dr\. Meera Iyer: Completed/)).toBeInTheDocument();
    const imran = within(timeline).getByRole("list", { name: "Imran Qureshi's day" });
    expect(within(imran).getByText(/^Dr\. Farida Shaikh: Missed/)).toBeInTheDocument();
  });

  it("adds plan coverage and the weekly trend when the company has Reports", async () => {
    // Arrange
    mockApi({ modules: ["REPORTS"] });

    // Act
    renderPage("ADMIN");

    // Assert
    const coverage = (await screen.findByText("Plan coverage")).parentElement;
    expect(coverage).toHaveTextContent("76%");
    expect(coverage).toHaveTextContent("38 of 50");
    const trend = screen.getByText("Completed vs missed").parentElement;
    expect(trend).toHaveTextContent("14this week");
    expect(trend).toHaveTextContent("Last 2 weeks: 24 completed, 5 missed");
    expect(screen.getByRole("link", { name: "Reports" }))
      .toHaveAttribute("href", "/dashboard/reports");
    expect(api.get).toHaveBeenCalledWith("/reports/coverage", {
      params: { month: expect.stringMatching(/^\d{4}-\d{2}$/) },
    });
    expect(api.get).toHaveBeenCalledWith("/reports/trend", { params: { weeks: 8 } });
  });

  it("leaves the report cards out without the module or the permission", async () => {
    // Arrange
    mockApi({ modules: ["REPORTS"], access: { REPORTS: { actions: [] } } });

    // Act
    renderPage("MANAGER");

    // Assert
    await screen.findByRole("region", { name: "Your team today" });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/setup", expect.anything()));
    expect(screen.queryByText("Plan coverage")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
    expect(reportCalls()).toEqual([]);
  });

  it("gives managers their own day card when the company has daily reports", async () => {
    // Arrange
    mockApi({ modules: ["DAILY_REPORTS"] });

    // Act
    renderPage("MANAGER");

    // Assert
    expect(await screen.findByRole("region", { name: "Day card" })).toBeInTheDocument();
  });

  it("keeps the day card off the Company Admin dashboard and without the module", async () => {
    // Arrange
    mockApi({ modules: ["DAILY_REPORTS"] });

    // Act
    renderPage("ADMIN");

    // Assert
    await screen.findByRole("region", { name: "Field timeline" });
    expect(screen.queryByRole("region", { name: "Day card" })).not.toBeInTheDocument();
  });

  it("notes when the day has more activities than one page", async () => {
    // Arrange
    mockApi({ total: 250 });

    // Act
    renderPage("ADMIN");

    // Assert
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Counts use the first 200 of 250 due today.",
    );
  });

  it("sends a field person to My day without the team queue or reports", async () => {
    // Arrange
    mockApi({ modules: ["REPORTS"] });

    // Act
    renderPage("EMPLOYEE");

    // Assert
    const crumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
    expect(crumbs).toHaveTextContent("DashboardsMy day");
    expect(screen.getAllByRole("navigation", { name: "Breadcrumb" })).toHaveLength(1);
    expect(screen.queryByRole("region", { name: "Field timeline" })).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith("/submissions", {
      params: { reviewStatus: "Pending", page: 1, pageSize: 5 },
    });
    expect(reportCalls()).toEqual([]);
  });

  it("offers a retry when today's activities fail to load", async () => {
    // Arrange
    mockApi({ fail: true });
    const user = userEvent.setup();
    renderPage("ADMIN");
    await screen.findByText(/Couldn't load today's/);
    mockApi();

    // Act
    await user.click(screen.getByRole("button", { name: "Try again" }));

    // Assert
    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Reps today" })).toBeInTheDocument();
    });
  });

  it("shows empty states when nothing is due or waiting", async () => {
    // Arrange
    mockApi({ activities: [], reviews: [] });

    // Act
    renderPage("ADMIN");

    // Assert
    expect(await screen.findAllByText("No activities due today")).toHaveLength(2);
    expect(await screen.findByText("All caught up")).toBeInTheDocument();
  });
});
