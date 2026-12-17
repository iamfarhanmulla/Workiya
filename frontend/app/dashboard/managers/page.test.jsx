import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import ManagersPage from "./page";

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

const ok = (data) => Promise.resolve({ data: { success: true, data } });

function manager(id, firstName, email, extra) {
  return {
    Id: id, FirstName: firstName, LastName: "Shah", Email: email, CompanyId: 5, ...extra,
  };
}

const MANAGERS = [
  manager(1, "Venkat", "venkat@x.in", { IsActive: true, EmployeeCount: 4, TaskCount: 9 }),
  manager(2, "Rekha", "rekha@x.in", { IsActive: false, EmployeeCount: 2, CompanyId: 6 }),
];

// GET /team/reports-to?role=MANAGER: the company admin(s), then higher managers.
const ONE_ADMIN = [{ id: 4, name: "Kiran Admin", roleCode: "ADMIN" }];

function mockGets({ managers = ok(MANAGERS), reportsTo = ONE_ADMIN } = {}) {
  api.get.mockImplementation((path) => {
    if (path === "/managers") return managers;
    if (path === "/team/reports-to") return ok(reportsTo);
    if (path === "/users/companies") {
      return ok([{ Id: 5, Name: "Sunrise" }, { Id: 6, Name: "Nexa" }]);
    }
    return Promise.reject(new Error(path));
  });
}

async function renderPage() {
  const user = userEvent.setup();
  render(<ManagersPage />);
  await screen.findByText("venkat@x.in");
  return user;
}

const rowOf = (email) => screen.getByText(email).closest("tr");

