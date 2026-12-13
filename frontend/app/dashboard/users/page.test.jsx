import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import UsersPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));

jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const USERS = [
  {
    Id: 1,
    FirstName: "Asha",
    LastName: "Rao",
    Email: "asha@x.in",
    RoleId: 2,
    RoleName: "Manager",
    CompanyId: 5,
    CompanyName: "Sunrise Pharma",
    IsActive: true,
  },
  {
    Id: 2,
    FirstName: "Ravi",
    LastName: "Kumar",
    Email: "ravi@x.in",
    RoleId: 3,
    RoleName: "Employee",
    CompanyId: 5,
    ManagerId: 1,
    ManagerName: "Asha Rao",
    IsActive: false,
  },
  {
    Id: 3,
    FirstName: "Meera",
    Email: "meera@x.in",
    RoleId: 4,
    RoleName: "Company Admin",
    CompanyId: 5,
    IsActive: false,
    InviteStatus: "Invited",
    InviteExpiresAt: "2099-01-01T00:00:00Z",
  },
];
const ROLES = [
  { Id: 1, Name: "Super Admin", Code: "SUPER_ADMIN" },
  { Id: 4, Name: "Company Admin", Code: "ADMIN" },
  { Id: 2, Name: "Manager", Code: "MANAGER" },
  { Id: 3, Name: "Employee", Code: "EMPLOYEE" },
];
const COMPANIES = [
  { Id: 5, Name: "Sunrise Pharma", City: "Pune" },
  { Id: 6, Name: "Medilife" },
];
// GET /team/reports-to: managers for an employee; admins (then managers) for a manager.
const REPORTS_TO = {
  EMPLOYEE: [{
    id: 1, name: "Asha Rao", roleCode: "MANAGER", designationName: "Area Manager",
  }],
  MANAGER: [{ id: 9, name: "Kiran Admin", roleCode: "ADMIN" }],
};

function mockGets({ users = ok(USERS), reportsTo = REPORTS_TO } = {}) {
  api.get.mockImplementation((path, config) => {
    if (path === "/users") return users;
    if (path === "/users/roles") return ok(ROLES);
    if (path === "/users/companies") return ok(COMPANIES);
    if (path === "/team/reports-to") return ok(reportsTo[config.params.role]);
    return Promise.reject(new Error(path));
  });
}

async function renderPage() {
  const user = userEvent.setup();
  render(<UsersPage />);
  await screen.findByText("ravi@x.in");
  return user;
}

