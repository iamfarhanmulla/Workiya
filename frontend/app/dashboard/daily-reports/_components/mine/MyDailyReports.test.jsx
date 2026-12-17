import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMyDays } from "@/lib/workDays";
import { LEAVE, workDay } from "@/test-utils/workDayFixtures";
import MyDailyReports from "./MyDailyReports";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getMyDays: jest.fn(),
}));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({ "dailyReport.plural": "DCRs", "activity.plural": "Calls" }[key] || key),
  }),
}));
let mockModuleOff = false;
jest.mock("@/components/days/useModuleOff", () => () => mockModuleOff);

const REAL_TIMERS = ["setTimeout", "clearTimeout", "setInterval", "clearInterval",
  "setImmediate", "clearImmediate", "queueMicrotask", "nextTick"];

const DAYS = [
  workDay({
    status: "SUBMITTED", endedAt: "2026-12-17T13:10:00Z", workedMinutes: 568, km: 42.6,
  }),
  workDay({
    id: 40, date: "2026-12-16", status: "APPROVED", dayType: LEAVE,
  }),
];

describe("MyDailyReports", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModuleOff = false;
    jest.useFakeTimers({ now: new Date(2026, 11, 17, 12), doNotFake: REAL_TIMERS });
  });

  afterEach(() => jest.useRealTimers());

  it("lists this month's own reports with their status, 15 per page", async () => {
    // Arrange
    getMyDays.mockResolvedValue({
      items: DAYS, total: 20, page: 1, pageSize: 15,
    });

    // Act
    render(<MyDailyReports />);

    // Assert
    const table = await screen.findByRole("table", { name: "My DCRs" });
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("9h 28m");
    expect(rows[1]).toHaveTextContent("7 (5 of 9 planned)");
    expect(rows[1]).toHaveTextContent("42.6 km");
    expect(rows[1]).toHaveTextContent("Waiting for review");
    expect(rows[2]).toHaveTextContent("Leave");
    expect(rows[2]).toHaveTextContent("Approved");
    expect(getMyDays).toHaveBeenCalledWith({ page: 1, pageSize: 15, month: "2026-12" });
    expect(screen.getByText("Showing 1–15 of 20")).toBeInTheDocument();
  });

  it("opens a report from its row and pages and filters the list", async () => {
    // Arrange
    getMyDays.mockResolvedValue({
      items: DAYS, total: 20, page: 1, pageSize: 15,
    });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<MyDailyReports />);
    const table = await screen.findByRole("table");

    // Act
    await user.click(within(table).getAllByRole("row")[1].cells[1]);
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    await user.selectOptions(screen.getByLabelText("Month"), "");

    // Assert
    expect(mockPush).toHaveBeenCalledWith("/dashboard/daily-reports/41");
    expect(within(table).getAllByRole("link")[0])
      .toHaveAttribute("href", "/dashboard/daily-reports/41");
    expect(getMyDays).toHaveBeenCalledWith({ page: 2, pageSize: 15, month: "2026-12" });
    expect(getMyDays).toHaveBeenLastCalledWith({ page: 1, pageSize: 15 });
  });

  it("shows an empty state, and a note when the module is off", async () => {
    // Arrange
    getMyDays.mockResolvedValue({
      items: [], total: 0, page: 1, pageSize: 15,
    });

    // Act
    const view = render(<MyDailyReports />);
    const empty = await screen.findByText("No DCRs yet");
    mockModuleOff = true;
    view.rerender(<MyDailyReports />);

    // Assert
    expect(empty).not.toBeInTheDocument();
    expect(screen.getByText("DCRs are not turned on")).toBeInTheDocument();
  });

  it("offers a retry when the list fails", async () => {
    // Arrange
    getMyDays.mockRejectedValueOnce({ response: { data: {} } }).mockResolvedValue({
      items: DAYS, total: 2, page: 1, pageSize: 15,
    });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<MyDailyReports />);

    // Act
    await user.click(await screen.findByRole("button", { name: "Try again" }));

    // Assert
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
