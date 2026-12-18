import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getDayRules } from "@/lib/workDays";
import { getTourRules, saveTourRules } from "@/lib/tourReview";
import TourRulesSection from "./TourRulesSection";

jest.mock("@/lib/workDays", () => ({
  ...jest.requireActual("@/lib/workDays"),
  getDayRules: jest.fn(),
}));
jest.mock("@/lib/tourReview", () => ({
  ...jest.requireActual("@/lib/tourReview"),
  getTourRules: jest.fn(),
  saveTourRules: jest.fn(),
}));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({
      "tourProgram.singular": "Tour program",
      "tourProgram.plural": "Tour programs",
      "activity.plural": "Calls",
      "area.plural": "Beats",
    }[key] || key),
  }),
}));

const DATA = {
  rules: {
    approvalRequired: true,
    sendByDay: 25,
    changeMode: "WITH_APPROVAL",
    createPlannedVisits: true,
    jointOnManagerPlan: true,
    autoFillMaxAreas: 2,
    maxVisitsPerDay: 12,
    minVisitsPerDay: 8,
    minFieldDays: 18,
    minCoveragePct: 90,
    topCategoryIds: [4],
    flagOffPlan: true,
    farAreaKm: 15,
    activityTypeId: null,
  },
  categories: [
    { id: 4, name: "Gold", clientType: { code: "STORE", singular: "Store", plural: "Stores" } },
    { id: 5, name: "Silver", clientType: { code: "STORE", singular: "Store", plural: "Stores" } },
  ],
  activityTypes: [{ id: 2, name: "Store visit" }],
};
const DAY_RULES = {
  rules: { weekOff: [0] },
  dayTypes: [
    {
      id: 1, name: "Field work", visitsExpected: true, countsAs: "PRESENT", shownToReps: true,
    },
    {
      id: 2, name: "Leave", visitsExpected: false, countsAs: "LEAVE", shownToReps: true,
    },
  ],
};

function renderSection(modules = ["TOUR_PROGRAMS", "DAILY_REPORTS"]) {
  mockSetup.mockReturnValue({ modules });
  const notify = jest.fn();
  render(<TourRulesSection companyId={null} notify={notify} />);
  return { user: userEvent.setup(), notify };
}

describe("TourRulesSection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getTourRules.mockResolvedValue(DATA);
    getDayRules.mockResolvedValue(DAY_RULES);
    saveTourRules.mockResolvedValue(DATA);
  });

  it("is hidden when the company has no monthly plans", () => {
    // Act
    renderSection(["DAILY_REPORTS"]);

    // Assert
    expect(screen.queryByRole("heading", { name: "Tour programs" })).not.toBeInTheDocument();
    expect(getTourRules).not.toHaveBeenCalled();
  });

  it("shows the rules, the module note and the day types in the plan", async () => {
    // Act
    renderSection();
    await screen.findByLabelText("Send by day");

    // Assert
    expect(screen.getByRole("heading", { level: 2, name: "Tour programs" })).toBeInTheDocument();
    expect(screen.getByText(/are on for this company/)).toBeInTheDocument();
    expect(screen.getByLabelText("Send by day")).toHaveValue(25);
    expect(screen.getByRole("button", { name: "With approval" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Too many calls on a field day")).toBeInTheDocument();
    expect(screen.getByText("Gold")).toBeInTheDocument();
    expect(screen.queryByText("Silver")).not.toBeInTheDocument();
    const types = await screen.findByRole("table");
    expect(within(types).getByText("Field work")).toBeInTheDocument();
    expect(within(types).getByText("Sunday (cannot be planned)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edit day types/ }))
      .toHaveAttribute("href", "#day-rules");
  });

  it("saves changed rules and top categories", async () => {
    // Arrange
    const { user, notify } = renderSection();
    const sendBy = await screen.findByLabelText("Send by day");

    // Act
    await user.clear(sendBy);
    await user.type(sendBy, "20");
    await user.click(screen.getByRole("button", { name: "Freely" }));
    await user.click(screen.getByRole("button", { name: /Edit top categories/ }));
    await user.click(screen.getByLabelText("Silver"));
    await user.click(screen.getByRole("button", { name: "Use these" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    // Assert
    expect(saveTourRules).toHaveBeenCalledWith(expect.objectContaining({
      sendByDay: 20, changeMode: "FREELY", topCategoryIds: [4, 5], farAreaKm: 15,
    }), null);
    expect(notify).toHaveBeenCalledWith("Tour programs rules saved.", "success");
  });

  it("stops a save with a number out of range", async () => {
    // Arrange
    const { user, notify } = renderSection();
    const min = await screen.findByLabelText("Too few visits");

    // Act
    await user.clear(min);
    await user.type(min, "20");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    // Assert
    expect(notify).toHaveBeenCalledWith(
      "Too few visits must not be more than too many visits.",
      "error",
    );
    expect(saveTourRules).not.toHaveBeenCalled();
  });
});
