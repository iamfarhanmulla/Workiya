import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import PermissionsPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const COMPANIES = [{ Id: 7, Name: "Medilife" }, { Id: 8, Name: "Sawant" }];

function gridRow(key, name, extra) {
  return {
    key,
    name,
    note: `${name} note`,
    actions: ["VIEW", "ADD", "EDIT", "DELETE"],
    granted: ["VIEW"],
    scope: "TEAM",
    scopeChoices: ["OWN", "TEAM", "COMPANY"],
    available: true,
    moduleEnabled: true,
    changed: false,
    defaults: { actions: ["VIEW"], scope: "TEAM" },
    ...extra,
  };
}

const GRIDS = {
  MANAGER: {
    role: "MANAGER",
    modules: [
      gridRow("CLIENTS", "Clients"),
      gridRow("REPORTS", "Reports", { actions: ["VIEW"] }),
      gridRow("TERRITORY", "Territory", { moduleEnabled: false }),
    ],
  },
  EMPLOYEE: {
    role: "EMPLOYEE",
    modules: [
      gridRow("CLIENTS", "Clients", {
        scope: "OWN",
        scopeChoices: ["OWN", "COMPANY"],
        defaults: { actions: ["VIEW"], scope: "OWN" },
      }),
      gridRow("PEOPLE", "People & teams", { available: false, granted: [], scopeChoices: [] }),
    ],
  },
};

const HISTORY = {
  items: [
    {
      id: 3,
      performedAt: new Date().toISOString(),
      eventType: "PERMISSION_CHANGED",
      actor: { name: "Farhan M.", role: "SUPER_ADMIN" },
      oldValue: { role: "MANAGER", REPORTS: { actions: ["VIEW"], scope: "TEAM" } },
      newValue: { role: "MANAGER", REPORTS: { actions: [], scope: "TEAM" } },
    },
    {
      id: 2,
      performedAt: new Date().toISOString(),
      eventType: "PERMISSIONS_COPIED",
      actor: { name: "Farhan M.", role: "SUPER_ADMIN" },
      oldValue: null,
      newValue: { fromCompanyId: 8, rows: 2 },
    },
  ],
  total: 2,
  page: 1,
  pageSize: 15,
};

function answer(url, config) {
  if (url === "/companies") return ok(COMPANIES);
  if (url === "/companies/7/permissions") return ok(GRIDS[config.params.role]);
  if (url === "/companies/7/permissions/history") return ok(HISTORY);
  return ok({ plan: { code: "STARTUP", name: "Startup", modules: [] }, modules: [] });
}

async function openTab(name) {
  const user = userEvent.setup();
  render(<PermissionsPage />);
  await screen.findByText("Startup plan");
  await user.click(screen.getByRole("tab", { name }));
  return user;
}

describe("Permissions → Role access", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation(answer);
  });

  it("shows the Manager grid with what can be ticked and modules that are off", async () => {
    // Act
    await openTab("Role access");

    // Assert
    expect(await screen.findByRole("checkbox", { name: "Clients: View" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Clients: Add" })).not.toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Reports: Add" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Clients: whose data" })).toHaveValue("TEAM");
    expect(screen.getByText(/switch it on in Modules/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save changes/ })).toBeDisabled();
  });

  it("saves a change for the role, marking it changed from the default", async () => {
    // Arrange
    const user = await openTab("Role access");
    api.put.mockImplementation((_url, body) => ok({ ...GRIDS.MANAGER, role: body.role }));
    await user.click(await screen.findByRole("checkbox", { name: "Clients: Add" }));
    const whose = screen.getByRole("combobox", { name: "Clients: whose data" });
    await user.selectOptions(whose, "COMPANY");

    // Act
    expect(screen.getAllByText("Changed from default").length).toBeGreaterThan(1);
    await user.click(screen.getByRole("button", { name: /Save changes/ }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/companies/7/permissions", {
      role: "MANAGER",
      modules: [
        { key: "CLIENTS", actions: ["VIEW", "ADD"], scope: "COMPANY" },
        { key: "REPORTS", actions: ["VIEW"], scope: "TEAM" },
      ],
    });
    expect(await screen.findByText("Access saved.")).toBeInTheDocument();
  });

  it("opens on the Manager card and groups the rows by whether they can be set", async () => {
    // Act
    await openTab("Role access");
    await screen.findByRole("checkbox", { name: "Clients: View" });

    // Assert
    expect(screen.getByRole("button", { name: "Manager" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Employee" }))
      .toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("heading", { name: "Manager access" })).toBeInTheDocument();
    expect(screen.getByText("Can be set")).toBeInTheDocument();
    expect(screen.getByText("Off for this company")).toBeInTheDocument();
  });

  it("shows employees what they can never have", async () => {
    // Arrange
    const user = await openTab("Role access");

    // Act
    await user.click(screen.getByRole("button", { name: "Employee" }));

    // Assert
    expect(await screen.findByText("Not available for employees")).toBeInTheDocument();
    expect(api.get)
      .toHaveBeenCalledWith("/companies/7/permissions", { params: { role: "EMPLOYEE" } });
  });

  it("shows the Company Admin locked to full access", async () => {
    // Arrange
    const user = await openTab("Role access");
    await screen.findByRole("checkbox", { name: "Clients: View" });

    // Act
    await user.click(screen.getByRole("button", { name: "Company Admin" }));

    // Assert
    expect(screen.getByText(/cannot be changed/)).toBeInTheDocument();
    const add = screen.getByRole("checkbox", { name: "Clients: Add" });
    expect(add).toBeChecked();
    expect(add).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Save changes/ })).not.toBeInTheDocument();
  });

  it("resets the role and copies access from another company", async () => {
    // Arrange
    const user = await openTab("Role access");
    api.post.mockImplementation((url) => ok(url.endsWith("/reset") ? GRIDS.MANAGER : null));
    await screen.findByRole("checkbox", { name: "Clients: View" });

    // Act
    await user.click(screen.getByRole("button", { name: "Reset to defaults" }));
    await user.click(screen.getByRole("button", { name: "Copy from another company" }));
    const dialog = screen.getByRole("dialog", { name: "Copy from another company" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Copy from" }), "8");
    await user.click(within(dialog).getByRole("button", { name: /Copy access/ }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/companies/7/permissions/reset", { role: "MANAGER" });
    expect(api.post).toHaveBeenCalledWith("/companies/7/permissions/copy", { fromCompanyId: 8 });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});

describe("Permissions → Change history", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation(answer);
  });

  it("lists who changed the company's access and what", async () => {
    // Act
    await openTab("Change history");

    // Assert
    expect(await screen.findByText("Manager · Reports: View removed")).toBeInTheDocument();
    expect(screen.getByText("Copied from Sawant")).toBeInTheDocument();
    expect(screen.getAllByText("Farhan M.")).toHaveLength(2);
    expect(screen.getByRole("tab", { name: "Change history" }))
      .toHaveTextContent("Change history2");
  });
});
