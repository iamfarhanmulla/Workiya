import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import EmployeesPage from "./page";

// Designation / HQ / areas and "Reports to" have their own tests; here they stay hidden.
jest.mock("@/components/people/PlacementFields", () => ({
  ...jest.requireActual("@/components/people/PlacementFields"),
  __esModule: true,
  default: () => null,
}));
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({ features: {}, designations: [], clientTypes: [] }),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn(),
  },
}));

jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));

const ADMIN = { id: 4, roleCode: "ADMIN" };
const MANAGER = {
  id: 9, roleCode: "MANAGER", firstName: "Meena", lastName: "Iyer",
};
const DAY_MS = 24 * 60 * 60 * 1000;
const PENDING = {
  Id: 3,
  FirstName: "Priya",
  LastName: "Nair",
  Email: "priya@x.in",
  CompanyId: 6,
  ManagerId: 9,
  ManagerName: "Meena Iyer",
  IsActive: true,
  InviteStatus: "Invited",
  InviteExpiresAt: new Date(Date.now() + 5.5 * DAY_MS).toISOString(),
};

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const EMPLOYEES = [
  {
    Id: 1,
    FirstName: "Asha",
    LastName: "Rao",
    Email: "asha@x.in",
    CompanyId: 5,
    CompanyName: "Sunrise Pharma",
    TaskCount: 4,
    TaskDone: 4,
    IsActive: true,
  },
  {
    Id: 2,
    FirstName: "Ravi",
    LastName: "Kumar",
    Email: "ravi@x.in",
    CompanyId: 6,
    CompanyName: "Moonlight Labs",
    ManagerId: 9,
    ManagerName: "Meena Iyer",
    TaskCount: 3,
    TaskDone: 1,
    IsActive: false,
  },
];
const COMPANIES = [{ Id: 5, Name: "Sunrise Pharma" }, { Id: 6, Name: "Moonlight Labs" }];
// GET /team/reports-to?role=EMPLOYEE: the managers an employee can report to.
const REPORTS_TO = [{ id: 9, name: "Meena Iyer", roleCode: "MANAGER" }];

function mockGets({ employees = ok(EMPLOYEES) } = {}) {
  api.get.mockImplementation((path) => {
    if (path === "/employees") return employees;
    if (path === "/users/companies") return ok(COMPANIES);
    if (path === "/team/reports-to") return ok(REPORTS_TO);
    return Promise.reject(new Error(path));
  });
}

async function renderPage() {
  const user = userEvent.setup();
  render(<EmployeesPage />);
  await screen.findByText("ravi@x.in");
  return user;
}

const rowOf = (email) => within(screen.getByText(email).closest("tr"));

