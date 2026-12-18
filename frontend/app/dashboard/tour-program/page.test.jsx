import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  autoFillMonth, getMyTourClients, getMyTourProgram, requestTourChange, saveTourDay,
  sendTourProgram, withdrawTourProgram,
} from "@/lib/tourPrograms";
import {
  CLIENTS, client, fieldDay, mine, SANJAY,
} from "@/test-utils/tourFixtures";
import TourProgramPage from "./page";

jest.mock("@/lib/tourPrograms", () => ({
  ...jest.requireActual("@/lib/tourPrograms"),
  getMyTourProgram: jest.fn(),
  getMyTourClients: jest.fn(),
  saveTourDay: jest.fn(),
  sendTourProgram: jest.fn(),
  withdrawTourProgram: jest.fn(),
  autoFillMonth: jest.fn(),
  requestTourChange: jest.fn(),
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => ({ useTerminology: () => ({ t: (key) => key }) }));
const mockSetup = jest.fn();
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: (...a) => mockSetup(...a) }));
const mockCan = jest.fn();
jest.mock("@/hooks/useCan", () => ({ useCan: () => mockCan }));

function renderAs(roleCode = "EMPLOYEE") {
  useCurrentUser.mockReturnValue({ id: 50, roleCode });
  return { user: userEvent.setup(), ...render(<TourProgramPage />) };
}

