import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { resetCompanySetup } from "@/hooks/useCompanySetup";
import renderShell, { LABELS } from "@/test-utils/renderShell";

const mockPathname = jest.fn();
const mockPush = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock("@/components/AnnouncementBanner", () => function AnnouncementBanner() {
  return null;
});

describe("Topbar", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    delete window.matchMedia;
    document.documentElement.removeAttribute("data-theme");
    resetCompanySetup();
    mockPathname.mockReturnValue("/dashboard");
    api.get.mockResolvedValue({ data: { success: true, data: LABELS } });
  });

  it("offers the create shortcut with the company's word for a visit", async () => {
    // Arrange / Act
    renderShell("ADMIN");

    // Assert
    expect(await screen.findByRole("link", { name: "New Visit" }))
      .toHaveAttribute("href", "/dashboard/activities");
  });

  it("hides the create shortcut from an EMPLOYEE and while viewing as an admin", async () => {
    // Arrange / Act
    const { unmount } = renderShell("EMPLOYEE");
    await screen.findByRole("link", { name: "Doctors" });

    // Assert
    expect(screen.queryByRole("link", { name: /New / })).not.toBeInTheDocument();
    unmount();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    renderShell("ADMIN", { viewAs: { companyName: "Acme", expiresAt } });
    await screen.findByRole("link", { name: "Doctors" });
    expect(screen.queryByRole("link", { name: /New / })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Viewing Acme as Asha Rao");
  });

  it("switches between light and dark theme and saves the choice", async () => {
    // Arrange
    renderShell("ADMIN");
    const user = userEvent.setup();

    // Act
    await user.click(await screen.findByRole("button", { name: "Switch to dark theme" }));

    // Assert
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem("wk-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toBeInTheDocument();
  });

  it("opens the small-screen menu and closes it after a choice", async () => {
    // Arrange
    renderShell("MANAGER");
    const user = userEvent.setup();
    const open = screen.getByRole("button", { name: "Open menu" });
    expect(open).toHaveAttribute("aria-controls", "wk-sidebar");

    // Act
    await user.click(open);
    expect(screen.getByRole("button", { name: "Close menu" }))
      .toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: "Main" });
    const team = Array.from(nav.querySelectorAll("a")).find((a) => a.textContent === "Team");
    team.addEventListener("click", (e) => e.preventDefault()); // jsdom cannot navigate
    await user.click(team);

    // Assert
    expect(team).toHaveAttribute("href", "/dashboard/employees");
    expect(screen.getByRole("button", { name: "Open menu" }))
      .toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("wk-sidebar")).not.toHaveClass("is-open");
  });

  it("hides the closed drawer from keyboard and screen readers on small screens", async () => {
    // Arrange
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes("max-width"),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    renderShell("ADMIN");
    const user = userEvent.setup();
    const sidebar = document.getElementById("wk-sidebar");
    expect(sidebar).toHaveAttribute("inert");

    // Act
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    // Assert
    expect(sidebar).not.toHaveAttribute("inert");
    expect(sidebar).toHaveClass("is-open");
  });

  it("closes the small-screen menu with Escape", async () => {
    // Arrange
    renderShell("ADMIN");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    // Act
    await user.keyboard("{Escape}");

    // Assert
    expect(screen.getByRole("button", { name: "Open menu" }))
      .toHaveAttribute("aria-expanded", "false");
  });

  it("opens Jump to from the search button and from Ctrl+K", async () => {
    // Arrange
    renderShell("ADMIN");
    const user = userEvent.setup();
    const search = screen.getByRole("button", { name: "Jump to a page" });

    // Act
    await user.click(search);
    const dialog = screen.getByRole("dialog", { name: "Jump to" });
    expect(within(dialog).getByRole("combobox", { name: "Search pages" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(search).toHaveFocus();
    await user.keyboard("{Control>}k{/Control}");

    // Assert
    expect(screen.getByRole("dialog", { name: "Jump to" })).toBeInTheDocument();
  });

  it("jumps to a page picked in the palette", async () => {
    // Arrange
    renderShell("ADMIN");
    const user = userEvent.setup();
    await screen.findByRole("link", { name: "Doctors" });
    await user.click(screen.getByRole("button", { name: "Jump to a page" }));

    // Act
    await user.keyboard("emplo{Enter}");

    // Assert
    expect(mockPush).toHaveBeenCalledWith("/dashboard/employees");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
