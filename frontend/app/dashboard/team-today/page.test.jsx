import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getTeamToday } from "@/lib/workDays";
import { listBranches } from "@/lib/companySetup";
import { api } from "@/lib/apiClient";
import TeamTodayPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));
jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getTeamToday: jest.fn(),
}));
jest.mock("@/lib/companySetup", () => ({ listBranches: jest.fn() }));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "branch.singular": "HQ", "branch.plural": "HQs" }[key]),
  }),
}));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));

const person = (id, name, extra = {}) => ({
  id, name, designation: "TBM", branch: "Thane", phone: null, ...extra,
});
const ROWS = [
  {
    user: person(1, "Amit Jadhav", { phone: "+919800000001" }),
    status: "NOT_STARTED",
    planned: 0,
    visitsDone: 0,
    companions: [],
  },
  {
    user: person(2, "Priya Deshmukh", { designation: "ASM" }),
    status: "ON_FIELD",
    dayType: "Field work",
    startedAt: "2026-12-17T03:42:00Z",
    start: { latitude: 19.2, longitude: 72.97, address: "Thane" },
    late: true,
    visitsDone: 5,
    planned: 8,
    lastActivity: { at: "2026-12-17T07:02:00Z", text: "visit", place: null },
    companions: ["Sanjay Patil"],
    dayId: 40,
  },
  {
    user: person(3, "Deepak Sawant"),
    status: "REPORT_SENT",
    dayType: "Field work",
    visitsDone: 9,
    planned: 9,
    companions: [],
  },
];
const DATA = {
  date: "2026-12-17",
  kpis: {
    team: 3,
    started: 2,
    onTime: 1,
    late: 1,
    notStarted: 1,
    onLeave: 0,
    visitsDone: 14,
    planned: 17,
    jointWorking: [],
    reportsSent: 1,
    onField: 1,
  },
  rows: ROWS,
};

const rowOf = (name) => screen.getAllByText(name)[0].closest("tr");

function renderAs(roleCode, modules = ["DAILY_REPORTS"]) {
  useCurrentUser.mockReturnValue({ id: 9, roleCode });
  mockSetup.mockReturnValue({ loading: false, modules });
  return { user: userEvent.setup(), ...render(<TeamTodayPage />) };
}

