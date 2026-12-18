import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { listAreas } from "@/lib/companySetup";
import {
  endDay, getDay, getToday, updateDay,
} from "@/lib/workDays";
import { PERSON, mockGeolocation, workDay } from "@/test-utils/workDayFixtures";
import { takeDayFlash } from "@/app/dashboard/_components/day/dayFlash";
import EndDayPage from "./EndDayPage";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getDay: jest.fn(),
  getToday: jest.fn(),
  endDay: jest.fn(),
  updateDay: jest.fn(),
}));
jest.mock("@/lib/companySetup", () => ({ listAreas: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({
      "activity.singular": "Visit",
      "activity.plural": "Visits",
      "area.plural": "Beats",
      "area.singular": "Beat",
    }[key] || key),
  }),
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: () => ({ id: 7 }) }));
let mockTerritory = true;
jest.mock("@/hooks/useHasModule", () => ({
  useHasModule: () => (key) => key !== "TERRITORY" || mockTerritory,
}));
jest.mock("@/hooks/useCan", () => ({ useCan: () => () => true }));

const MISSED = {
  submissionId: null,
  activityId: 70,
  client: { id: 1, name: "Sunil Pawar", typeName: "Clinic" },
  area: "Kalyan West",
  planned: true,
  done: false,
  reason: null,
};
const AREAS = [
  { id: 3, name: "Kalyan West", people: [{ id: 7 }] },
  { id: 5, name: "Dombivli East", people: [{ id: 7 }] },
  { id: 6, name: "Thane", people: [] },
];

