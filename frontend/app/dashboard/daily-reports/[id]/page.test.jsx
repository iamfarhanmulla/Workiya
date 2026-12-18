import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getDay, reviewDay, unlockDay } from "@/lib/workDays";
import { api } from "@/lib/apiClient";
import { saveReportNav } from "@/components/days/reportNav";
import DailyReportPage from "./page";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "2" }),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));
jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getDay: jest.fn(),
  reviewDay: jest.fn(),
  unlockDay: jest.fn(),
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({ useTerminology: () => ({ t: (key) => key }) }));

const PRIYA = {
  id: 50, name: "Priya Deshmukh", designation: "TBM", branch: "Thane", phone: null,
};
const DAY = {
  id: 2,
  date: "2026-12-16",
  status: "SUBMITTED",
  user: PRIYA,
  dayType: { id: 1, name: "Field work", visitsExpected: true },
  travelMode: { id: 1, name: "Bike" },
  startedAt: "2026-12-16T03:42:00Z",
  start: {
    latitude: 19.2, longitude: 72.97, accuracyM: 12, address: "Ghodbunder Road, Thane",
  },
  endedAt: "2026-12-16T13:10:00Z",
  end: {
    latitude: 19.21, longitude: 73.09, accuracyM: 10, address: "Dombivli East",
  },
  autoClosed: false,
  workedMinutes: 568,
  km: 42.6,
  kmAuto: 42.6,
  kmEdited: false,
  stay: "HQ",
  highlight: "Agreed to try the new product",
  areas: [{ id: 1, name: "Kalyan West" }],
  companions: [{ id: 9, name: "Sanjay Patil", designation: "ASM" }],
  visits: {
    done: 1,
    planned: 2,
    plannedDone: 1,
    extra: 0,
    missed: 1,
    byType: [{
      code: "DOC", singular: "Doctor", plural: "Doctors", count: 1,
    }],
  },
  flags: [{ code: "FAR_VISIT", text: "Dr. Gupta was checked in 3.8 km from the saved place." }],
  submittedAt: "2026-12-16T13:12:00Z",
  locked: false,
  canEdit: false,
  canSend: false,
  canReview: true,
  visitList: [
    {
      submissionId: 7,
      activityId: 70,
      time: "2026-12-16T07:42:00Z",
      client: {
        id: 1, name: "Dr. Prakash Gupta", typeName: "Doctor", category: "B",
      },
      area: "Kalyan West",
      minutes: 11,
      distanceM: 3800,
      far: true,
      planned: true,
      done: true,
      outcome: "Met",
      reason: null,
      companions: [{ id: 9, name: "Sanjay Patil" }],
    },
    {
      submissionId: null,
      activityId: 71,
      time: null,
      client: {
        id: 2, name: "Dr. Sunil Pawar", typeName: "Doctor", category: "A",
      },
      area: "Kalyan West",
      minutes: null,
      distanceM: null,
      far: false,
      planned: true,
      done: false,
      outcome: null,
      reason: "Doctor not available",
      companions: [],
    },
  ],
  // Oldest first, as the API sends it.
  history: [
    {
      event: "STARTED", at: "2026-12-16T03:42:00Z", by: PRIYA, note: null,
    },
    {
      event: "SENT", at: "2026-12-16T13:12:00Z", by: PRIYA, note: null,
    },
  ],
};

function renderAs(roleCode, id = 9) {
  useCurrentUser.mockReturnValue({ id, roleCode });
  return { user: userEvent.setup(), ...render(<DailyReportPage />) };
}