describe("ManagersPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 4, roleCode: "ADMIN" });
    mockGets();
  });

  it("shows totals and filters by the status tabs", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "Inactive" }));

    // Assert
    expect(screen.getByRole("tab", { name: "Inactive" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Everyone" })).toHaveTextContent("2");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "mgr-status-Inactive");
    expect(screen.getByText("Employees led").parentElement).toHaveTextContent("6");
    expect(screen.queryByText("venkat@x.in")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 2 managers")).toBeInTheDocument();
  });

  it("requires a temporary password for a new manager, then creates it", async () => {
    // Arrange
    api.post.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Add with password" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(/^First name/), "Nia");
    await user.type(dialog.getByLabelText(/^Email address/), "new@x.in");
    await user.clear(dialog.getByLabelText(/^Temporary password/));
    const boss = dialog.getByLabelText("Reports to");
    await waitFor(() => expect(boss).toHaveValue("4"));
    const bossLocked = boss.disabled;

    // Act
    await user.click(dialog.getByRole("button", { name: /Add manager/ }));
    const firstError = await screen.findByRole("alert");
    await user.type(dialog.getByLabelText(/^Temporary password/), "Secret#123");
    await user.click(dialog.getByRole("button", { name: /Add manager/ }));

    // Assert
    expect(firstError).toHaveTextContent("Password is required for new manager.");
    expect(bossLocked).toBe(true);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      "/managers",
      expect.objectContaining({
        email: "new@x.in", password: "Secret#123", isActive: 1, managerId: "4",
      }),
    ));
    expect(await screen.findByText("Manager created successfully!")).toBeInTheDocument();
  });

  it("opens the details and edits without sending a blank password", async () => {
    // Arrange
    api.put.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();

    // Act
    await user.click(within(rowOf("venkat@x.in")).getByRole("button", { name: "View" }));
    const details = within(screen.getByRole("dialog", { name: "Manager details" }));
    const teamSize = details.getByText("Employees").nextSibling.textContent;
    await user.click(details.getByRole("button", { name: /Edit manager/ }));
    await user.click(screen.getByRole("button", { name: /Update manager/ }));

    // Assert
    expect(teamSize).toBe("4");
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [path, body] = api.put.mock.calls[0];
    expect(path).toBe("/managers/1");
    expect(body).not.toHaveProperty("password");
    expect(api.get).toHaveBeenCalledWith("/team/reports-to", {
      params: { role: "MANAGER", personId: 1 },
    });
  });

  it("deactivates an active manager", async () => {
    // Arrange
    api.patch.mockResolvedValue({ data: { success: true } });
    const user = await renderPage();

    // Act
    const account = within(rowOf("venkat@x.in")).getByRole("switch", { name: "Account active" });
    await user.click(account);

    // Assert
    expect(api.patch).toHaveBeenCalledWith("/managers/1/status", { isActive: 0 });
    expect(await screen.findByText("Manager deactivated.")).toBeInTheDocument();
  });

  it("deletes after confirmation and reports a failure", async () => {
    // Arrange
    api.delete.mockRejectedValue(new Error("500"));
    const user = await renderPage();

    // Act
    await user.click(within(rowOf("rekha@x.in")).getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: /Yes, Delete/ }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/managers/2");
    expect(await screen.findByText("Failed to delete manager.")).toBeInTheDocument();
  });

  it("shows a retry when the list fails to load", async () => {
    // Arrange
    mockGets({ managers: Promise.resolve({ data: { success: false } }) });

    // Act
    render(<ManagersPage />);

    // Assert
    expect(await screen.findByText(/Couldn't load managers/)).toBeInTheDocument();
    expect(screen.queryByText(/Cannot connect/)).not.toBeInTheDocument();
  });

  it("invites a manager", async () => {
    // Arrange
    api.post.mockResolvedValue({
      data: { success: true, data: { id: 7, emailSent: true }, message: "Invite sent to m@x.in." },
    });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Invite manager" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(/^First name/), "Mira");
    await user.type(dialog.getByLabelText(/^Work email/), "m@x.in");
    await waitFor(() => expect(dialog.getByLabelText("Reports to")).toHaveValue("4"));

    // Act
    await user.click(dialog.getByRole("button", { name: /Send invite/ }));

    // Assert
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/invites", expect.objectContaining({
      role: "MANAGER", firstName: "Mira", email: "m@x.in", managerId: "4",
    })));
    expect(await screen.findByText("Invite sent to m@x.in.")).toBeInTheDocument();
  });

  it("has a SUPER_ADMIN choose the company before who a new manager reports to", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    mockGets({
      reportsTo: [
        { id: 4, name: "Kiran Admin", roleCode: "ADMIN" },
        { id: 8, name: "Lata Admin", roleCode: "ADMIN" },
      ],
    });
    api.post.mockResolvedValue({
      data: { success: true, data: { id: 7, emailSent: true }, message: "Invite sent." },
    });
    const user = await renderPage();
    await user.click(screen.getByRole("button", { name: "Invite manager" }));
    const dialog = within(screen.getByRole("dialog"));
    const bossBefore = dialog.getByLabelText("Reports to").disabled;

    // Act
    await user.selectOptions(dialog.getByLabelText(/^Company/), "6");
    await waitFor(() => expect(dialog.getByLabelText("Reports to")).toHaveValue("4"));
    await user.selectOptions(dialog.getByLabelText("Reports to"), "8");
    await user.type(dialog.getByLabelText(/^First name/), "Mira");
    await user.type(dialog.getByLabelText(/^Work email/), "m@x.in");
    await user.click(dialog.getByRole("button", { name: /Send invite/ }));

    // Assert
    expect(bossBefore).toBe(true);
    expect(api.get).toHaveBeenCalledWith("/team/reports-to", {
      params: { role: "MANAGER", companyId: "6" },
    });
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/invites", expect.objectContaining({
      role: "MANAGER", companyId: "6", managerId: "8",
    })));
  });

  it("shows an email already used in the company under the email field", async () => {
    // Arrange
    api.put.mockRejectedValue(Object.assign(new Error("409"), {
      response: {
        status: 409,
        data: { success: false, errorCode: "EMAIL_TAKEN", message: "Email used by Asha." },
      },
    }));
    const user = await renderPage();
    await user.click(within(rowOf("venkat@x.in")).getByRole("button", { name: "View" }));
    await user.click(screen.getByRole("button", { name: /Edit manager/ }));

    // Act
    await user.click(screen.getByRole("button", { name: /Update manager/ }));

    // Assert
    const email = screen.getByLabelText(/^Email address/);
    await waitFor(() => expect(email).toHaveAccessibleDescription("Email used by Asha."));
    expect(screen.getByRole("alert")).toHaveTextContent("Email used by Asha.");
  });

  it("keeps a taken username as a form error, as this form has no username field", async () => {
    // Arrange
    api.put.mockRejectedValue(Object.assign(new Error("409"), {
      response: {
        status: 409,
        data: { success: false, errorCode: "USERNAME_TAKEN", message: "Username taken." },
      },
    }));
    const user = await renderPage();
    await user.click(within(rowOf("venkat@x.in")).getByRole("button", { name: "View" }));
    await user.click(screen.getByRole("button", { name: /Edit manager/ }));

    // Act
    await user.click(screen.getByRole("button", { name: /Update manager/ }));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Username taken.");
  });
});
