import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { approveDays, getDayRules, listDays } from "@/lib/workDays";
import { listBranches } from "@/lib/companySetup";
import { downloadCsv } from "@/components/days/csv";
import { NAV_KEY } from "@/components/days/reportNav";
import DailyReportsPage from "./page";

jest.mock("./_components/mine/MyDailyReports", () => ({
  __esModule: true,
  default: function MockMine() {
    return "My own daily reports";
  },
}), { virtual: true });
jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  listDays: jest.fn(),
  approveDays: jest.fn(),
  getDayRules: jest.fn(),
}));
jest.mock("@/components/days/csv", () => ({
  ...jest.requireActual("@/components/days/csv"),
  downloadCsv: jest.fn(),
}));
jest.mock("@/lib/companySetup", () => ({ listBranches: jest.fn() }));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "dailyReport.plural": "DCRs", "dailyReport.singular": "DCR" }[key]),
  }),
}));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));

const day = (id, name, flags = []) => ({
  id,
  date: "2026-12-16",
  status: "SUBMITTED",
  user: {
    id: id + 100, name, designation: "TBM", branch: "Thane", phone: null,
  },
  dayType: { id: 1, name: "Field work", visitsExpected: true },
  travelMode: { id: 1, name: "Bike" },
  workedMinutes: 568,
  km: 42.6,
  visits: {
    done: 10, planned: 9, plannedDone: 8, extra: 2,
  },
  flags,
  submittedAt: null,
  canReview: true,
});
const ITEMS = [
  day(1, "Priya Deshmukh", [{ code: "FAR_VISIT", text: "3.8 km from the saved place" }]),
  day(2, "Deepak Sawant"),
  day(3, "Sneha Patil"),
];
const PAGE = {
  items: ITEMS,
  total: 3,
  page: 1,
  pageSize: 15,
  counts: {
    TO_REVIEW: 3, SENT_BACK: 2, APPROVED: 0, NOT_SENT: 1, ALL: 6,
  },
};

function renderAs(roleCode) {
  useCurrentUser.mockReturnValue({ id: 9, roleCode });
  mockSetup.mockReturnValue({ loading: false, modules: ["DAILY_REPORTS"] });
  return { user: userEvent.setup(), ...render(<DailyReportsPage />) };
}

const box = (name) => screen.getByRole("checkbox", { name: new RegExp(`^Select ${name}`) });

describe("DailyReportsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    listDays.mockResolvedValue(PAGE);
    getDayRules.mockResolvedValue({ dayTypes: [{ id: 1, name: "Field work" }], rules: {} });
    listBranches.mockResolvedValue([]);
    approveDays.mockResolvedValue({ approved: [2, 3], skipped: [] });
  });

  it("shows an employee their own reports", () => {
    // Act
    renderAs("EMPLOYEE");

    // Assert
    expect(screen.getByText("My own daily reports")).toBeInTheDocument();
    expect(listDays).not.toHaveBeenCalled();
  });

  it("lists reports to review with counts, flags and unflagged rows ticked", async () => {
    // Act
    renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Assert
    expect(screen.getByRole("heading", { name: "DCRs" })).toBeInTheDocument();
    expect(listDays).toHaveBeenCalledWith(expect.objectContaining({
      tab: "TO_REVIEW", page: 1, pageSize: 15,
    }), null);
    expect(screen.getByRole("tab", { name: "Sent back" })).toHaveTextContent("2");
    expect(screen.getByRole("img", { name: "A visit far from the client's saved location" }))
      .toBeInTheDocument();
    expect(box("Priya")).not.toBeChecked();
    expect(box("Deepak")).toBeChecked();
    expect(screen.getByRole("button", { name: "Approve selected (2)" })).toBeEnabled();
    expect(within(screen.getByRole("table")).getAllByText("10 · 8/9 plan")).toHaveLength(3);
  });

  it("approves the ticked reports and reloads", async () => {
    // Arrange
    const { user } = renderAs("ADMIN");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.click(box("Sneha"));
    await user.click(box("Priya"));
    await user.click(screen.getByRole("button", { name: "Approve selected (2)" }));

    // Assert
    expect(approveDays).toHaveBeenCalledWith([2, 1], null);
    expect(await screen.findByText("Approved 2.")).toBeInTheDocument();
    expect(listDays).toHaveBeenCalledTimes(2);
  });

  it("ticks and clears the whole page", async () => {
    // Arrange
    const { user } = renderAs("ADMIN");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.click(screen.getByRole("checkbox", { name: "Select all on this page" }));
    const all = screen.getByRole("button", { name: "Approve selected (3)" });
    await user.click(screen.getByRole("checkbox", { name: "Select all on this page" }));

    // Assert
    expect(all).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve selected (0)" })).toBeDisabled();
  });

  it("changes tab and filters, and hides bulk approve outside To review", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.click(screen.getByRole("tab", { name: "Approved" }));
    await user.selectOptions(screen.getByLabelText("Dates"), "lastMonth");
    await user.selectOptions(await screen.findByLabelText("Day type"), "1");
    await user.click(screen.getByLabelText("Only flagged"));

    // Assert
    expect(listDays).toHaveBeenLastCalledWith(expect.objectContaining({
      tab: "APPROVED", dayTypeId: 1, flagged: true,
    }), null);
    expect(screen.queryByRole("button", { name: /approve selected/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /^Select Priya/ })).not.toBeInTheDocument();
  });

  it("remembers the list order when a report opens", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.click(screen.getByRole("link", { name: /Review Deepak/ }));

    // Assert
    expect(window.sessionStorage.getItem(NAV_KEY)).toBe("[1,2,3]");
  });

  it("exports every report of the filter as CSV", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Act
    await user.click(screen.getByRole("button", { name: "Export CSV" }));

    // Assert
    expect(listDays).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1, pageSize: 1000,
    }), null);
    expect(downloadCsv).toHaveBeenCalledWith(
      expect.stringMatching(/^daily-reports-to_review-\d{4}-\d{2}-\d{2}\.csv$/),
      expect.stringContaining("Deepak Sawant"),
    );
  });

  it("says when nothing matches and when loading fails", async () => {
    // Arrange
    listDays.mockResolvedValueOnce({ ...PAGE, items: [], total: 0 })
      .mockRejectedValueOnce(new Error("x"));
    const { user } = renderAs("MANAGER");

    // Act
    const empty = (await screen.findByText("Nothing here")).textContent;
    await user.click(screen.getByRole("tab", { name: "All" }));

    // Assert
    expect(empty).toBe("Nothing here");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load reports");
  });
});