describe("UsersPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    mockGets();
  });

  it("lists users with totals and filters them by role", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.selectOptions(screen.getByLabelText("Role filter"), "Employee");

    // Assert
    const table = screen.getByRole("table");
    expect(within(table).getByText("Ravi Kumar")).toBeInTheDocument();
    expect(within(table).queryByText("asha@x.in")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 3 users")).toBeInTheDocument();
  });

  it("asks for a password when adding, then creates the user", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Add user" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(/^First name/), "Nia");
    await user.type(dialog.getByLabelText(/^Email address/), "new@x.in");
    await user.selectOptions(dialog.getByLabelText(/^Company/), "5");
    await user.selectOptions(dialog.getByLabelText(/^Role/), "3");

    // Act
    await user.click(dialog.getByRole("button", { name: /Add user/ }));
    const firstError = await screen.findByRole("alert");
    await user.type(dialog.getByLabelText(/^Password/), "Secret#123");
    await user.click(dialog.getByRole("button", { name: /Add user/ }));

    // Assert
    expect(firstError).toHaveTextContent("Password is required.");
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/users", expect.objectContaining({
      email: "new@x.in", roleId: "3", password: "Secret#123",
    })));
    expect(await screen.findByText("User created successfully!")).toBeInTheDocument();
  });

  it("keeps the current password when editing with the field left blank", async () => {
    // Arrange
    api.put.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    const row = screen.getByText("ravi@x.in").closest("tr");

    // Act
    await user.click(within(row).getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: /Update user/ }));

    // Assert
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [path, body] = api.put.mock.calls[0];
    expect(path).toBe("/users/2");
    expect(body).not.toHaveProperty("password");
    expect(body).toMatchObject({ email: "ravi@x.in", isActive: 0 });
  });

  it("asks a SUPER_ADMIN for the company first, then the employee's manager", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Add user" }));
    const dialog = within(screen.getByRole("dialog"));
    const roleBefore = dialog.getByLabelText(/^Role/).disabled;

    // Act
    await user.selectOptions(dialog.getByLabelText(/^Company/), "5");
    await user.selectOptions(dialog.getByLabelText(/^Role/), "3");
    await user.selectOptions(await dialog.findByLabelText("Reports to"), "1");
    const managerOption = dialog.getByRole("option", { name: "Asha Rao · Area Manager" });
    await user.type(dialog.getByLabelText(/^First name/), "Nia");
    await user.type(dialog.getByLabelText(/^Email address/), "new@x.in");
    await user.type(dialog.getByLabelText(/^Password/), "Secret#123");
    await user.click(dialog.getByRole("button", { name: /Add user/ }));

    // Assert
    expect(roleBefore).toBe(true);
    expect(api.get).toHaveBeenCalledWith("/team/reports-to", {
      params: { role: "EMPLOYEE", companyId: "5" },
    });
    expect(managerOption.selected).toBe(true);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/users", expect.objectContaining({
      companyId: "5", roleId: "3", managerId: "1",
    })));
  });

  it("sets a new manager under the company's only admin, fixed", async () => {
    // Arrange
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Add user" }));
    const dialog = within(screen.getByRole("dialog"));

    // Act
    await user.selectOptions(dialog.getByLabelText(/^Company/), "5");
    await user.selectOptions(dialog.getByLabelText(/^Role/), "2");

    // Assert
    const boss = await dialog.findByLabelText("Reports to");
    await waitFor(() => expect(boss).toHaveValue("9"));
    expect(boss).toBeDisabled();
    expect(dialog.getByText("The company has one admin, so this is set.")).toBeInTheDocument();
  });

  it("lets a manager choose among several admins and clears it on a new company", async () => {
    // Arrange
    mockGets({
      reportsTo: {
        ...REPORTS_TO,
        MANAGER: [
          { id: 9, name: "Kiran Admin", roleCode: "ADMIN" },
          { id: 10, name: "Lata Admin", roleCode: "ADMIN" },
        ],
      },
    });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Add user" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.selectOptions(dialog.getByLabelText(/^Company/), "5");
    await user.selectOptions(dialog.getByLabelText(/^Role/), "2");
    const boss = await dialog.findByLabelText("Reports to");
    await waitFor(() => expect(boss).toHaveValue("9"));

    // Act
    await user.selectOptions(boss, "10");
    const chosen = boss.value;
    await user.selectOptions(dialog.getByLabelText(/^Company/), "6");

    // Assert
    expect(chosen).toBe("10");
    expect(boss).toBeEnabled();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/team/reports-to", {
      params: { role: "MANAGER", companyId: "6" },
    }));
    await waitFor(() => expect(dialog.getByLabelText("Reports to")).toHaveValue("9"));
  });

  it("shows a company admin their own company, fixed, and no Super Admin role", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 9, roleCode: "ADMIN" });
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Add user" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.selectOptions(dialog.getByLabelText(/^Role/), "3");

    // Assert
    expect(dialog.getByLabelText(/^Company/)).toBeDisabled();
    expect(dialog.getByLabelText(/^Company/)).toHaveDisplayValue("Sunrise Pharma — Pune");
    expect(dialog.queryByRole("option", { name: "Super Admin" })).not.toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/team/reports-to", {
      params: { role: "EMPLOYEE" },
    }));
  });

  it("resends a pending invite from the list", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true, message: "Invite sent again." } });
    const user = await renderPage();
    const row = screen.getByText("meera@x.in").closest("tr");

    // Act
    await user.click(within(row).getByRole("button", { name: "Resend invite" }));

    // Assert
    expect(row).toHaveTextContent(/Invited · \d+ days left/);
    expect(api.post).toHaveBeenCalledWith("/invites/3/resend");
    expect(await screen.findByText("Invite sent again.")).toBeInTheDocument();
  });

  it("deletes a user after confirmation", async () => {
    // Arrange
    api.delete.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    const row = screen.getByText("asha@x.in").closest("tr");

    // Act
    await user.click(within(row).getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: /Yes, Delete/ }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/users/1");
    expect(await screen.findByText("User deleted successfully!")).toBeInTheDocument();
  });

  it("shows a connection error with a retry when the list cannot load", async () => {
    // Arrange
    mockGets({ users: Promise.reject(new Error("offline")) });

    // Act
    render(<UsersPage />);

    // Assert
    expect(await screen.findByText(/Couldn't load users/)).toBeInTheDocument();
    expect(screen.getByText(/Cannot connect to server/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows who is waiting to join and filters by status", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.selectOptions(screen.getByLabelText("Status filter"), "INVITED");

    // Assert
    const waiting = screen.getByText("Waiting to join").closest(".wk-stat");
    expect(within(waiting).getByText("1")).toBeInTheDocument();
    expect(screen.getByText("in 1 company")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("meera@x.in")).toBeInTheDocument();
    expect(within(table).queryByText("ravi@x.in")).not.toBeInTheDocument();
  });

  it("shows when each person last signed in", async () => {
    // Arrange
    mockGets({
      users: ok([
        { ...USERS[0], LastLoginAt: null },
        { ...USERS[1], LastLoginAt: "2020-01-01T00:00:00Z" },
      ]),
    });

    // Act
    await renderPage();

    // Assert
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Never")).toBeInTheDocument();
    expect(table.getByText(/days ago$/)).toBeInTheDocument();
  });

  it("invites a manager from the Invite menu", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: /Invite/ }));
    await user.click(screen.getByRole("button", { name: "Invite manager" }));

    // Assert
    expect(await screen.findByRole("dialog", { name: "Invite manager" })).toBeInTheDocument();
  });
});