describe("DailyReportPage for a reviewer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    getDay.mockResolvedValue(DAY);
    reviewDay.mockResolvedValue({});
    unlockDay.mockResolvedValue({});
  });

  it("shows the KPIs, things to check, visits, details and history", async () => {
    // Act
    renderAs("MANAGER");
    await screen.findByRole("heading", { name: "Priya Deshmukh" });

    // Assert
    expect(getDay).toHaveBeenCalledWith("2", null);
    expect(screen.getByRole("link", { name: "Daily reports" }))
      .toHaveAttribute("href", "/dashboard/daily-reports");
    expect(screen.getByText("Waiting for review")).toBeInTheDocument();
    expect(screen.getByText("9h 28m")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 planned · 0 extra")).toBeInTheDocument();
    expect(screen.getByText("1 thing to check")).toBeInTheDocument();
    expect(screen.getByText(/checked in 3.8 km/)).toBeInTheDocument();
    const gupta = within(screen.getByText("Dr. Prakash Gupta").closest("tr"));
    expect(gupta.getByText("3.8 km from saved")).toBeInTheDocument();
    expect(gupta.getByText("Doctor · B · Kalyan West · with Sanjay Patil")).toBeInTheDocument();
    const pawar = within(screen.getByText("Dr. Sunil Pawar").closest("tr"));
    expect(pawar.getByText("Not done")).toBeInTheDocument();
    expect(pawar.getByText("Doctor not available")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open route in Google Maps" })).toBeInTheDocument();
    expect(screen.getByText("Sanjay Patil (ASM)")).toBeInTheDocument();
    expect(screen.getByText("At HQ")).toBeInTheDocument();
    expect(screen.getByText("Sent for review by Priya Deshmukh")).toBeInTheDocument();
    const steps = within(screen.getByRole("region", { name: "History" })).getAllByRole("listitem");
    expect(steps.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Sent for review"), expect.stringContaining("Day started"),
    ]);
    expect(screen.queryByRole("group", { name: "Other reports" })).not.toBeInTheDocument();
  });

  it("reads the visits against the approved monthly plan, with the reason", async () => {
    // Arrange
    const extra = {
      ...DAY.visitList[0],
      submissionId: 8,
      activityId: null,
      far: false,
      planned: false,
      offPlan: true,
      client: { id: 3, name: "City Stores", typeName: "Store" },
    };
    getDay.mockResolvedValue({
      ...DAY,
      flags: [{ code: "OFF_PLAN", text: "1 visit not in the approved plan" }],
      offPlanReason: "The store moved its order day",
      plan: { dayType: "Field work", areas: ["Kalyan West"], clients: 2 },
      visitList: [...DAY.visitList, extra],
    });

    // Act
    renderAs("MANAGER");
    await screen.findByRole("heading", { name: "Priya Deshmukh" });

    // Assert
    expect(screen.getByRole("columnheader", { name: "Monthly plan" })).toBeInTheDocument();
    expect(within(screen.getByText("City Stores").closest("tr")).getByText("Not in plan"))
      .toBeInTheDocument();
    expect(within(screen.getByText("Dr. Sunil Pawar").closest("tr"))
      .getByText("Planned, not done")).toBeInTheDocument();
    expect(screen.getByText("1 visit not in the approved plan")).toBeInTheDocument();
    expect(screen.getByText("\"The store moved its order day\"")).toBeInTheDocument();
    expect(screen.getByText("Priya's reason:", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Plan for this day")).toBeInTheDocument();
    expect(screen.getByText("Field work · Kalyan West · 2 clients")).toBeInTheDocument();
  });

  it("needs a note to send back, then reloads", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByRole("heading", { name: "Priya Deshmukh" });
    const sendBack = screen.getByRole("button", { name: "Send back" });
    const disabledFirst = sendBack.disabled;

    // Act
    await user.type(screen.getByLabelText(/Note for Priya/), "Fix the far visit");
    await user.click(sendBack);

    // Assert
    expect(disabledFirst).toBe(true);
    expect(reviewDay).toHaveBeenCalledWith(
      "2",
      { decision: "SEND_BACK", note: "Fix the far visit" },
      null,
    );
    expect(await screen.findByText("Report sent back.")).toBeInTheDocument();
    expect(getDay).toHaveBeenCalledTimes(2);
  });

  it("approves and moves to the next report of the list", async () => {
    // Arrange
    saveReportNav([1, 2, 3]);
    const { user } = renderAs("ADMIN");
    await screen.findByRole("heading", { name: "Priya Deshmukh" });

    // Act
    await user.click(screen.getByRole("button", { name: "Approve" }));

    // Assert
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous report" }))
      .toHaveAttribute("href", "/dashboard/daily-reports/1");
    expect(reviewDay).toHaveBeenCalledWith("2", { decision: "APPROVE" }, null);
    expect(mockPush).toHaveBeenCalledWith("/dashboard/daily-reports/3");
  });

  it("shows a failed review and unlocks a locked report", async () => {
    // Arrange
    getDay.mockResolvedValue({
      ...DAY, status: "AUTO_CLOSED", locked: true, canReview: false, flags: [],
    });
    unlockDay.mockRejectedValueOnce({ response: { data: { message: "Too late" } } });
    const { user } = renderAs("MANAGER");
    await screen.findByRole("heading", { name: "Priya Deshmukh" });

    // Act
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    const failed = await screen.findByText("Too late");
    await user.click(screen.getByRole("button", { name: "Unlock" }));

    // Assert
    expect(failed).toBeInTheDocument();
    expect(unlockDay).toHaveBeenCalledWith("2", null);
    expect(await screen.findByText("Report unlocked. It can be sent again.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  });

  it("shows an error when the report cannot be loaded", async () => {
    // Arrange
    getDay.mockRejectedValue({ response: { data: { message: "Not yours" } } });

    // Act
    renderAs("MANAGER");

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Not yours");
  });
});

describe("DailyReportPage for the person who wrote it", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("is read-only with the manager's note and a fix link", async () => {
    // Arrange
    getDay.mockResolvedValue({
      ...DAY,
      status: "SENT_BACK",
      canReview: false,
      canEdit: true,
      reviewedBy: { id: 9, name: "Sanjay Patil" },
      reviewedAt: "2026-12-16T15:00:00Z",
      reviewNote: "Please add the missed reason",
    });

    // Act
    renderAs("EMPLOYEE", 50);
    await screen.findByRole("heading", { name: "Priya Deshmukh" });

    // Assert
    expect(screen.getByText("Sent back by Sanjay Patil")).toBeInTheDocument();
    expect(screen.getAllByText("Please add the missed reason").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Fix and send again" }))
      .toHaveAttribute("href", "/dashboard/daily-reports/end?id=2");
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unlock" })).not.toBeInTheDocument();
  });
});

describe("DailyReportPage for a Super Admin", () => {
  it("asks for the company, then loads the report in it", async () => {
    // Arrange
    jest.clearAllMocks();
    window.sessionStorage.clear();
    getDay.mockResolvedValue(DAY);
    api.get.mockResolvedValue({ data: { success: true, data: [{ Id: 6, Name: "Acme" }] } });
    const { user } = renderAs("SUPER_ADMIN", 1);
    await screen.findByRole("option", { name: "Acme" });

    // Act
    await user.selectOptions(screen.getByLabelText("Company"), "6");

    // Assert
    expect(await screen.findByRole("heading", { name: "Priya Deshmukh" })).toBeInTheDocument();
    expect(getDay).toHaveBeenCalledWith("2", 6);
  });
});
