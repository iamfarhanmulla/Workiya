import { configureStore } from "@reduxjs/toolkit";
import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { api } from "@/lib/apiClient";
import authReducer, { setUser } from "@/store/authSlice";
import MyDay from "./MyDay";

jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn() } }));

let mockCanAdd = false;
jest.mock("@/hooks/useCan", () => ({
  useCan: () => (moduleKey, action) => mockCanAdd && moduleKey === "VISITS" && action === "ADD",
}));

let mockModules = [];
jest.mock("@/hooks/useHasModule", () => ({
  useHasModule: () => (key) => mockModules.includes(key),
}));
jest.mock("./day/DayCard", () => {
  const DayCard = () => <section aria-label="Day card" />;
  return DayCard;
});

const LABELS = {
  "activity.singular": "Visit", "activity.plural": "Visits", "account.plural": "Doctors",
};
const t = (key) => LABELS[key] || key;

// Wednesday 16 December 2026, 11:00 local time.
const NOW = new Date(2026, 11, 16, 11, 0);
const at = (day, hour) => new Date(2026, 11, day, hour, 0).toISOString();
const page = (items, total = items.length) => ({
  data: { success: true, data: { items, total } },
});

function activity(id, status, accountName, dueAtUtc, assignedTo = 7) {
  return {
    id, status, accountName, dueAtUtc, assignedTo, activityTypeName: "Call",
  };
}

const TODAY = [
  activity(1, "Completed", "Dr. Meena Joshi", at(16, 9)),
  activity(2, "Pending", "Dr. Anil Kulkarni", at(16, 12)),
  activity(3, "Pending", "City Chemists", at(16, 10)),
  activity(4, "Pending", "Someone else's client", at(16, 13), 8),
];
const WEEK = [
  activity(11, "Completed", "A", at(15, 10)),
  activity(12, "Completed", "B", at(15, 11)),
  activity(13, "Completed", "C", at(16, 9)),
];
const UPCOMING = [
  activity(21, "Pending", "Dr. Kavita Nair", at(18, 10)),
  activity(22, "Pending", "Sai Pharma", at(17, 15)),
  activity(23, "Cancelled", "Dropped client", at(17, 9)),
];
const REPORTS = [
  {
    id: 31,
    accountName: "Om Medical",
    reviewStatus: "Rejected",
    reviewComment: "Add the stock count",
    submittedAtUtc: at(15, 18),
  },
  {
    id: 32, accountName: "Dr. Ramesh Shah", reviewStatus: "Approved", submittedAtUtc: at(14, 18),
  },
];

const ACTIVITY_TOTALS = { Completed: 168, Missed: 3 };
const REVIEW_TOTALS = { Pending: 4, Rejected: 2 };

function activitiesFor(params) {
  if (params.pageSize === 1) {
    const prevMonth = params.dateFrom === new Date(2026, 10, 1).toISOString();
    return page([], prevMonth ? 150 : ACTIVITY_TOTALS[params.status]);
  }
  if (params.status === "Completed") return page(WEEK);
  if (params.dateFrom === new Date(2026, 11, 17).toISOString()) return page(UPCOMING);
  return page(TODAY);
}

