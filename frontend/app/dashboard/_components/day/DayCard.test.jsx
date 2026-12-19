import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getCompanions, getToday, startDay } from "@/lib/workDays";
import {
  PERSON, mockGeolocation, todayAnswer, workDay,
} from "@/test-utils/workDayFixtures";
import DayCard from "./DayCard";
import { setDayFlash } from "./dayFlash";

// "Add a visit" has its own tests (AddVisitSheet.test.jsx).
jest.mock("./AddVisit", () => () => <button type="button">Add a visit</button>);

jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getToday: jest.fn(),
  getCompanions: jest.fn(),
  startDay: jest.fn(),
}));

const LABELS = {
  "activity.singular": "Visit", "activity.plural": "Visits", "dailyReport.singular": "DCR",
};
const t = (key) => LABELS[key] || key;

function renderCard(answer) {
  getToday.mockResolvedValue(answer);
  render(<DayCard t={t} />);
}

describe("DayCard: not started", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getCompanions.mockResolvedValue([PERSON]);
    startDay.mockResolvedValue(workDay());
  });

  it("starts a field day with travel, company and the location", async () => {
    // Arrange
    mockGeolocation();
    const user = userEvent.setup();
    renderCard(todayAnswer());
    await screen.findByText(/planned in Kalyan West/);

    // Act
    await user.click(screen.getByRole("radio", { name: "Field work" }));
    await user.click(screen.getByRole("radio", { name: "Bike" }));
    await user.selectOptions(screen.getByLabelText("Working with"), "9");
    await user.click(screen.getByRole("button", { name: /Start my day/ }));

    // Assert
    expect(screen.getByRole("heading", { name: "Today's DCR" })).toBeInTheDocument();
    expect(screen.getByText(/Your location found · accurate to 12 m/)).toBeInTheDocument();
    expect(startDay).toHaveBeenCalledWith({
      dayTypeId: 1,
      travelModeId: 1,
      companionIds: [9],
      latitude: 19.2,
      longitude: 72.9,
      accuracyM: 12,
    });
    expect(await screen.findByText("Your day has started.")).toBeInTheDocument();
    expect(getToday).toHaveBeenCalledTimes(2);
  });

  it("will not start a field day without the location", async () => {
    // Arrange
    mockGeolocation(1);
    const user = userEvent.setup();
    renderCard(todayAnswer());
    await screen.findByRole("radio", { name: "Field work" });

    // Act
    await user.click(screen.getByRole("radio", { name: "Field work" }));
    await user.click(screen.getByRole("button", { name: /Start my day/ }));

    // Assert
    expect(screen.getByText(/Location permission was denied/)).toBeInTheDocument();
    expect(screen.getByText("Your location is needed to start the day.")).toBeInTheDocument();
    expect(startDay).not.toHaveBeenCalled();
  });

  it("asks what the meeting is on a meeting day", async () => {
    // Arrange
    mockGeolocation();
    const user = userEvent.setup();
    renderCard(todayAnswer());
    await screen.findByRole("radio", { name: "Meeting" });

    // Act
    await user.click(screen.getByRole("radio", { name: "Meeting" }));
    await user.type(screen.getByLabelText("What's the meeting?"), "Monthly review");
    await user.click(screen.getByRole("button", { name: /Start my day/ }));

    // Assert
    expect(startDay).toHaveBeenCalledWith(expect.objectContaining({
      dayTypeId: 2, meetingNote: "Monthly review",
    }));
  });

  it("sends leave for today with a reason and no location", async () => {
    // Arrange
    mockGeolocation();
    const user = userEvent.setup();
    renderCard(todayAnswer({ reviewer: PERSON }));
    await screen.findByRole("radio", { name: "Leave" });
    await user.click(screen.getByRole("radio", { name: "Leave" }));

    // Act
    await user.click(screen.getByRole("button", { name: "Send leave for today" }));
    const warned = await screen.findByText("Choose a reason for the leave.");
    await user.selectOptions(screen.getByLabelText("Reason"), "Unwell");
    await user.type(screen.getByLabelText("Note for Sanjay Patil (optional)"), "Fever");
    await user.click(screen.getByRole("button", { name: "Send leave for today" }));

    // Assert
    expect(warned).toBeInTheDocument();
    expect(screen.getByText(/goes straight to Sanjay Patil/)).toBeInTheDocument();
    expect(startDay).toHaveBeenCalledWith({ dayTypeId: 5, leaveReason: "Unwell", note: "Fever" });
    expect(await screen.findByText("Sent for today.")).toBeInTheDocument();
  });
});