describe("EndDayPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTerritory = true;
    mockGeolocation();
    listAreas.mockResolvedValue(AREAS);
    endDay.mockResolvedValue({});
    updateDay.mockResolvedValue({});
  });

  it("ends and sends a running day with reasons, km, areas and stay", async () => {
    // Arrange
    getDay.mockResolvedValue(workDay({ visitList: [MISSED], reviewer: PERSON }));
    const user = userEvent.setup();
    render(<EndDayPage id={41} />);
    const send = await screen.findByRole("button", { name: "End day & send to Sanjay" });
    await screen.findByRole("button", { name: "Dombivli East" });

    // Act
    await user.click(send);
    const warned = await screen.findByText("Say why Sunil Pawar wasn't done.");
    await user.selectOptions(screen.getByLabelText(/Sunil Pawar/), "Closed");
    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.clear(screen.getByLabelText("Km travelled"));
    await user.type(screen.getByLabelText("Km travelled"), "42.6");
    await user.click(screen.getByRole("button", { name: "Dombivli East" }));
    await user.click(screen.getByRole("radio", { name: "Out-station" }));
    await user.type(screen.getByLabelText(/Highlight of the day/), "New client agreed");
    await user.click(send);

    // Assert
    expect(warned).toBeInTheDocument();
    expect(getDay).toHaveBeenCalledWith(41);
    expect(screen.getByRole("heading", { level: 1, name: "End your day" })).toBeInTheDocument();
    expect(screen.getByText("1 planned visit not done")).toBeInTheDocument();
    expect(screen.getByText(/Changed by you · worked out: 18.4 km/)).toBeInTheDocument();
    expect(endDay).toHaveBeenCalledWith(41, {
      areaIds: [3, 5],
      stay: "OUTSTATION",
      highlight: "New client agreed",
      kmReported: 42.6,
      missedReasons: [{ activityId: 70, reason: "Closed" }],
      latitude: 19.2,
      longitude: 72.9,
      accuracyM: 12,
    });
    expect(mockPush).toHaveBeenCalledWith("/dashboard");
    expect(takeDayFlash()).toBe("Daily report sent.");
  });

  it("asks why visits were not in the monthly plan before sending", async () => {
    // Arrange
    const offPlan = {
      ...MISSED, activityId: null, submissionId: 9, planned: false, done: true, offPlan: true,
    };
    getDay.mockResolvedValue(workDay({ status: "AUTO_CLOSED", visitList: [offPlan] }));
    const user = userEvent.setup();
    render(<EndDayPage id={41} />);
    const send = await screen.findByRole("button", { name: "Send" });

    // Act
    await user.click(send);
    const warned = await screen.findByText("Say why a visit was not in your monthly plan.");
    await user.type(
      screen.getByLabelText("Why was this visit not in your monthly plan?"),
      "Client moved to Friday",
    );
    await user.click(send);

    // Assert
    expect(warned).toBeInTheDocument();
    expect(screen.getByText("1 visit not in your monthly plan")).toBeInTheDocument();
    expect(endDay).toHaveBeenCalledWith(41, expect.objectContaining({
      offPlanReason: "Client moved to Friday",
    }));
  });

  it("uses the API's off-plan count and shows its message without the field name", async () => {
    // Arrange
    getDay.mockResolvedValue(workDay({
      status: "AUTO_CLOSED", offPlanReason: "Moved", visits: { done: 3, offPlan: 2 },
    }));
    endDay.mockRejectedValue({
      response: { data: { message: "offPlanReason: Say why these visits were not planned." } },
    });
    const user = userEvent.setup();
    render(<EndDayPage id={41} />);

    // Act
    await user.click(await screen.findByRole("button", { name: "Send" }));

    // Assert
    expect(screen.getByText("2 visits not in your monthly plan")).toBeInTheDocument();
    expect(screen.getByLabelText("Why were these visits not in your monthly plan?"))
      .toHaveValue("Moved");
    expect(await screen.findByText("Say why these visits were not planned.")).toBeInTheDocument();
    expect(endDay).toHaveBeenCalledWith(41, expect.objectContaining({ offPlanReason: "Moved" }));
  });

  it("saves changes to a sent day with PATCH", async () => {
    // Arrange
    getDay.mockResolvedValue(workDay({
      status: "SUBMITTED", canEdit: true, endedAt: "2026-12-17T13:10:00Z", workedMinutes: 568,
    }));
    const user = userEvent.setup();
    render(<EndDayPage id={41} />);

    // Act
    await user.click(await screen.findByRole("button", { name: "Save changes" }));

    // Assert
    expect(screen.getByRole("heading", { level: 1, name: "Edit daily report" }))
      .toBeInTheDocument();
    expect(screen.getByText("9h 28m")).toBeInTheDocument();
    expect(updateDay).toHaveBeenCalledWith(41, expect.objectContaining({ areaIds: [3] }));
    expect(endDay).not.toHaveBeenCalled();
  });

  it("offers only the day's areas when territory cannot be read", async () => {
    // Arrange
    mockTerritory = false;
    getDay.mockResolvedValue(workDay({ status: "AUTO_CLOSED" }));

    // Act
    render(<EndDayPage id={41} />);

    // Assert
    const areas = await screen.findByRole("group", { name: "Beats covered" });
    expect(within(areas).getAllByRole("button").map((b) => b.textContent))
      .toEqual(["Kalyan West"]);
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    expect(listAreas).not.toHaveBeenCalled();
  });

  it("keeps the page open and says why when sending fails", async () => {
    // Arrange
    getDay.mockResolvedValue(workDay({ status: "SENT_BACK", canEdit: true }));
    updateDay.mockRejectedValue({ response: { data: { message: "This day is locked." } } });
    const user = userEvent.setup();
    render(<EndDayPage id={41} />);

    // Act
    await user.click(await screen.findByRole("button", { name: "Send again" }));

    // Assert
    expect(await screen.findByText("This day is locked.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send again" })).toBeEnabled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("explains a reviewed day cannot be changed", async () => {
    // Arrange
    getDay.mockResolvedValue(workDay({ status: "APPROVED", canEdit: false }));

    // Act
    render(<EndDayPage id={41} />);

    // Assert
    expect(await screen.findByText("This day can't be changed now")).toBeInTheDocument();
  });

  it("without an id, loads today's day in full: missed visits need a reason", async () => {
    // Arrange (GET /days/today has no visit list; GET /days/:id has)
    getToday.mockResolvedValue({ day: workDay({ id: 41 }) });
    getDay.mockResolvedValue(workDay({ id: 41, visitList: [MISSED] }));
    const user = userEvent.setup();
    render(<EndDayPage id={null} />);
    const send = await screen.findByRole("button", { name: /End day & send/ });

    // Act
    await user.click(send);

    // Assert
    expect(getDay).toHaveBeenCalledWith(41);
    expect(screen.getByText("1 planned visit not done")).toBeInTheDocument();
    expect(await screen.findByText("Say why Sunil Pawar wasn't done.")).toBeInTheDocument();
    expect(endDay).not.toHaveBeenCalled();
  });

  it("uses today's day without an id, and says when none was started", async () => {
    // Arrange
    getToday.mockResolvedValue({ day: null });

    // Act
    render(<EndDayPage id={null} />);

    // Assert
    expect(await screen.findByText("You haven't started a day yet")).toBeInTheDocument();
    expect(getDay).not.toHaveBeenCalled();
  });
});
