import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMyAttendance } from "@/lib/workDays";
import MyAttendance from "./MyAttendance";

jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getMyAttendance: jest.fn(),
}));
jest.mock("@/hooks/useTerminology", () => ({ useTerminology: () => ({ t: (key) => key }) }));
let mockModuleOff = false;
jest.mock("@/components/days/useModuleOff", () => () => mockModuleOff);

const REAL_TIMERS = ["setTimeout", "clearTimeout", "setInterval", "clearInterval",
  "setImmediate", "clearImmediate", "queueMicrotask", "nextTick"];

const day = (d, extra = {}) => ({
  date: `2026-12-${String(d).padStart(2, "0")}`,
  dow: 0,
  weekOff: false,
  future: d > 17,
  today: d === 17,
  ...extra,
});
const mark = (d, code, extra = {}) => ({
  date: `2026-12-${String(d).padStart(2, "0")}`,
  mark: code,
  late: false,
  dayId: null,
  startedAt: null,
  endedAt: null,
  workedMinutes: null,
  dayType: null,
  status: null,
  ...extra,
});

const DECEMBER = {
  month: "2026-12",
  dates: Array.from({ length: 31 }, (_, i) => day(i + 1, { weekOff: (i + 1) % 7 === 6 })),
  marks: [
    mark(15, "P", {
      dayId: 41,
      startedAt: "2026-12-15T03:35:00Z",
      endedAt: "2026-12-15T13:22:00Z",
      workedMinutes: 587,
      dayType: "Field work",
      status: "APPROVED",
    }),
    mark(9, "P", { late: true }),
    mark(12, "L"),
    mark(16, "A"),
    mark(17, "TODAY"),
  ],
  totals: {
    present: 11, half: 1, leave: 1, absent: 0, late: 1,
  },
};

describe("MyAttendance", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModuleOff = false;
    jest.useFakeTimers({ now: new Date(2026, 11, 17, 12), doNotFake: REAL_TIMERS });
    getMyAttendance.mockResolvedValue(DECEMBER);
  });

  afterEach(() => jest.useRealTimers());

  it("shows the month's totals and calendar with today selected", async () => {
    // Arrange / Act
    render(<MyAttendance />);

    // Assert
    const totals = await screen.findByRole("list", { name: "This month" });
    expect(within(totals).getByText("Present").previousSibling).toHaveTextContent("11");
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /9 Dec · Present · late start/ }))
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: /17 Dec · today/ }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
    expect(getMyAttendance).toHaveBeenCalledWith("2026-12");
  });

  it("shows a picked day's times, status and a link to its report", async () => {
    // Arrange
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<MyAttendance />);

    // Act
    await user.click(await screen.findByRole("button", { name: /15 Dec · Present/ }));

    // Assert
    const detail = screen.getByRole("region", { name: "Selected day" });
    expect(detail).toHaveTextContent("9h 47m · Field work");
    expect(within(detail).getByText("Approved")).toBeInTheDocument();
    expect(within(detail).getByRole("link", { name: /Open daily report/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/41");
  });

  it("says when a past day has no report and goes back a month", async () => {
    // Arrange
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<MyAttendance />);
    await user.click(await screen.findByRole("button", { name: /(^|\s)2 Dec/ }));
    const detail = screen.getByRole("region", { name: "Selected day" }).textContent;

    // Act
    await user.click(screen.getByRole("button", { name: "Previous month" }));

    // Assert
    expect(detail).toContain("No report for this day.");
    expect(getMyAttendance).toHaveBeenLastCalledWith("2026-11");
    expect(screen.getByRole("heading", { name: "November 2026" })).toBeInTheDocument();
  });

  it("explains when attendance is off or fails to load", async () => {
    // Arrange
    getMyAttendance.mockRejectedValue({ response: { data: {} } });

    // Act
    const view = render(<MyAttendance />);
    const failed = await screen.findByText("Couldn't load your attendance");
    mockModuleOff = true;
    view.rerender(<MyAttendance />);

    // Assert
    expect(failed).not.toBeInTheDocument();
    expect(screen.getByText("Attendance is not turned on")).toBeInTheDocument();
  });
});
