import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  approveTourPrograms, decideChangeRequest, getTourRules, listChangeRequests, listTourPrograms,
  remindTourPrograms,
} from "@/lib/tourReview";
import { listBranches, listDesignations } from "@/lib/companySetup";
import TourProgramsPage from "./page";

jest.mock("@/lib/tourReview", () => ({
  ...jest.requireActual("@/lib/tourReview"),
  listTourPrograms: jest.fn(),
  approveTourPrograms: jest.fn(),
  remindTourPrograms: jest.fn(),
  listChangeRequests: jest.fn(),
  decideChangeRequest: jest.fn(),
  getTourRules: jest.fn(),
}));
jest.mock("@/lib/companySetup", () => ({ listBranches: jest.fn(), listDesignations: jest.fn() }));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(() => Promise.resolve({ data: { success: true, data: [] } })) },
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({
    t: (key) => ({
      "tourProgram.singular": "Tour program", "tourProgram.plural": "Tour programs",
    }[key] || key),
  }),
}));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));

const person = (id, name) => ({
  id, name, designation: "TBE", branch: "Pune", phone: null,
});
const row = (id, user, status, extra = {}) => ({
  id,
  user,
  status,
  plannedDays: 24,
  workingDays: 24,
  fieldDays: 20,
  plannedVisits: 200,
  coveragePct: 95,
  warningCount: 0,
  submittedAt: "2026-12-16T13:10:00Z",
  sentLate: false,
  reviewedAt: null,
  canReview: true,
  canRemind: false,
  ...extra,
});
const DATA = {
  month: "2027-01",
  deadline: "2026-12-25",
  daysLeft: 8,
  teamSize: 4,
  counts: {
    ALL: 4, SUBMITTED: 2, APPROVED: 1, SENT_BACK: 0, DRAFT: 0, NOT_STARTED: 1,
  },
  kpis: {
    submitted: 2,
    submittedNoWarnings: 1,
    approved: 1,
    approvedNames: ["Ravi Kale"],
    sentBack: 0,
    sentBackNames: [],
    notSent: 1,
    drafts: 0,
    notStarted: 1,
  },
  items: [
    row(1, person(11, "Asha Rao"), "SUBMITTED"),
    row(2, person(12, "Kiran Shah"), "SUBMITTED", { warningCount: 3 }),
    row(3, person(13, "Ravi Kale"), "APPROVED", { reviewedAt: "2026-12-15T10:00:00Z" }),
    row(null, person(14, "Meera Joshi"), "NOT_STARTED", {
      plannedDays: 0, coveragePct: null, warningCount: null, submittedAt: null, canRemind: true,
    }),
  ],
  total: 4,
  page: 1,
  pageSize: 15,
  own: {
    id: 9,
    status: "DRAFT",
    plannedDays: 18,
    workingDays: 24,
    reviewer: { id: 2, name: "Vikram Rao", designation: "RSM" },
    teamJointDays: [{ date: "2027-01-07", user: person(11, "Asha Rao") }],
  },
};
const CHANGE = {
  id: 70,
  user: person(13, "Ravi Kale"),
  date: "2027-01-11",
  status: "PENDING",
  reasonCode: "MEETING",
  reasonText: "Meeting or training called",
  note: "Training moved",
  before: { dayType: "Field work", areas: ["Kothrud"], clients: 10 },
  after: { dayType: "Training", areas: [], clients: 0 },
  added: [],
  removed: [],
  moveRemovedTo: null,
  createdAt: "2026-12-17T04:00:00Z",
  canDecide: true,
};

// The person's name in the list (not the screen-reader text on the row's buttons).
const NAME = { selector: ".wk-person-name" };

function renderAs(roleCode, modules = ["TOUR_PROGRAMS"]) {
  useCurrentUser.mockReturnValue({ id: 5, roleCode });
  mockSetup.mockReturnValue({ loading: false, modules, access: null });
  return { user: userEvent.setup(), ...render(<TourProgramsPage />) };
}