function mockApi({ failToday = false } = {}) {
  api.get.mockImplementation((path, { params }) => {
    if (path === "/activities" && failToday && !params.assignedTo) {
      return Promise.reject(new Error("500"));
    }
    if (path === "/activities") return Promise.resolve(activitiesFor(params));
    if (path === "/submissions" && params.reviewStatus) {
      return Promise.resolve(page([], REVIEW_TOTALS[params.reviewStatus]));
    }
    if (path === "/submissions") return Promise.resolve(page(REPORTS));
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

function renderMyDay(user = { id: 7, firstName: "Priya", roleCode: "EMPLOYEE" }) {
  const store = configureStore({ reducer: { auth: authReducer } });
  store.dispatch(setUser(user));
  render(<Provider store={store}><MyDay t={t} /></Provider>);
}

const tile = (label) => screen.getByText(label).closest(".wk-stat");
// Only the clock is faked; timers stay real so promises and user events run as usual.
const REAL_TIMERS = ["setTimeout", "clearTimeout", "setInterval", "clearInterval",
  "setImmediate", "clearImmediate", "queueMicrotask", "nextTick"];

describe("MyDay", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCanAdd = false;
    mockModules = [];
    jest.useFakeTimers({ now: NOW, doNotFake: REAL_TIMERS });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("greets the person and shows today's progress and the next visit", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("Good morning, Priya");
    expect(within(heading).getByText("Priya")).toHaveClass("wk-hl");
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(crumbs).toHaveTextContent("DashboardsMy day");
    const heroTitle = await screen.findByRole("heading", { name: "Today's visits" });
    const hero = heroTitle.closest("section");
    expect(hero).toHaveTextContent("1of 3 done");
    expect(hero).toHaveTextContent("Next: City Chemists");
    expect(hero).toHaveTextContent("behind");
    expect(within(hero).getByRole("img", { name: "33% of today's plan done, 67% expected by now" }))
      .toBeInTheDocument();
    expect(screen.getByText(/next visit was due at/)).toBeInTheDocument();
  });

  it("lists only the person's own plan for today in time order", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    const plan = await screen.findByRole("region", { name: "My plan today" });
    const rows = within(plan).getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain("Dr. Meena Joshi");
    expect(rows[1]).toContain("City Chemists");
    expect(rows[1]).toContain("overdue");
    expect(rows[2]).toContain("Dr. Anil Kulkarni");
    expect(within(plan).getByText("1 of 3 done")).toBeInTheDocument();
    expect(within(plan).getByRole("link", { name: "All my visits" }))
      .toHaveAttribute("href", "/dashboard/activities");
  });

  it("shows own month and review totals from the API", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    await waitFor(() => expect(tile("Done this month")).toHaveTextContent("168"));
    expect(tile("Done this month")).toHaveTextContent("12% more than by this day last month");
    expect(tile("Done this month")).toHaveTextContent("vs 150 by this day in November");
    expect(tile("Missed this month")).toHaveTextContent("3");
    expect(tile("Waiting for review")).toHaveTextContent("4");
    expect(tile("Sent back")).toHaveTextContent("2");
    expect(api.get).toHaveBeenCalledWith("/submissions", {
      params: expect.objectContaining({ submittedBy: 7, reviewStatus: "Pending" }),
    });
    expect(api.get).toHaveBeenCalledWith("/activities", {
      params: expect.objectContaining({ assignedTo: 7, status: "Missed", pageSize: 1 }),
    });
  });

  it("draws completed visits for the last five working days", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    expect(await screen.findByText("Today", { selector: "small" })).toBeInTheDocument();
    const bars = [...document.querySelectorAll(".wk-hbar")].map((b) => b.textContent);
    expect(bars).toEqual(["0Fri", "0Sat", "0Mon", "2Tue", "1Today"]);
  });

  it("shows recent reports with their review status and what is coming up", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    const reports = await screen.findByRole("region", { name: "My recent reports" });
    await within(reports).findByText("Om Medical");
    expect(within(reports).getByText("Rejected")).toBeInTheDocument();
    expect(within(reports).getByText(/Add the stock count/)).toBeInTheDocument();
    expect(within(reports).getByText("Approved")).toBeInTheDocument();
    const up = screen.getByRole("region", { name: "Coming up" });
    const names = await within(up).findAllByRole("listitem");
    expect(names.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Sai Pharma"),
      expect.stringContaining("Dr. Kavita Nair"),
    ]);
    expect(within(up).getByText("Next 7 days · 2 visits")).toBeInTheDocument();
  });

  it("offers a create link only to people allowed to add visits", async () => {
    // Arrange
    mockApi();
    mockCanAdd = true;

    // Act
    renderMyDay();

    // Assert
    const link = screen.getByRole("link", { name: "New Visit" });
    expect(link).toHaveAttribute("href", "/dashboard/activities");
    await screen.findByRole("region", { name: "My plan today" });
  });

  it("shows the day card only when the company has daily reports", async () => {
    // Arrange
    mockApi();
    mockModules = ["DAILY_REPORTS"];

    // Act
    renderMyDay();

    // Assert
    expect(screen.getByRole("region", { name: "Day card" })).toBeInTheDocument();
    await screen.findByRole("region", { name: "My plan today" });
  });

  it("has no day card without the module", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    await screen.findByRole("region", { name: "My plan today" });
    expect(screen.queryByRole("region", { name: "Day card" })).not.toBeInTheDocument();
  });

  it("has no create link by default", async () => {
    // Arrange
    mockApi();

    // Act
    renderMyDay();

    // Assert
    await screen.findByRole("region", { name: "My plan today" });
    expect(screen.queryByRole("link", { name: "New Visit" })).not.toBeInTheDocument();
  });

  it("offers a retry when today's visits fail to load", async () => {
    // Arrange
    mockApi({ failToday: true });
    const user = userEvent.setup();
    renderMyDay();
    await screen.findByText(/Couldn't load today's visits/);
    mockApi();

    // Act
    await user.click(screen.getByRole("button", { name: "Try again" }));

    // Assert
    expect(await screen.findByRole("region", { name: "My plan today" })).toBeInTheDocument();
  });

  it("shows empty states when nothing is planned or sent", async () => {
    // Arrange
    api.get.mockImplementation(() => Promise.resolve(
      page([]),
    ));

    // Act
    renderMyDay({ id: 7, roleCode: "EMPLOYEE" });

    // Assert
    expect(await screen.findByText("No visits planned today")).toBeInTheDocument();
    expect(await screen.findByText("No reports yet")).toBeInTheDocument();
    expect(await screen.findByText("Nothing planned yet")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Good morning$/);
    expect(screen.getByText("No visits planned today.")).toBeInTheDocument();
  });
});
