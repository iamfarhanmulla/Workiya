import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getAttendance, monthKey } from "@/lib/workDays";
import { listBranches } from "@/lib/companySetup";
import { downloadCsv } from "@/components/days/csv";
import AttendancePage from "./page";

jest.mock("./_components/mine/MyAttendance", () => ({
  __esModule: true,
  default: function MockMine() {
    return "My own attendance";
  },
}), { virtual: true });
jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getAttendance: jest.fn(),
}));
jest.mock("@/components/days/csv", () => ({
  ...jest.requireActual("@/components/days/csv"),
  downloadCsv: jest.fn(),
}));
jest.mock("@/lib/companySetup", () => ({ listBranches: jest.fn() }));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => ({ "branch.singular": "HQ" }[key]) }),
}));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));

const DATES = [
  {
    date: "2026-12-15", dow: 2, weekOff: false, future: false, today: false,
  },
  {
    date: "2026-12-16", dow: 3, weekOff: false, future: false, today: true,
  },
  {
    date: "2026-12-20", dow: 0, weekOff: true, future: true, today: false,
  },
];
const mark = (date, code, extra = {}) => ({
  date,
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
const DATA = {
  month: "2026-12",
  dates: DATES,
  rows: [{
    user: {
      id: 1, name: "Priya Deshmukh", designation: "TBM", branch: "Thane", phone: null,
    },
    marks: [
      mark("2026-12-15", "P", { late: true, dayId: 41, dayType: "Field work" }),
      mark("2026-12-16", "A"),
      mark("2026-12-20", null),
    ],
    totals: {
      present: 1, half: 0, leave: 0, absent: 1, late: 1,
    },
  }],
  kpis: {
    presentToday: 18,
    teamSize: 23,
    onLeaveToday: 2,
    notStartedToday: 3,
    attendancePct: 94,
    workingDaysSoFar: 13,
    lateStarts: 6,
    latePeople: 4,
    daysNoReport: 2,
  },
};

function renderAs(roleCode, modules = ["ATTENDANCE", "DAILY_REPORTS"]) {
  useCurrentUser.mockReturnValue({ id: 9, roleCode });
  mockSetup.mockReturnValue({ loading: false, modules });
  return { user: userEvent.setup(), ...render(<AttendancePage />) };
}

describe("AttendancePage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    getAttendance.mockResolvedValue(DATA);
    listBranches.mockResolvedValue([{ id: 5, name: "Thane" }]);
  });

  it("shows an employee their own month", () => {
    // Act
    renderAs("EMPLOYEE");

    // Assert
    expect(screen.getByText("My own attendance")).toBeInTheDocument();
    expect(getAttendance).not.toHaveBeenCalled();
  });

  it("shows the KPIs and the grid with a link per report", async () => {
    // Act
    renderAs("MANAGER");
    await screen.findByText("Priya Deshmukh");

    // Assert
    expect(getAttendance).toHaveBeenCalledWith({ month: monthKey() }, null);
    expect(screen.getByText("2 on leave · 3 not started")).toBeInTheDocument();
    expect(screen.getByText("94%")).toBeInTheDocument();
    const row = within(screen.getByRole("row", { name: /Priya Deshmukh/ }));
    const cell = row.getByRole("link", { name: /Tue, 15 Dec: Present · late start/ });
    expect(cell).toHaveAttribute("href", "/dashboard/daily-reports/41");
    expect(cell).toHaveAttribute("title", expect.stringContaining("Field work"));
    expect(row.getByText("Priya Deshmukh, Wed, 16 Dec: Absent / no report")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Wed, 16 Dec" })).toHaveClass("is-today");
    expect(screen.getByRole("list", { name: "Legend" })).toHaveTextContent("Week off");
  });

  it("changes month and HQ and exports the grid", async () => {
    // Arrange
    const { user } = renderAs("ADMIN");
    await screen.findByText("Priya Deshmukh");
    const month = screen.getByLabelText("Month");
    const other = within(month).getAllByRole("option")[1].value;

    // Act
    await user.selectOptions(month, other);
    await user.selectOptions(await screen.findByLabelText("HQ"), "5");
    await screen.findByText("Priya Deshmukh");
    await user.click(screen.getByRole("button", { name: "Export CSV" }));

    // Assert
    expect(getAttendance).toHaveBeenLastCalledWith({ month: other, branchId: 5 }, null);
    expect(downloadCsv).toHaveBeenCalledWith(
      "attendance-2026-12.csv",
      expect.stringContaining("Priya Deshmukh,TBM,Thane,P*,A,"),
    );
  });

  it("says when attendance is off or cannot load", async () => {
    // Arrange
    getAttendance.mockRejectedValueOnce(new Error("x"));

    // Act
    const off = renderAs("ADMIN", ["DAILY_REPORTS"]);
    const offText = off.container.textContent;
    off.unmount();
    renderAs("ADMIN");

    // Assert
    expect(offText).toContain("Attendance is not turned on");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load attendance");
  });
});