describe("TourProgramsPage (reviewer list)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    listTourPrograms.mockResolvedValue(DATA);
    listChangeRequests.mockResolvedValue({ items: [CHANGE] });
    getTourRules.mockResolvedValue({ rules: { minCoveragePct: 90 } });
    listBranches.mockResolvedValue([]);
    listDesignations.mockResolvedValue([{ id: 4, name: "TBE" }]);
    approveTourPrograms.mockResolvedValue({ approved: [1], skipped: [] });
    remindTourPrograms.mockResolvedValue({ sent: [14], skipped: [] });
    decideChangeRequest.mockResolvedValue(CHANGE);
  });

  it("shows KPIs, chips, the team with clean plans ticked, and the own plan card", async () => {
    // Act
    renderAs("MANAGER");
    await screen.findByText("Asha Rao", NAME);

    // Assert
    expect(listTourPrograms).toHaveBeenCalledWith(
      expect.objectContaining({ tab: "ALL", page: 1, pageSize: 15 }),
      null,
    );
    // Waiting change requests are listed whatever month is picked.
    expect(listChangeRequests).toHaveBeenCalledWith({ status: "PENDING" }, null);
    expect(screen.getByRole("heading", { level: 1, name: "Tour programs" })).toBeInTheDocument();
    expect(screen.getByText(/4 people report to you/)).toBeInTheDocument();
    expect(screen.getByText("1 has no warnings")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Sent for approval\s*2$/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Select Asha Rao")).toBeChecked();
    expect(screen.getByLabelText("Select Kiran Shah")).not.toBeChecked();
    expect(screen.getByLabelText("Select Ravi Kale")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve selected (1)" })).toBeEnabled();
    const asha = within(screen.getByText("Asha Rao", NAME).closest("tr"));
    expect(asha.getByRole("link", { name: /Review/ }))
      .toHaveAttribute("href", "/dashboard/tour-programs/1");
    expect(screen.getByText("approved 15 Dec")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your own tour program" })).toBeInTheDocument();
    expect(screen.getByText("Goes to Vikram Rao (RSM)")).toBeInTheDocument();
    expect(screen.getByText("Asha 7 Jan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open my tour program" }))
      .toHaveAttribute("href", "/dashboard/tour-program");
  });

  it("approves the ticked plans and reminds a person who has not started", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByText("Asha Rao", NAME);

    // Act
    await user.click(screen.getByLabelText("Select Kiran Shah"));
    await user.click(screen.getByRole("button", { name: "Approve selected (2)" }));
    await user.click(screen.getByRole("button", { name: /Remind Meera Joshi/ }));

    // Assert
    expect(approveTourPrograms).toHaveBeenCalledWith([1, 2], null);
    expect(await screen.findByText("Approved 1.")).toBeInTheDocument();
    expect(remindTourPrograms).toHaveBeenCalledWith("2027-01", [14], null);
    expect(await screen.findByText("Reminder sent to Meera Joshi.")).toBeInTheDocument();
  });

  it("asks the server again for a tab, a designation and only plans with warnings", async () => {
    // Arrange
    const { user } = renderAs("ADMIN");
    await screen.findByText("Asha Rao", NAME);

    // Act
    await user.click(screen.getByRole("button", { name: /^Not started\s*1$/ }));
    await user.selectOptions(await screen.findByLabelText("Designation"), "4");
    await user.click(screen.getByLabelText("Only with warnings"));

    // Assert
    expect(listTourPrograms).toHaveBeenLastCalledWith(expect.objectContaining({
      tab: "NOT_STARTED", designationId: 4, onlyWarnings: true, page: 1,
    }), null);
    expect(screen.queryByRole("heading", { name: /Your own/ })).not.toBeInTheDocument();
  });

  it("approves a change request in place and declines one with a note", async () => {
    // Arrange
    const { user } = renderAs("MANAGER");
    await screen.findByText("Field work · Kothrud · 10 clients");

    // Act
    await user.click(screen.getByRole("button", { name: /^Approve Ravi Kale's change/ }));
    await user.click(await screen.findByRole("button", { name: /^Decline Ravi Kale's change/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Note for Ravi/), "Keep the field day");
    await user.click(within(dialog).getByRole("button", { name: "Decline" }));

    // Assert
    expect(decideChangeRequest).toHaveBeenNthCalledWith(1, 70, { decision: "APPROVE" }, null);
    expect(decideChangeRequest).toHaveBeenNthCalledWith(
      2,
      70,
      { decision: "DECLINE", note: "Keep the field day" },
      null,
    );
    expect(screen.getByText("Meeting or training called · \"Training moved\"")).toBeInTheDocument();
  });

  it("is not for employees or companies without the module", () => {
    // Act
    const employee = renderAs("EMPLOYEE");
    const text = employee.container.textContent;
    employee.unmount();
    renderAs("ADMIN", []);

    // Assert
    expect(text).toContain("Reviewing tour programs is not part of your role");
    expect(screen.getByText("Tour programs are not turned on")).toBeInTheDocument();
    expect(listTourPrograms).not.toHaveBeenCalled();
  });

  it("waits for a Super Admin to pick the company", async () => {
    // Act
    renderAs("SUPER_ADMIN");

    // Assert
    expect(await screen.findByText("Choose a company to see its tour programs"))
      .toBeInTheDocument();
    expect(listTourPrograms).not.toHaveBeenCalled();
  });
});