describe("DayCard: other states", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGeolocation();
    getCompanions.mockResolvedValue([]);
  });

  it("asks to finish yesterday before starting today", async () => {
    // Arrange
    const pending = workDay({
      id: 40, date: "2026-12-16", status: "AUTO_CLOSED", endedAt: "2026-12-16T18:29:00Z",
    });

    // Act
    renderCard(todayAnswer({ pending: [pending] }));

    // Assert
    expect(await screen.findByText("Yesterday isn't finished")).toBeInTheDocument();
    expect(screen.getByText(/closed automatically/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Check & send yesterday/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/end?id=40");
    expect(screen.queryByRole("radio", { name: "Field work" })).not.toBeInTheDocument();
  });

  it("lets a day start when every unsent day is locked (the manager can unlock it)", async () => {
    // Arrange
    const locked = workDay({
      id: 39, date: "2026-12-12", status: "AUTO_CLOSED", locked: true, canSend: false,
    });

    // Act
    renderCard(todayAnswer({ pending: [locked] }));

    // Assert
    expect(await screen.findByText(/wasn.t sent/)).toBeInTheDocument();
    expect(screen.getByText(/Your manager can unlock it/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Check & send/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/isn.t finished/)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Field work" })).toBeInTheDocument();
  });

  it("asks to send the open day first and keeps the locked one out of the way", async () => {
    // Arrange
    const open = workDay({ id: 40, date: "2026-12-16", status: "AUTO_CLOSED" });
    const locked = workDay({
      id: 39, date: "2026-12-12", status: "AUTO_CLOSED", locked: true,
    });

    // Act
    renderCard(todayAnswer({ pending: [open, locked] }));

    // Assert
    expect(await screen.findByText("Yesterday isn't finished")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Check & send/ })).toHaveLength(1);
    expect(screen.queryByRole("radio", { name: "Field work" })).not.toBeInTheDocument();
  });

  it("shows the running day with plan progress and an End day link", async () => {
    // Arrange / Act
    renderCard(todayAnswer({ day: workDay() }));

    // Assert
    expect(await screen.findByText(/on the field/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "5 of 9 planned done" })).toBeInTheDocument();
    const counts = screen.getByRole("list", { name: "Visits done by type" });
    expect(within(counts).getByText("Doctors")).toBeInTheDocument();
    expect(within(counts).getByText("Chemist")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /End day/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/end?id=41");
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  it("shows a sent day waiting for review, editable until reviewed", async () => {
    // Arrange
    const day = workDay({
      status: "SUBMITTED", endedAt: "2026-12-17T13:10:00Z", canEdit: true, reviewer: PERSON,
    });

    // Act
    renderCard(todayAnswer({ day }));

    // Assert
    expect(await screen.findByRole("heading", { name: "DCR sent" })).toBeInTheDocument();
    expect(screen.getByText("Sanjay Patil will review it")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edit until Sanjay reviews it/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/end?id=41");
    expect(screen.getByText("Waiting for Sanjay Patil's review")).toBeInTheDocument();
  });

  it("shows the manager's note on a day sent back", async () => {
    // Arrange
    const day = workDay({
      status: "SENT_BACK", reviewedBy: PERSON, reviewNote: "Add the visit at Om Medical",
    });

    // Act
    renderCard(todayAnswer({ day }));

    // Assert
    expect(await screen.findByText(/Add the visit at Om Medical/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Fix and send again/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/end?id=41");
  });

  it("shows an approved day and the flash message from the end page", async () => {
    // Arrange
    setDayFlash("DCR sent.");
    const day = workDay({
      status: "APPROVED", reviewedBy: PERSON, endedAt: "2026-12-17T13:00:00Z",
    });

    // Act
    renderCard(todayAnswer({ day }));

    // Assert
    expect(await screen.findByRole("heading", { name: "DCR approved" })).toBeInTheDocument();
    expect(screen.getByText("Approved by Sanjay Patil")).toBeInTheDocument();
    expect(screen.getByText("DCR sent.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Edit until/ })).not.toBeInTheDocument();
  });

  it("offers a retry when the day fails to load", async () => {
    // Arrange
    getToday.mockRejectedValueOnce(new Error("500")).mockResolvedValue(todayAnswer());
    const user = userEvent.setup();
    render(<DayCard t={t} />);

    // Act
    await user.click(await screen.findByRole("button", { name: "Try again" }));

    // Assert
    expect(await screen.findByRole("radio", { name: "Field work" })).toBeInTheDocument();
  });
});
