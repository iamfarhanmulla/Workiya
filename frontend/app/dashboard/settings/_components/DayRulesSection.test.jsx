import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getDayRules, saveDayRules } from "@/lib/workDays";
import DayRulesSection from "./DayRulesSection";

jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getDayRules: jest.fn(),
  saveDayRules: jest.fn(),
}));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));

const TYPE = (id, code, name, extra = {}) => ({
  id,
  code,
  name,
  icon: "work",
  countsAs: "PRESENT",
  visitsExpected: false,
  locationNeeded: true,
  shownToReps: true,
  sortOrder: id,
  ...extra,
});
const DATA = {
  rules: {
    weekOff: [0],
    lateAfter: "10:30",
    fullDayMinutes: 420,
    halfDayMinutes: 240,
    autoCloseAt: "23:59",
    sendWithinDays: 3,
    editAfterSend: true,
    finishYesterdayFirst: true,
    locationRequired: true,
    farVisitMeters: 800,
    kmAuto: true,
    reviewer: "DIRECT_MANAGER",
  },
  dayTypes: [
    TYPE(1, "FIELD", "Field work", { visitsExpected: true }),
    TYPE(2, null, "Stockist day", { shownToReps: false }),
  ],
  travelModes: [{ id: 1, name: "Bike", sortOrder: 0 }, { id: 2, name: "Car", sortOrder: 1 }],
};

function renderSection(modules = ["DAILY_REPORTS"], companyId = null) {
  mockSetup.mockReturnValue({ modules });
  const notify = jest.fn();
  const view = render(<DayRulesSection companyId={companyId} notify={notify} />);
  return { user: userEvent.setup(), notify, ...view };
}

describe("DayRulesSection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getDayRules.mockResolvedValue(DATA);
    saveDayRules.mockResolvedValue(DATA);
  });

  it("is hidden when the company does not use daily reports", () => {
    // Act
    const { container } = renderSection([]);

    // Assert
    expect(container).toBeEmptyDOMElement();
    expect(getDayRules).not.toHaveBeenCalled();
  });

  it("shows day types, travel modes and the rules", async () => {
    // Act
    renderSection();
    await screen.findByText("Field work");

    // Assert
    expect(screen.getByRole("checkbox", { name: "Field work: Visits expected" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Stockist day: Shown to reps" })).not.toBeChecked();
    expect(screen.queryByRole("button", { name: "Remove Field work" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Stockist day" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sunday" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Send within days")).toHaveValue(3);
    expect(screen.getByText("Reports to (direct manager)")).toBeInTheDocument();
  });

  it("saves changed rules, a new day type and travel modes for the picked company", async () => {
    // Arrange
    const { user, notify } = renderSection(["DAILY_REPORTS"], 6);
    await screen.findByText("Field work");

    // Act
    await user.click(screen.getByRole("button", { name: "Saturday" }));
    await user.click(screen.getByRole("checkbox", { name: "Rep can edit after sending" }));
    await user.click(screen.getByRole("button", { name: /add day type/i }));
    await user.type(screen.getAllByLabelText("Day type name")[1], "Conference");
    await user.click(screen.getByRole("button", { name: "Remove Car" }));
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.type(screen.getByLabelText("New travel mode"), "Walk{Enter}");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    // Assert
    const [body, companyId] = saveDayRules.mock.calls[0];
    expect(companyId).toBe(6);
    expect(body.rules).toMatchObject({ weekOff: [0, 6], editAfterSend: false, sendWithinDays: 3 });
    expect(body.dayTypes.map((d) => d.name)).toEqual(["Field work", "Stockist day", "Conference"]);
    expect(body.travelModes.map((m) => m.name)).toEqual(["Bike", "Walk"]);
    expect(notify).toHaveBeenCalledWith("Daily report rules saved.", "success");
    expect(getDayRules).toHaveBeenCalledTimes(2);
  });

  it("locks location and visits off when a day type counts as leave", async () => {
    // Arrange
    const { user } = renderSection(["DAILY_REPORTS"]);
    await screen.findByText("Field work");
    await user.click(screen.getByRole("button", { name: /add day type/i }));
    await user.type(screen.getAllByLabelText("Day type name")[1], "Comp off");
    await user.click(screen.getByRole("checkbox", { name: "Comp off: Visits expected" }));

    // Act
    await user.selectOptions(screen.getByLabelText("Comp off counts as"), "LEAVE");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    // Assert
    const location = screen.getByRole("checkbox", { name: "Comp off: Location needed" });
    expect(location).toBeDisabled();
    expect(location).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Comp off: Visits expected" })).toBeDisabled();
    expect(saveDayRules.mock.calls[0][0].dayTypes.find((d) => d.name === "Comp off"))
      .toMatchObject({ countsAs: "LEAVE", visitsExpected: false, locationNeeded: false });
  });

  it("refuses all seven days as week off", async () => {
    // Arrange
    const { user, notify } = renderSection(["DAILY_REPORTS"]);
    await screen.findByText("Field work");

    // Act
    await ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].reduce(
      (previous, day) => previous.then(() => user.click(screen.getByRole("button", { name: day }))),
      Promise.resolve(),
    );
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    // Assert
    expect(notify).toHaveBeenCalledWith(expect.stringMatching(/at least one working day/), "error");
    expect(saveDayRules).not.toHaveBeenCalled();
  });

  it("resets the rules to the defaults but keeps them unsaved", async () => {
    // Arrange
    const { user } = renderSection();
    await screen.findByText("Field work");

    // Act
    await user.click(screen.getByRole("button", { name: "Reset to defaults" }));

    // Assert
    expect(screen.getByLabelText("Send within days")).toHaveValue(2);
    expect(screen.getByLabelText("Far visit metres")).toHaveValue(500);
    expect(saveDayRules).not.toHaveBeenCalled();
  });

  it("refuses to save a form with a problem, and reports a failed save", async () => {
    // Arrange
    saveDayRules.mockRejectedValueOnce({ response: { data: { message: "Bad rules" } } });
    const { user, notify } = renderSection();
    await screen.findByText("Field work");
    const half = screen.getByLabelText("Half day hours");

    // Act
    await user.clear(half);
    await user.type(half, "9");
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    await user.clear(half);
    await user.type(half, "4");
    await user.selectOptions(screen.getByLabelText("Stockist day counts as"), "LEAVE");
    await user.click(screen.getByRole("button", { name: "Remove Stockist day" }));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    // Assert
    expect(notify)
      .toHaveBeenNthCalledWith(1, "A half day must be shorter than a full day.", "error");
    expect(await within(document.body).findByText("Field work")).toBeInTheDocument();
    expect(notify).toHaveBeenLastCalledWith("Bad rules", "error");
  });

  it("shows a load error with a retry", async () => {
    // Arrange
    getDayRules.mockRejectedValueOnce(new Error("x"));

    // Act
    renderSection();

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the rules");
  });
});
