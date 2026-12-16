import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import PermissionsPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(),
  },
}));
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const COMPANIES = [
  { Id: 7, Name: "Medilife Pharma", City: "Pune" },
  { Id: 8, Name: "Sawant", City: null },
];
const PLANS = [
  {
    code: "STARTUP", name: "Startup", pricePerUser: 149, userLimit: 50, isActive: true,
  },
  {
    code: "ENTERPRISE", name: "Enterprise", pricePerUser: 349, userLimit: null, isActive: true,
  },
];

function moduleView({ reports = true, plan = "STARTUP" } = {}) {
  return {
    plan: {
      code: plan, name: plan === "STARTUP" ? "Startup" : "Enterprise", userLimit: 50, modules: [],
    },
    modules: [
      {
        key: "PEOPLE",
        name: "People & teams",
        description: "Users",
        group: "CORE",
        core: true,
        comingSoon: false,
        inPlan: true,
        enabled: true,
      },
      {
        key: "REPORTS",
        name: "Reports",
        description: "Coverage",
        group: "INSIGHTS",
        core: false,
        comingSoon: false,
        inPlan: true,
        enabled: reports,
      },
      {
        key: "VISIT_PLANS",
        name: "Visit plans",
        description: "Targets",
        group: "FIELD_WORK",
        core: false,
        comingSoon: false,
        inPlan: false,
        enabled: true,
      },
      {
        key: "ATTENDANCE",
        name: "Attendance",
        description: "Check in",
        group: "HR",
        core: false,
        comingSoon: true,
        inPlan: false,
        enabled: false,
      },
    ],
  };
}

async function renderPage() {
  const user = userEvent.setup();
  render(<PermissionsPage />);
  await screen.findByText("Startup plan");
  return user;
}

describe("PermissionsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation((url) => {
      if (url === "/companies") return ok(COMPANIES);
      if (url === "/plans") return ok(PLANS);
      return ok(moduleView());
    });
  });

  it("opens the first company and shows its plan and modules by group", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    expect(api.get).toHaveBeenCalledWith("/companies/7/modules");
    expect(screen.getByRole("combobox", { name: "Company" })).toHaveValue("7");
    expect(screen.getByRole("heading", { name: "Core · always on · 1 module" }))
      .toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Modules" })).toHaveTextContent("Modules3");
    expect(screen.getByRole("switch", { name: "People & teams" })).toBeDisabled();
    expect(screen.getByText("Added for this company")).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
  });

  it("switches a module off for the company", async () => {
    // Arrange
    const user = await renderPage();
    api.put.mockImplementation(() => ok(moduleView({ reports: false })));

    // Act
    await user.click(screen.getByRole("switch", { name: "Reports" }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/companies/7/modules", { modules: { REPORTS: false } });
    expect(await screen.findByText("Reports switched off.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Reports" })).not.toBeChecked();
    expect(screen.getByText("Removed for this company")).toBeInTheDocument();
  });

  it("shows the server's message when a change is refused", async () => {
    // Arrange
    const user = await renderPage();
    api.put.mockRejectedValue({ response: { data: { message: "Company not found." } } });

    // Act
    await user.click(screen.getByRole("switch", { name: "Reports" }));

    // Assert
    expect(await screen.findByText("Company not found.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Reports" })).toBeChecked();
  });

  it("moves the company to another plan", async () => {
    // Arrange
    const user = await renderPage();
    api.put.mockImplementation(() => ok(moduleView({ plan: "ENTERPRISE" })));
    await user.click(screen.getByRole("button", { name: "Change plan" }));
    const dialog = await screen.findByRole("dialog", { name: "Change plan" });
    await waitFor(() => expect(screen.getByRole("option", { name: "Enterprise" }))
      .toBeInTheDocument());

    // Act
    await user.selectOptions(screen.getByRole("combobox", { name: "Plan" }), "ENTERPRISE");
    await user.click(screen.getAllByRole("button", { name: "Change plan" }).at(-1));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/companies/7/plan", { plan: "ENTERPRISE" });
    expect(await screen.findByText("Enterprise plan")).toBeInTheDocument();
    expect(dialog).not.toBeInTheDocument();
  });

  it("resets the modules to the plan after asking", async () => {
    // Arrange
    const user = await renderPage();
    api.post.mockImplementation(() => ok(moduleView()));
    await user.click(screen.getByRole("button", { name: "Reset to plan defaults" }));

    // Act
    await user.click(screen.getByRole("button", { name: "Reset" }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/companies/7/modules/reset");
    expect(await screen.findByText("Modules reset to the plan.")).toBeInTheDocument();
  });

  it("loads another company when it is chosen", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.selectOptions(screen.getByRole("combobox", { name: "Company" }), "8");

    // Assert
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/companies/8/modules"));
  });

  it("is closed to everyone but WorKiya", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 10, roleCode: "ADMIN" });

    // Act
    render(<PermissionsPage />);

    // Assert
    expect(screen.getByText("Only WorKiya can change permissions")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});
