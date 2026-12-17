import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { goTo } from "@/lib/navigate";
import CompanyPage from "./page";
import {
  MODULES, PAGE, answer, ok,
} from "./_components/companyTestData";

jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "7" }),
  usePathname: () => "/dashboard/companies/7",
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(),
  },
}));
jest.mock("@/lib/navigate", () => ({ goTo: jest.fn() }));
jest.mock("@/hooks/useTerminology", () => {
  const labels = { "account.plural": "Doctors", "activity.plural": "Calls" };
  return { useTerminology: () => ({ t: (key) => labels[key] || key, loading: false }) };
});
jest.mock("@/hooks/useCurrentUser", () => ({
  ...jest.requireActual("@/hooks/useCurrentUser"),
  useCurrentUser: jest.fn(),
}));

async function renderPage() {
  const user = userEvent.setup();
  render(<CompanyPage />);
  await screen.findByRole("heading", { name: /Medilife Pharma/ });
  return user;
}

describe("CompanyPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    api.get.mockImplementation(answer);
  });

  it("shows the company's profile, numbers, setup checklist and details", async () => {
    // Act
    await renderPage();

    // Assert
    const profile = within(screen.getByRole("region", { name: "Medilife Pharma" }));
    expect(profile.getByText("Pharma · Pune")).toBeInTheDocument();
    expect(profile.getByText("Startup")).toBeInTheDocument();
    expect(profile.getByText("Admin invited")).toBeInTheDocument();
    expect(profile.getByText("310").nextSibling).toHaveTextContent("Calls this month");
    expect(profile.getByText("of 50 users")).toBeInTheDocument();
    expect(profile.getByText("Doctors").nextSibling).toHaveTextContent("120");
    expect(screen.getByRole("heading", { level: 1, name: "Company details" })).toBeInTheDocument();
    const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumb" }));
    expect(crumbs.getByRole("link", { name: "Companies" }))
      .toHaveAttribute("href", "/dashboard/companies");
    expect(crumbs.getByText("Medilife Pharma")).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("4 of 5 done")).toBeInTheDocument();
    const admin = screen.getByText("Company Admin joined").closest("li");
    expect(within(admin).getByText("Not done yet")).toBeInTheDocument();
    expect(screen.getByText("1 admin · 4 managers · 43 employees")).toBeInTheDocument();
  });

  it("shows the company code people sign in with, ready to copy", async () => {
    // Arrange
    const user = await renderPage();
    const profile = within(screen.getByRole("region", { name: "Medilife Pharma" }));

    // Act
    await user.click(profile.getByRole("button", { name: "Copy company code" }));

    // Assert
    expect(profile.getByText("Company code").nextSibling).toHaveTextContent("medilife");
    expect(await navigator.clipboard.readText()).toBe("medilife");
    expect(profile.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("counts people, modules switched on and activity on the tabs", async () => {
    // Act
    await renderPage();

    // Assert
    await waitFor(() => expect(screen.getByRole("tab", { name: "Activity" }))
      .toHaveTextContent("1"));
    expect(screen.getByRole("tab", { name: "People" })).toHaveTextContent("2");
    expect(screen.getByRole("tab", { name: "Modules & access" })).toHaveTextContent("1");
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
  });

  it("switches an optional module from the overview and shows recent activity", async () => {
    // Arrange
    api.put.mockImplementation(() => ok(MODULES));
    const user = await renderPage();
    const leaves = await screen.findByRole("switch", { name: "Leaves" });

    // Act
    await user.click(leaves);

    // Assert
    expect(screen.queryByRole("switch", { name: "People" })).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Territory" })).toBeChecked();
    expect(api.put).toHaveBeenCalledWith("/companies/7/modules", { modules: { LEAVES: true } });
    const recent = within(screen.getByRole("region", { name: "Recent activity" }));
    expect(recent.getByText("Company plan changed")).toBeInTheDocument();
    expect(recent.getByText("Plan STARTUP → PROFESSIONAL")).toBeInTheDocument();
  });

  it("lists only this company's people", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "People" }));

    // Assert
    expect(await screen.findByText("Meera Rao")).toBeInTheDocument();
    expect(screen.queryByText("Other Person")).not.toBeInTheDocument();
  });

  it("shows people against the plan's limit and changes the plan", async () => {
    // Arrange
    const user = await renderPage();
    api.put.mockImplementation(() => ok(MODULES));

    // Act
    await user.click(screen.getByRole("tab", { name: "Plan & limits" }));
    expect(await screen.findByText("48 of 50 users")).toBeInTheDocument();
    expect(screen.getByText("2 places left")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Change plan" }));
    const dialog = await screen.findByRole("dialog", { name: "Change plan" });
    await user.click(within(dialog).getByRole("button", { name: /Change plan/ }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/companies/7/plan", { plan: "STARTUP" });
  });

  it("shows the company's activity", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "Activity" }));

    // Assert
    const panel = within(screen.getByRole("tabpanel"));
    expect(await panel.findByText("Plan STARTUP → PROFESSIONAL")).toBeInTheDocument();
    expect(panel.getByRole("button", { name: "View" })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/audit-logs", { params: { companyId: 7, page: 1 } });
  });

  it("switches between the company's modules and role access", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("tab", { name: "Modules & access" }));

    // Assert
    expect(await screen.findByText("Startup plan")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Role access" }));
    await waitFor(() => expect(api.get)
      .toHaveBeenCalledWith("/companies/7/permissions", { params: { role: "MANAGER" } }));
  });

  it("deactivates the company from the header", async () => {
    // Arrange
    const user = await renderPage();
    api.patch.mockResolvedValue({ data: { success: true } });

    // Act
    await user.click(screen.getByRole("button", { name: "Deactivate" }));

    // Assert
    expect(api.patch).toHaveBeenCalledWith("/companies/7/status", { isActive: 0 });
    expect(await screen.findByText("Company deactivated.")).toBeInTheDocument();
  });

  it("is closed to everyone but WorKiya", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 10, roleCode: "ADMIN" });

    // Act
    render(<CompanyPage />);

    // Assert
    expect(screen.getByText("Only WorKiya can open a company's page")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("opens the company as its admin after a reason", async () => {
    // Arrange
    const user = await renderPage();
    api.post.mockResolvedValue({ data: { success: true } });
    await user.click(screen.getByRole("button", { name: "View as admin" }));
    const dialog = within(screen.getByRole("dialog", { name: "View as admin" }));

    // Act
    await user.click(dialog.getByRole("button", { name: /Start viewing/ }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Say why you are viewing");
    await user.type(dialog.getByRole("textbox", { name: /Why are you viewing/ }), "Import help");
    await user.click(dialog.getByRole("button", { name: /Start viewing/ }));

    // Assert
    expect(api.post).toHaveBeenCalledWith("/companies/7/view-as", { reason: "Import help" });
    expect(goTo).toHaveBeenCalledWith("/dashboard");
  });

  it("cannot view a company whose admin has not joined", async () => {
    // Arrange
    api.get.mockImplementation((url) => (url === "/companies/7/overview"
      ? ok({ ...PAGE, company: { ...PAGE.company, AdminState: "PENDING" } }) : answer(url)));

    // Act
    await renderPage();

    // Assert
    expect(screen.getByRole("button", { name: "View as admin" })).toBeDisabled();
  });
});
