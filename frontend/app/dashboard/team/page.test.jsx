import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import TeamPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));
const LABELS = {
  "branch.singular": "HQ",
  "branch.plural": "HQs",
  "area.plural": "Areas",
  "account.plural": "Clients",
};
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => LABELS[key] }),
}));
const mockUseCompanySetup = jest.fn(() => ({
  designations: [{ id: 10, name: "ZSM" }, { id: 11, name: "MR" }],
}));
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: (...args) => mockUseCompanySetup(...args),
}));

const PEOPLE = [
  {
    id: 1, name: "Asha Rao", managerId: null, roleCode: "ADMIN", isActive: true,
  },
  {
    id: 2,
    name: "Meena Iyer",
    managerId: 1,
    roleCode: "MANAGER",
    designationId: 10,
    designationName: "ZSM",
    designationLevel: 1,
    branchId: 5,
    branchName: "Pune",
    isActive: true,
  },
  {
    id: 3,
    name: "Ravi Kumar",
    managerId: 2,
    roleCode: "EMPLOYEE",
    designationId: 11,
    designationName: "MR",
    designationLevel: 3,
    branchId: 6,
    branchName: "Mumbai",
    email: "ravi@x.in",
    isActive: true,
  },
  {
    id: 4,
    name: "Kiran Joshi",
    managerId: 2,
    roleCode: "EMPLOYEE",
    designationId: 11,
    designationName: "MR",
    designationLevel: 3,
    branchId: 5,
    branchName: "Pune",
    isActive: true,
  },
];

const ok = (data) => Promise.resolve({ data: { success: true, data } });

// chart: switch from the team cards (the default) to the org chart.
async function renderPage(roleCode = "ADMIN", { chart = true } = {}) {
  useCurrentUser.mockReturnValue({ id: 1, roleCode });
  const user = userEvent.setup();
  render(<TeamPage />);
  await screen.findByText("Kiran Joshi");
  if (chart) await user.click(screen.getByRole("button", { name: "Org chart" }));
  return user;
}

const tree = () => within(screen.getByRole("list", { name: "Team structure" }));

describe("TeamPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockImplementation((url) => (url === "/companies"
      ? ok([{ Id: 6, Name: "Moonlight Labs" }, { Id: 7, Name: "Sunrise Pharma" }])
      : ok(PEOPLE)));
  });

  it("starts with a card per team lead and a summary strip", async () => {
    // Act
    await renderPage("ADMIN", { chart: false });

    // Assert
    expect(screen.getByRole("button", { name: "Team cards" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "Asha's team" })).toBeInTheDocument();
    const meena = within(screen.getByRole("article", { name: "Meena's team" }));
    expect(meena.getByText("2 direct · 2 in total · Pune")).toBeInTheDocument();
    expect(meena.getByText("ZSM · team lead")).toBeInTheDocument();
    expect(meena.getByText("Ravi Kumar")).toHaveClass("wk-sr");
    expect(screen.getByText("Team leads").parentElement).toHaveTextContent("2");
    expect(screen.getByText("Without a manager").parentElement).toHaveTextContent("0");
    expect(screen.queryByRole("button", { name: /expand all/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Team structure" })).not.toBeInTheDocument();
  });

  it("shows the whole team as a tree with HQ and designation filters", async () => {
    // Act
    await renderPage();

    // Assert
    expect(api.get).toHaveBeenCalledWith("/team", { params: {} });
    expect(mockUseCompanySetup).toHaveBeenLastCalledWith(null);
    expect(screen.queryByLabelText("Company")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Team structure" })).toBeInTheDocument();
    expect(tree().getByText("3 below")).toBeInTheDocument();
    const hqs = within(screen.getByLabelText("HQ")).getAllByRole("option");
    expect(hqs.map((o) => o.textContent)).toEqual(["All HQs", "Mumbai", "Pune"]);
    expect(within(screen.getByLabelText("Designation")).getAllByRole("option")).toHaveLength(3);
  });

  it("filters people by name, HQ and designation and keeps their managers", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.type(screen.getByLabelText("Find a person"), "ravi");
    const searched = tree().queryByText("Kiran Joshi");
    await user.clear(screen.getByLabelText("Find a person"));
    await user.selectOptions(screen.getByLabelText("HQ"), "5");
    await user.selectOptions(screen.getByLabelText("Designation"), "11");

    // Assert
    expect(searched).not.toBeInTheDocument();
    expect(tree().getByText("Kiran Joshi")).toBeInTheDocument();
    expect(tree().getByText("Meena Iyer")).toBeInTheDocument();
    expect(tree().queryByText("Ravi Kumar")).not.toBeInTheDocument();
  });

  it("says nobody matches when the filters find no one", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.type(screen.getByLabelText("Find a person"), "nobody here");

    // Assert
    expect(screen.getByText("Nobody matches")).toBeInTheDocument();
  });

  it("opens every closed branch again with Expand all", async () => {
    // Arrange
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Hide Meena Iyer's team" }));
    const closed = screen.queryByText("Kiran Joshi");

    // Act
    await user.click(screen.getByRole("button", { name: /expand all/i }));

    // Assert
    expect(closed).not.toBeInTheDocument();
    expect(screen.getByText("Kiran Joshi")).toBeInTheDocument();
  });

  it("lets an admin hand work over, then reloads the team", async () => {
    // Arrange
    api.post.mockImplementation(() => ok({
      areas: 1, clients: 5, visits: 0, reports: 0,
    }));
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: /take over work/i }));
    await user.selectOptions(screen.getByLabelText("From (leaving or moving)"), "3");
    await user.selectOptions(screen.getByLabelText("To (taking over)"), "4");
    await user.click(screen.getByRole("button", { name: /hand over/i }));

    // Assert
    expect(await screen.findByText(/Handed over: 1 areas, 5 clients/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  it("closes the take-over dialog on cancel", async () => {
    // Arrange
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: /take over work/i }));

    // Act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not offer take over to a manager", async () => {
    // Act
    await renderPage("MANAGER");

    // Assert
    expect(screen.queryByRole("button", { name: /take over work/i })).not.toBeInTheDocument();
  });

  it("shows an error when the team cannot be loaded", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "ADMIN" });
    api.get.mockRejectedValue({ response: { status: 500, data: {} } });

    // Act
    render(<TeamPage />);

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the team.");
    expect(screen.getByText("Nobody matches")).toBeInTheDocument();
  });
});