describe("TeamTodayPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    getTeamToday.mockResolvedValue(DATA);
    listBranches.mockResolvedValue([{ id: 5, name: "Thane" }]);
    api.get.mockResolvedValue({ data: { success: true, data: [{ Id: 6, Name: "Acme" }] } });
  });

  it("shows the KPIs, chips and each person's day", async () => {
    // Act
    renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Assert
    expect(getTeamToday).toHaveBeenCalledWith({}, null);
    expect(screen.getByText("1 on time · 1 late")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^All\s*3$/ }))
      .toHaveAttribute("aria-pressed", "true");
    const priya = within(rowOf("Priya Deshmukh"));
    expect(priya.getByText("On the field")).toBeInTheDocument();
    expect(priya.getByText("late")).toBeInTheDocument();
    expect(priya.getByRole("img", { name: "5 of 8" })).toBeInTheDocument();
    expect(priya.getByText("Sanjay Patil")).toBeInTheDocument();
    expect(priya.getByRole("link", { name: /map/i }))
      .toHaveAttribute("href", expect.stringContaining("19.2,72.97"));
    const amit = within(rowOf("Amit Jadhav"));
    expect(amit.getByRole("link", { name: /call/i })).toHaveAttribute("href", "tel:+919800000001");
    expect(screen.getByText("Daily report sent")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remind/i })).not.toBeInTheDocument();
    expect(screen.getByText(/needs the mobile app/)).toBeInTheDocument();
  });

  it("filters by chip, search and designation", async () => {
    // Arrange
    const { user } = renderAs("ADMIN");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.click(screen.getByRole("button", { name: /^Not started\s*1$/ }));
    const chipped = screen.queryByText("Priya Deshmukh");
    await user.click(screen.getByRole("button", { name: /^All\s*3$/ }));
    await user.selectOptions(screen.getByLabelText("Designation"), "ASM");
    const designated = screen.queryByText("Amit Jadhav");
    await user.selectOptions(screen.getByLabelText("Designation"), "All");
    await user.type(screen.getByLabelText("Search name or area"), "nobody");

    // Assert
    expect(chipped).not.toBeInTheDocument();
    expect(designated).not.toBeInTheDocument();
    expect(screen.getByText("Nobody matches")).toBeInTheDocument();
  });

  it("shows today's planned area and finds people away from their plan", async () => {
    // Arrange
    const rows = [
      {
        ...ROWS[1], plannedAreas: ["Kalyan West"], plannedClients: 9, planMatch: "AWAY",
      },
      {
        ...ROWS[2], plannedAreas: ["Thane"], plannedClients: 8, planMatch: "IN_PLAN",
      },
      ROWS[0],
    ];
    getTeamToday.mockResolvedValue({ ...DATA, rows, kpis: { ...DATA.kpis, awayFromPlan: 1 } });
    const { user } = renderAs("MANAGER", ["DAILY_REPORTS", "TOUR_PROGRAMS"]);
    await screen.findByText("Priya Deshmukh");

    // Act
    const heading = screen.getByRole("columnheader", { name: "Planned area" });
    const priya = within(rowOf("Priya Deshmukh"));
    const away = priya.getByText("Not in plan now");
    await user.click(screen.getByRole("button", { name: /^Away from plan\s*1$/ }));

    // Assert
    expect(heading).toBeInTheDocument();
    expect(away).toBeInTheDocument();
    expect(priya.getByText("9 clients")).toBeInTheDocument();
    expect(screen.getByText("7.0 per person · plan 17 · 1 away from plan")).toBeInTheDocument();
    expect(screen.queryByText("Deepak Sawant")).not.toBeInTheDocument();
    expect(screen.getByText("Kalyan West")).toBeInTheDocument();
  });

  it("leaves the plan column and chip out without monthly plans", async () => {
    // Act
    renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Assert
    expect(screen.queryByRole("columnheader", { name: "Planned area" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Away from plan/ })).not.toBeInTheDocument();
  });

  it("loads yesterday and one HQ when chosen", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.selectOptions(screen.getByLabelText("Day"), "yesterday");
    await user.selectOptions(await screen.findByLabelText("HQ"), "5");

    // Assert
    expect(getTeamToday).toHaveBeenLastCalledWith(
      { date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), branchId: 5 },
      null,
    );
  });

  it("shows an error with a retry", async () => {
    // Arrange
    getTeamToday.mockRejectedValueOnce({ response: { data: { message: "Nope" } } });

    // Act
    renderAs("MANAGER");

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load team today");
  });

  it("is not for employees or companies without daily reports", () => {
    // Act
    const employee = renderAs("EMPLOYEE");
    const text = employee.container.textContent;
    employee.unmount();
    renderAs("ADMIN", []);

    // Assert
    expect(text).toContain("Team today is not available");
    expect(screen.getByText("Team today is not available")).toBeInTheDocument();
    expect(getTeamToday).not.toHaveBeenCalled();
  });

  it("lets a Super Admin pick the company first", async () => {
    // Arrange
    const { user } = renderAs("SUPER_ADMIN");
    await screen.findByRole("option", { name: "Acme" });
    const before = getTeamToday.mock.calls.length;

    // Act
    await user.selectOptions(screen.getByLabelText("Company"), "6");
    await screen.findByText("Priya Deshmukh");

    // Assert
    expect(before).toBe(0);
    expect(getTeamToday).toHaveBeenCalledWith({}, 6);
    expect(listBranches).toHaveBeenCalledWith(6);
  });
});