describe("EmployeesPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue(ADMIN);
    mockGets();
  });

  it("lists employees with totals and filters them by company and status", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.selectOptions(screen.getByLabelText("Company filter"), "6");
    const afterCompany = screen.getByText("Showing 1 of 2 employees");
    await user.selectOptions(screen.getByLabelText("Company filter"), "All");
    await user.click(screen.getByRole("tab", { name: "Active" }));

    // Assert
    expect(afterCompany).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Asha Rao")).toBeInTheDocument();
    expect(within(table).queryByText("ravi@x.in")).not.toBeInTheDocument();
    expect(screen.getByText("Waiting to accept")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Active" })).toHaveTextContent("1");
    expect(screen.getByText("Directly under admin", { selector: ".wk-strip-label" }))
      .toBeInTheDocument();
    expect(screen.getByText("5 of 7")).toBeInTheDocument();
  });

  it("suggests a temporary password when adding, then creates the employee", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Add with password" }));
    const dialog = within(screen.getByRole("dialog"));
    const password = dialog.getByLabelText(/^Temporary password/);
    const suggested = password.value;
    const notice = dialog.getByText(/must choose a new password/);
    await user.type(dialog.getByLabelText(/^First name/), "Nia");
    await user.type(dialog.getByLabelText(/^Email address/), "new@x.in");
    await dialog.findByRole("option", { name: "Meena Iyer · Manager" });
    await user.selectOptions(dialog.getByLabelText("Reports to"), "9");
    const company = dialog.getByLabelText(/^Company/);
    await user.clear(password);

    // Act
    await user.click(dialog.getByRole("button", { name: /Add employee/ }));
    const firstError = await screen.findByRole("alert");
    await user.type(password, "Secret#123");
    await user.click(dialog.getByRole("button", { name: /Add employee/ }));

    // Assert
    expect(suggested).toMatch(/^[A-Za-z]+-[A-Za-z]+-\d{4}$/);
    expect(company).toBeDisabled();
    expect(api.get).toHaveBeenCalledWith("/team/reports-to", { params: { role: "EMPLOYEE" } });
    expect(notice).toHaveTextContent("you won't know their real one");
    expect(firstError).toHaveTextContent("Password is required for new employee.");
    const expected = expect.objectContaining({
      email: "new@x.in", managerId: "9", password: "Secret#123", isActive: 1,
    });
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/employees", expected));
    expect(await screen.findByText("Employee created successfully!")).toBeInTheDocument();
  });

  it("keeps the current password when editing from the view dialog", async () => {
    // Arrange
    api.put.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    await user.click(rowOf("ravi@x.in").getByRole("button", { name: "View" }));
    const view = within(screen.getByRole("dialog"));
    expect(view.getByText("1 / 3 completed")).toBeInTheDocument();

    // Act
    await user.click(view.getByRole("button", { name: /Edit employee/ }));
    await user.click(screen.getByRole("button", { name: /Update employee/ }));

    // Assert
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [path, body] = api.put.mock.calls[0];
    expect(path).toBe("/employees/2");
    expect(body).not.toHaveProperty("password");
    expect(body).toMatchObject({ email: "ravi@x.in", managerId: 9, isActive: 0 });
    expect(await screen.findByText("Employee updated successfully!")).toBeInTheDocument();
  });

  it("deactivates an active employee from the row", async () => {
    // Arrange
    api.patch.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();

    // Act
    await user.click(rowOf("asha@x.in").getByRole("switch", { name: "Account active" }));

    // Assert
    expect(api.patch).toHaveBeenCalledWith("/employees/1/status", { isActive: 0 });
    expect(await screen.findByText("Employee deactivated.")).toBeInTheDocument();
    expect(rowOf("ravi@x.in").getByRole("switch", { name: "Account active" })).not.toBeChecked();
  });

  it("deletes an employee after confirmation", async () => {
    // Arrange
    api.delete.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();

    // Act
    await user.click(rowOf("asha@x.in").getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: /Yes, Delete/ }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/employees/1");
    expect(await screen.findByText("Employee deleted successfully!")).toBeInTheDocument();
  });

  it("shows a connection error with a retry when the list cannot load", async () => {
    // Arrange
    mockGets({ employees: Promise.reject(new Error("offline")) });

    // Act
    render(<EmployeesPage />);

    // Assert
    expect(await screen.findByText(/Couldn't load employees/)).toBeInTheDocument();
    expect(screen.getByText(/Cannot connect to server/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("invites an employee into a manager's team", async () => {
    // Arrange
    api.post.mockResolvedValue({
      data: { success: true, data: { id: 5, emailSent: true }, message: "Invite sent to n@x.in." },
    });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Invite employee" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(/^First name/), "Nina");
    await user.type(dialog.getByLabelText(/^Work email/), "n@x.in");
    await dialog.findByRole("option", { name: "Meena Iyer · Manager" });
    await user.selectOptions(dialog.getByLabelText("Reports to"), "9");

    // Act
    await user.click(dialog.getByRole("button", { name: /Send invite/ }));

    // Assert
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/invites", expect.objectContaining({
      role: "EMPLOYEE", firstName: "Nina", email: "n@x.in", managerId: "9",
    })));
    expect(await screen.findByText("Invite sent to n@x.in.")).toBeInTheDocument();
  });

  it("shows a pending invite with resend and cancel", async () => {
    // Arrange
    mockGets({ employees: ok([...EMPLOYEES, PENDING]) });
    api.post.mockResolvedValue({
      data: { success: true, data: { emailSent: true }, message: "Sent again." },
    });
    api.delete.mockResolvedValue({ data: { success: true, message: "Invite cancelled." } });
    const user = await renderPage();

    // Act
    await user.click(rowOf("priya@x.in").getByRole("button", { name: "Resend invite" }));
    await screen.findByText("Sent again.");
    await user.click(rowOf("priya@x.in").getByRole("button", { name: "Cancel invite" }));
    await user.click(screen.getByRole("button", { name: /Yes, cancel invite/ }));

    // Assert
    expect(await screen.findByText("Invited · 6 days left")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/invites/3/resend");
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/invites/3"));
  });

  it("lets a manager invite into their own team only", async () => {
    // Arrange
    useCurrentUser.mockReturnValue(MANAGER);
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Invite employee" }));

    // Assert
    expect(screen.queryByRole("button", { name: "Add with password" })).not.toBeInTheDocument();
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Invite to your team" })).toBeInTheDocument();
    expect(dialog.getByLabelText("Team")).toHaveValue("Your team · Meena Iyer");
    expect(dialog.queryByLabelText("Reports to")).not.toBeInTheDocument();
  });

  it("shows an email already used in the company under the email field", async () => {
    // Arrange
    api.put.mockRejectedValue(Object.assign(new Error("409"), {
      response: { status: 409, data: { success: false, errorCode: "EMAIL_TAKEN" } },
    }));
    const user = await renderPage();
    await user.click(rowOf("ravi@x.in").getByRole("button", { name: "View" }));
    await user.click(screen.getByRole("button", { name: /Edit employee/ }));

    // Act
    await user.click(screen.getByRole("button", { name: /Update employee/ }));

    // Assert
    const email = screen.getByLabelText(/^Email address/);
    await waitFor(() => expect(email)
      .toHaveAccessibleDescription("This email is already used in this company."));
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveFocus();
    expect(screen.queryByText("Employee updated successfully!")).not.toBeInTheDocument();
  });
});
