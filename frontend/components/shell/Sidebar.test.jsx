import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { resetCompanySetup } from "@/hooks/useCompanySetup";
import renderShell, { LABELS } from "@/test-utils/renderShell";

const mockPathname = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock("@/components/AnnouncementBanner", () => function AnnouncementBanner() {
  return null;
});

const mainNav = () => screen.getByRole("navigation", { name: "Main" });

function setupWithModules(modules) {
  api.get.mockImplementation(async (url) => ({
    data: {
      success: true,
      data: url === "/setup"
        ? {
          industry: null, features: {}, industries: [], modules,
        }
        : [],
    },
  }));
}

describe("Sidebar navigation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    resetCompanySetup();
    mockPathname.mockReturnValue("/dashboard/accounts/12");
    api.get.mockResolvedValue({ data: { success: true, data: LABELS } });
  });

  it("uses the company labels and marks the current page", async () => {
    // Arrange / Act
    renderShell("ADMIN");

    // Assert
    const doctors = await screen.findByRole("link", { name: "Doctors" });
    expect(doctors).toHaveAttribute("href", "/dashboard/accounts");
    expect(doctors).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Visits" })).not.toHaveAttribute("aria-current");
    expect(api.get).toHaveBeenCalledWith("/settings/terminology");
  });

  it("keeps one Main navigation, grouped under section headings", async () => {
    // Arrange / Act
    renderShell("ADMIN");
    await screen.findByRole("link", { name: "Doctors" });

    // Assert
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(1);
    const field = within(mainNav()).getByRole("group", { name: "Field work" });
    expect(within(field).getByRole("link", { name: "Doctors" })).toBeInTheDocument();
    expect(within(mainNav()).getByRole("group", { name: "Dashboards" })).toBeInTheDocument();
  });

  it("opens and closes a group inline", async () => {
    // Arrange
    renderShell("ADMIN");
    const user = userEvent.setup();
    const people = screen.getByRole("button", { name: /People/ });

    // Act
    await user.click(people);
    const employees = screen.getByRole("link", { name: "Employees" });
    expect(people).toHaveAttribute("aria-expanded", "true");
    await user.click(people);

    // Assert
    expect(employees).toHaveAttribute("href", "/dashboard/employees");
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    expect(people).toHaveAttribute("aria-expanded", "false");
  });

  it("opens the group that holds the current page and marks it", async () => {
    // Arrange
    mockPathname.mockReturnValue("/dashboard/managers/4");

    // Act
    renderShell("ADMIN");

    // Assert
    const people = screen.getByRole("button", { name: /People/ });
    expect(people).toHaveAttribute("aria-expanded", "true");
    expect(people).toHaveClass("is-active");
    expect(screen.getByRole("link", { name: "Managers" })).toHaveAttribute("aria-current", "page");
  });

  it("shows only the modules the company has", async () => {
    // Arrange
    setupWithModules(["REPORTS", "LEAVES"]);
    renderShell("ADMIN");
    const user = userEvent.setup();

    // Act
    expect(await screen.findByRole("link", { name: "Reports" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Attendance/ }));

    // Assert
    expect(screen.getByRole("link", { name: "Leaves" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Attendance" })).not.toBeInTheDocument();
  });

  it("gives an EMPLOYEE Daily reports under Field work and Attendance under Time", async () => {
    // Arrange
    setupWithModules(["DAILY_REPORTS", "ATTENDANCE"]);
    renderShell("EMPLOYEE");
    const user = userEvent.setup();

    // Act
    const reports = await screen.findByRole("link", { name: "Daily reports" });
    await user.click(screen.getByRole("button", { name: /Attendance/ }));

    // Assert
    expect(reports).toHaveAttribute("href", "/dashboard/daily-reports");
    const field = within(mainNav()).getByRole("group", { name: "Field work" });
    expect(within(field).getByRole("link", { name: "Daily reports" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Attendance" }))
      .toHaveAttribute("href", "/dashboard/attendance");
    expect(screen.queryByRole("link", { name: "Team today" })).not.toBeInTheDocument();
  });

  it("hides Reports and Attendance from a company without those modules", async () => {
    // Arrange / Act
    renderShell("MANAGER");

    // Assert
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/setup", expect.anything()));
    expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Attendance/ })).not.toBeInTheDocument();
  });

  it("lists the company settings for admins as sidebar links", async () => {
    // Arrange
    mockPathname.mockReturnValue("/dashboard/settings");

    // Act
    renderShell("ADMIN");

    // Assert
    const company = within(mainNav()).getByRole("group", { name: "Company" });
    const settings = within(company).getByRole("link", { name: "Settings" });
    expect(settings).toHaveAttribute("href", "/dashboard/settings");
    expect(settings).toHaveAttribute("aria-current", "page");
    expect(within(company).getByRole("link", { name: "Billing & plan" }))
      .toHaveAttribute("href", "/dashboard/billing");
    expect(screen.getByRole("button", { name: /People/ })).not.toHaveClass("is-active");
  });

  it("hides company settings, people and the side box from an EMPLOYEE", async () => {
    // Arrange / Act
    renderShell("EMPLOYEE");
    await screen.findByRole("link", { name: "Doctors" });

    // Assert
    expect(screen.queryByRole("group", { name: "Company" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /People/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open System" })).not.toBeInTheDocument();
  });

  it("shows the role tag, the company box and the billing box for an ADMIN", async () => {
    // Arrange / Act
    renderShell("ADMIN", { viewAs: null, companyName: "Acme Field Co" });

    // Assert
    expect(screen.getByText("Admin", { selector: ".wk-brand-tag" })).toBeInTheDocument();
    expect(screen.getByText("Acme Field Co")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View plan" }))
      .toHaveAttribute("href", "/dashboard/billing");
    expect(screen.getByRole("link", { name: "WorKiya" })).toHaveAttribute("href", "/dashboard");
  });

  it("gives the Super Admin all companies and the System health box", async () => {
    // Arrange / Act
    renderShell("SUPER_ADMIN");

    // Assert
    expect(screen.getByText("All companies")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open System" }))
      .toHaveAttribute("href", "/dashboard/system");
    expect(screen.getByRole("button", { name: /Companies/ })).toBeInTheDocument();
  });

  it("collapses to icons with tooltips, and opening a group expands it again", async () => {
    // Arrange
    renderShell("ADMIN");
    const user = userEvent.setup();

    // Act
    await user.click(screen.getByRole("button", { name: "Collapse menu" }));

    // Assert
    expect(document.documentElement).toHaveAttribute("data-sidebar", "collapsed");
    expect(localStorage.getItem("wk-sidebar")).toBe("collapsed");
    expect(screen.getByRole("link", { name: "Doctors" })).toHaveAttribute("title", "Doctors");
    const people = screen.getByRole("button", { name: /People/ });
    expect(people).toHaveAttribute("aria-expanded", "false");
    await user.click(people);
    expect(document.documentElement).toHaveAttribute("data-sidebar", "expanded");
    expect(screen.getByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeInTheDocument();
  });
});