describe("TeamPage for a SUPER_ADMIN", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation((url) => (url === "/companies"
      ? ok([{ Id: 6, Name: "Moonlight Labs" }, { Id: 7, Name: "Sunrise Pharma" }])
      : ok(PEOPLE)));
    api.post.mockImplementation(() => ok({
      areas: 0, clients: 2, visits: 1, reports: 0,
    }));
  });

  it("asks for a company first and loads no team until one is chosen", async () => {
    // Act
    render(<TeamPage />);
    await screen.findByRole("option", { name: "Moonlight Labs" });

    // Assert
    expect(screen.getByText("Choose a company to see its team")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /take over work/i })).toBeDisabled();
    expect(api.get.mock.calls.map(([url]) => url)).toEqual(["/companies"]);
  });

  it("loads the chosen company's team and hands work over inside it", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<TeamPage />);
    await screen.findByRole("option", { name: "Moonlight Labs" });

    // Act
    await user.selectOptions(screen.getByLabelText("Company"), "6");
    await screen.findByText("Kiran Joshi");
    await user.click(screen.getByRole("button", { name: /take over work/i }));
    await user.selectOptions(screen.getByLabelText("From (leaving or moving)"), "3");
    await user.selectOptions(screen.getByLabelText("To (taking over)"), "4");
    await user.click(screen.getByRole("button", { name: /hand over/i }));

    // Assert
    expect(mockUseCompanySetup).toHaveBeenLastCalledWith(6);
    expect(api.get).toHaveBeenCalledWith("/team", { params: { companyId: 6 } });
    expect(api.post).toHaveBeenCalledWith(
      "/team/take-over",
      { fromUserId: 3, toUserId: 4 },
      { params: { companyId: 6 } },
    );
    expect(await screen.findByText(/Handed over: 0 areas, 2 clients/)).toBeInTheDocument();
  });

  it("clears the tree when the company choice is removed", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<TeamPage />);
    await screen.findByRole("option", { name: "Moonlight Labs" });
    await user.selectOptions(screen.getByLabelText("Company"), "6");
    await screen.findByText("Kiran Joshi");

    // Act
    await user.selectOptions(screen.getByLabelText("Company"), "");

    // Assert
    expect(screen.getByText("Choose a company to see its team")).toBeInTheDocument();
    expect(screen.queryByText("Kiran Joshi")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /take over work/i })).toBeDisabled();
  });
});
