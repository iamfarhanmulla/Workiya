import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TeamTree from "./TeamTree";
import { buildTree } from "./treeModel";

const LABELS = { "area.plural": "Areas", "account.plural": "Clients" };
const t = (key) => LABELS[key];

const PEOPLE = [
  {
    id: 1, name: "Asha Rao", managerId: null, roleCode: "ADMIN", isActive: true,
  },
  {
    id: 2,
    name: "Meena Iyer",
    managerId: 1,
    roleCode: "MANAGER",
    designationName: "ZSM",
    designationLevel: 1,
    branchName: "Pune",
    areaCount: 2,
    clientCount: 1200,
    isActive: true,
  },
  {
    id: 3,
    name: "Ravi",
    managerId: 2,
    roleCode: "EMPLOYEE",
    designationName: "MR",
    designationLevel: 3,
    isActive: false,
  },
  {
    id: 4, name: "Kiran Joshi", managerId: 2, roleCode: "EMPLOYEE", isActive: true,
  },
];

function renderTree(shownIds = [1, 2, 3, 4]) {
  return render(<TeamTree roots={buildTree(PEOPLE)} shown={new Set(shownIds)} t={t} />);
}

describe("TeamTree", () => {
  it("shows each person with initials, details, title and how many are below", () => {
    // Act
    renderTree();

    // Assert
    const tree = screen.getByRole("list", { name: "Team structure" });
    expect(within(tree).getByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("Company admin")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("3 below")).toBeInTheDocument();
    expect(screen.getByText("Pune · 2 areas · 1,200 clients")).toBeInTheDocument();
    expect(screen.getByText("AR")).toBeInTheDocument();
    expect(screen.getByText("R")).toBeInTheDocument();
    expect(screen.getByText("MR")).toHaveClass("wk-desig--employee");
    expect(screen.getByText("Ravi").closest(".wk-node")).toHaveClass("is-inactive");
    expect(screen.getByRole("button", { name: "Hide Ravi's team" })).toBeDisabled();
  });

  it("closes and reopens a manager's team", async () => {
    // Arrange
    const user = userEvent.setup();
    renderTree();

    // Act
    await user.click(screen.getByRole("button", { name: "Hide Meena Iyer's team" }));
    const hidden = screen.queryByText("Kiran Joshi");
    await user.click(screen.getByRole("button", { name: "Show Meena Iyer's team" }));

    // Assert
    expect(hidden).not.toBeInTheDocument();
    expect(screen.getByText("Kiran Joshi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide Meena Iyer's team" }))
      .toHaveAttribute("aria-expanded", "true");
  });

  it("shows only the given people", () => {
    // Act
    renderTree([1, 2, 4]);

    // Assert
    expect(screen.getByText("Kiran Joshi")).toBeInTheDocument();
    expect(screen.queryByText("Ravi")).not.toBeInTheDocument();
  });
});
