import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  addTourComment, getTourProgram, reviewTourProgram,
} from "@/lib/tourPrograms";
import { NANDINI, program, SANJAY } from "@/test-utils/tourFixtures";
import TourProgramReviewPage from "./page";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "7" }),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock("@/lib/tourPrograms", () => ({
  ...jest.requireActual("@/lib/tourPrograms"),
  getTourProgram: jest.fn(),
  reviewTourProgram: jest.fn(),
  addTourComment: jest.fn(),
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({ useTerminology: () => ({ t: (key) => key }) }));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));

const waiting = (extra = {}) => ({
  ...program({
    status: "SUBMITTED",
    canEdit: false,
    canReview: true,
    submittedAt: "2026-12-16T05:50:00Z",
    sentLate: true,
    lastMonth: { planned: 205, donePct: 92 },
    ...extra,
  }),
  nav: {
    prevId: 6, nextId: 8, index: 1, total: 4,
  },
  history: [{
    event: "SENT", at: "2026-12-16T05:50:00Z", by: NANDINI, note: null, date: null,
  }],
  changeRequests: [],
});

function renderAs(roleCode = "MANAGER") {
  useCurrentUser.mockReturnValue({ id: 9, roleCode });
  return { user: userEvent.setup(), ...render(<TourProgramReviewPage />) };
}

describe("TourProgramReviewPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.mockReturnValue({ loading: false, modules: ["TOUR_PROGRAMS"] });
    getTourProgram.mockResolvedValue(waiting());
    reviewTourProgram.mockResolvedValue({});
    addTourComment.mockResolvedValue({ id: 1 });
  });

  it("shows the person, checks, tiles, coverage and history", async () => {
    // Act
    renderAs();
    await screen.findByRole("heading", { name: "Nandini Desai" });

    // Assert
    expect(getTourProgram).toHaveBeenCalledWith("7", null);
    expect(screen.getByRole("link", { name: "Monthly plans" }))
      .toHaveAttribute("href", "/dashboard/tour-programs");
    expect(screen.getByText("Waiting for your review")).toBeInTheDocument();
    expect(screen.getByText("Sent late")).toBeInTheDocument();
    expect(screen.getByText(/last month: 205 visits planned, 92% done/)).toBeInTheDocument();
    expect(screen.getByText("2 of 4 to review")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Next/ }))
      .toHaveAttribute("href", "/dashboard/tour-programs/8");
    expect(screen.getByText("1 thing to check")).toBeInTheDocument();
    expect(screen.getByText("2 of 4 needed visits")).toBeInTheDocument();
    expect(screen.getByText("Sent for approval by Nandini Desai")).toBeInTheDocument();
  });

  it("points at a day to check and comments on it", async () => {
    // Arrange
    const { user } = renderAs();
    await screen.findByRole("heading", { name: "Nandini Desai" });

    // Act
    await user.click(screen.getByRole("button", { name: "Show 14 Jan on the calendar" }));
    const day = screen.getByRole("button", { name: /^Thu 14 Jan/ });
    const shown = day.className;
    await user.click(day);
    await user.type(screen.getByRole("textbox", { name: "Comment on Thu 14 Jan" }), "Add two");
    await user.click(screen.getByRole("button", { name: "Add comment" }));

    // Assert
    expect(shown).toContain("is-sel");
    expect(addTourComment).toHaveBeenCalledWith("7", { date: "2027-01-14", body: "Add two" }, null);
    expect(await screen.findByText("Comment added.")).toBeInTheDocument();
  });

  it("needs a note to send back, and approves then goes to the next plan", async () => {
    // Arrange
    const { user } = renderAs();
    await screen.findByRole("heading", { name: "Nandini Desai" });
    const sendBack = screen.getByRole("button", { name: "Send back" });
    const disabledFirst = sendBack.disabled;

    // Act
    await user.type(screen.getByLabelText(/Note for Nandini/), "Fix 14 Jan");
    await user.click(sendBack);
    await user.click(screen.getByRole("button", { name: "Approve" }));

    // Assert
    expect(disabledFirst).toBe(true);
    expect(reviewTourProgram).toHaveBeenNthCalledWith(1, "7", {
      decision: "SEND_BACK", note: "Fix 14 Jan",
    }, null);
    expect(reviewTourProgram).toHaveBeenNthCalledWith(2, "7", {
      decision: "APPROVE", note: "Fix 14 Jan",
    }, null);
    expect(mockPush).toHaveBeenCalledWith("/dashboard/tour-programs/8");
  });

  it("is read only once reviewed, and for the owner", async () => {
    // Arrange
    getTourProgram.mockResolvedValue(waiting({
      status: "APPROVED",
      canReview: false,
      reviewedBy: SANJAY,
      reviewedAt: "2026-12-18T05:00:00Z",
      reviewNote: "Good plan",
    }));

    // Act
    renderAs("EMPLOYEE");
    await screen.findByRole("heading", { name: "Nandini Desai" });

    // Assert
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.getByText("Good plan")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Thu 14 Jan/ })).toBeDisabled();
    expect(within(screen.getByRole("region", { name: "History" })).getAllByRole("listitem"))
      .toHaveLength(1);
  });

  it("asks a Super Admin to pick a company and says when the module is off", async () => {
    // Act
    const { unmount } = renderAs("SUPER_ADMIN");
    const pick = screen.queryByText("Choose a company to see its monthly plan");
    unmount();
    mockSetup.mockReturnValue({ loading: false, modules: [] });
    renderAs("MANAGER");

    // Assert
    expect(pick).not.toBeNull();
    expect(screen.getByText("Your company does not use monthly plans.")).toBeInTheDocument();
    expect(getTourProgram).not.toHaveBeenCalled();
  });
});
