import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import TakeOverModal from "./TakeOverModal";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn() },
}));

const PEOPLE = [
  {
    id: 1, name: "Asha Rao", roleCode: "ADMIN", isActive: true,
  },
  {
    id: 2,
    name: "Meena Iyer",
    roleCode: "MANAGER",
    designationName: "ZSM",
    branchName: "Pune",
    isActive: true,
  },
  {
    id: 3, name: "Ravi Kumar", roleCode: "EMPLOYEE", isActive: true,
  },
  {
    id: 4, name: "Kiran Joshi", roleCode: "EMPLOYEE", isActive: false,
  },
];

function renderModal() {
  const props = { onClose: jest.fn(), onDone: jest.fn() };
  render(<TakeOverModal people={PEOPLE} {...props} />);
  return { ...props, user: userEvent.setup() };
}

const optionNames = (label) => within(screen.getByLabelText(label))
  .getAllByRole("option").map((o) => o.textContent);

describe("TakeOverModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("offers everyone but admins, and only other active people to take over", async () => {
    // Arrange
    const { user } = renderModal();

    // Act
    await user.selectOptions(screen.getByLabelText("From (leaving or moving)"), "3");

    // Assert
    expect(optionNames("From (leaving or moving)")).toEqual([
      "Choose a person", "Meena Iyer · ZSM · Pune", "Ravi Kumar", "Kiran Joshi",
    ]);
    expect(optionNames("To (taking over)")).toEqual(["Choose a person", "Meena Iyer · ZSM · Pune"]);
  });

  it("asks for two people before handing over", async () => {
    // Arrange
    const { user, onDone } = renderModal();

    // Act
    await user.click(screen.getByRole("button", { name: /hand over/i }));

    // Assert
    expect(screen.getByText("Choose two different people.")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("hands the work over and reports what moved", async () => {
    // Arrange
    api.post.mockResolvedValue({
      data: {
        success: true,
        data: {
          areas: 2, clients: 40, visits: 3, reports: 1,
        },
      },
    });
    const { user, onDone } = renderModal();

    // Act
    await user.selectOptions(screen.getByLabelText("From (leaving or moving)"), "3");
    await user.selectOptions(screen.getByLabelText("To (taking over)"), "2");
    await user.click(screen.getByRole("button", { name: /hand over/i }));

    // Assert
    expect(api.post).toHaveBeenCalledWith(
      "/team/take-over",
      { fromUserId: 3, toUserId: 2 },
      { params: {} },
    );
    expect(onDone).toHaveBeenCalledWith(
      "Handed over: 2 areas, 40 clients, 3 open visits, 1 people.",
    );
  });

  it("sends the chosen company with the hand-over", async () => {
    // Arrange
    api.post.mockResolvedValue({
      data: {
        success: true,
        data: {
          areas: 0, clients: 0, visits: 0, reports: 0,
        },
      },
    });
    const props = { onClose: jest.fn(), onDone: jest.fn() };
    const user = userEvent.setup();
    render(<TakeOverModal people={PEOPLE} companyId={6} {...props} />);

    // Act
    await user.selectOptions(screen.getByLabelText("From (leaving or moving)"), "2");
    await user.selectOptions(screen.getByLabelText("To (taking over)"), "3");
    await user.click(screen.getByRole("button", { name: /hand over/i }));

    // Assert
    expect(api.post).toHaveBeenCalledWith(
      "/team/take-over",
      { fromUserId: 2, toUserId: 3 },
      { params: { companyId: 6 } },
    );
    expect(props.onDone).toHaveBeenCalled();
  });

  it("shows the server's reason when the hand-over fails", async () => {
    // Arrange
    api.post.mockRejectedValue({
      response: { status: 400, data: { message: "Ravi Kumar is not active." } },
    });
    const { user, onDone } = renderModal();

    // Act
    await user.selectOptions(screen.getByLabelText("From (leaving or moving)"), "2");
    await user.selectOptions(screen.getByLabelText("To (taking over)"), "3");
    await user.click(screen.getByRole("button", { name: /hand over/i }));

    // Assert
    expect(await screen.findByText("Ravi Kumar is not active.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /hand over/i })).toBeEnabled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