describe("TourProgramPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.mockReturnValue({ loading: false, modules: ["TOUR_PROGRAMS"], access: null });
    mockCan.mockReturnValue(true);
    getMyTourProgram.mockResolvedValue(mine());
    getMyTourClients.mockResolvedValue(CLIENTS);
    sendTourProgram.mockResolvedValue({ program: { status: "SUBMITTED" } });
    saveTourDay.mockResolvedValue({ program: {} });
    autoFillMonth.mockResolvedValue({ filled: 3 });
  });

  it("shows a draft with its banner, tiles, calendar, checks and actions", async () => {
    // Act
    renderAs();
    await screen.findByRole("heading", { name: "My monthly plan" });

    // Assert
    expect(getMyTourProgram).toHaveBeenCalledWith(null);
    expect(await screen.findByText(/4 clients/)).toBeInTheDocument();
    expect(getMyTourClients).toHaveBeenCalledWith("2027-01");
    expect(screen.getByText("Draft · send by Fri 25 Dec")).toBeInTheDocument();
    expect(screen.getByText(/8 days left\. Plan the 24 empty days/)).toBeInTheDocument();
    expect(screen.getByText(/reviewed by Sanjay Patil \(ASM\)/)).toBeInTheDocument();
    expect(screen.getByText("24 days still empty")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "January 2027" })).toBeInTheDocument();
    expect(screen.getByText("Thu 14 Jan · 2 visits")).toBeInTheDocument();
    expect(screen.getByText(/Sanjay sees the same list/)).toBeInTheDocument();
    expect(screen.getByText("Draft started by Nandini Desai")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy last month" })).toBeEnabled();
  });

  it("fills and sends the month, then reloads it", async () => {
    // Arrange
    const { user } = renderAs();
    await screen.findByRole("heading", { name: "My monthly plan" });

    // Act
    await user.click(screen.getByRole("button", { name: "Auto-fill month" }));
    await user.click(screen.getByRole("button", { name: "Send for approval" }));

    // Assert
    expect(autoFillMonth).toHaveBeenCalledWith("2027-01");
    expect(await screen.findByText("Filled 3 empty days.")).toBeInTheDocument();
    expect(sendTourProgram).toHaveBeenCalledWith("2027-01");
    expect(await screen.findByText("Sent for approval.")).toBeInTheDocument();
    expect(getMyTourProgram).toHaveBeenCalledTimes(3);
  });

  it("plans a day in the drawer and closes it after saving", async () => {
    // Arrange
    const { user } = renderAs();
    await screen.findByRole("heading", { name: "My monthly plan" });

    // Act
    await user.click(screen.getByRole("button", { name: /^Mon 18 Jan/ }));
    const dialog = screen.getByRole("dialog", { name: "Plan a day · Mon 18 Jan 2027" });
    await user.click(within(dialog).getByRole("checkbox", { name: /Girish Gowda/ }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    // Assert
    expect(saveTourDay).toHaveBeenCalledWith("2027-01-18", expect.objectContaining({
      dayTypeId: 1, accountIds: [3],
    }));
    expect(await screen.findByText("Day saved.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("takes a waiting plan back and steps to next month", async () => {
    // Arrange
    getMyTourProgram.mockResolvedValue(mine({
      status: "SUBMITTED",
      canEdit: false,
      canSend: false,
      canWithdraw: true,
      submittedAt: "2026-12-16T13:10:00Z",
    }));
    withdrawTourProgram.mockResolvedValue({ program: {} });
    const { user } = renderAs("MANAGER");
    await screen.findByText("Waiting for Sanjay Patil's review");

    // Act
    await user.click(screen.getByRole("button", { name: "Take back to edit" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));

    // Assert
    expect(screen.getByText(/until Sanjay opens it/)).toBeInTheDocument();
    expect(withdrawTourProgram).toHaveBeenCalledWith("2027-01");
    expect(getMyTourProgram).toHaveBeenLastCalledWith("2027-02");
  });

  it("shows a sent back note and Send again", async () => {
    // Arrange
    getMyTourProgram.mockResolvedValue(mine({
      status: "SENT_BACK",
      reviewedBy: SANJAY,
      reviewedAt: "2026-12-17T04:42:00Z",
      reviewNote: "12 Jan is too heavy",
    }));

    // Act
    renderAs();

    // Assert
    expect(await screen.findByText("\"12 Jan is too heavy\"")).toBeInTheDocument();
    expect(screen.getByText(/^Sent back by Sanjay Patil/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy last month" })).not.toBeInTheDocument();
  });

  it("asks for a change to an approved day", async () => {
    // Arrange
    getMyTourProgram.mockResolvedValue(mine({
      status: "APPROVED",
      canEdit: false,
      canSend: false,
      canRequestChange: true,
      reviewedBy: SANJAY,
      reviewedAt: "2026-12-18T05:00:00Z",
    }, {
      "2027-01-05": fieldDay([client(1, "Ramesh Iyer")], undefined, { done: 1 }),
    }));
    requestTourChange.mockResolvedValue({ id: 1 });
    const { user } = renderAs();
    await screen.findByText(/^Approved by Sanjay Patil/);

    // Act
    await user.click(screen.getByRole("button", { name: /^Thu 14 Jan/ }));
    await user.click(screen.getByRole("checkbox", { name: /Kavya Rao/ }));
    await user.selectOptions(screen.getByLabelText(/Reason/), "LEAVE");
    await user.click(screen.getByRole("button", { name: "Send change request" }));

    // Assert
    expect(screen.getByRole("heading", { name: "January so far" })).toBeInTheDocument();
    expect(screen.getByText(/To change a day, ask Sanjay with a reason/)).toBeInTheDocument();
    expect(requestTourChange).toHaveBeenCalledWith(expect.objectContaining({
      date: "2027-01-14", accountIds: [1], reasonCode: "LEAVE",
    }));
    expect(await screen.findByText("Change request sent.")).toBeInTheDocument();
  });

  it("is not for admins, nor without the module or access", async () => {
    // Act
    const { unmount } = renderAs("ADMIN");
    const adminText = screen.queryByText("Monthly plans are made by employees and managers");
    const href = screen.getByRole("link", { name: "Open monthly plans" }).getAttribute("href");
    unmount();
    mockSetup.mockReturnValue({ loading: false, modules: [], access: null });
    renderAs();

    // Assert
    expect(adminText).not.toBeNull();
    expect(href).toBe("/dashboard/tour-programs");
    expect(screen.getByText("Your company does not use monthly plans.")).toBeInTheDocument();
    expect(getMyTourProgram).not.toHaveBeenCalled();
  });

  it("offers a retry when the plan cannot load", async () => {
    // Arrange
    getMyTourProgram.mockRejectedValueOnce({ response: { data: { message: "Boom" } } });

    // Act
    renderAs();

    // Assert
    expect(await screen.findByText(/Couldn't load your monthly plan/)).toBeInTheDocument();
    expect(screen.getByText(/Boom/)).toBeInTheDocument();
  });
});
