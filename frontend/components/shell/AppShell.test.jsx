import { screen } from "@testing-library/react";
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

const menuButton = (name = "Open menu") => screen.getByRole("button", { name });
const firstMenuItem = () => document.querySelector("#wk-sidebar nav a, #wk-sidebar nav button");

async function openDrawer() {
  const view = renderShell("ADMIN");
  const user = userEvent.setup();
  await screen.findByRole("link", { name: "Doctors" });
  await user.click(menuButton());
  return { ...view, user };
}

describe("AppShell small-screen drawer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    delete window.matchMedia;
    resetCompanySetup();
    mockPathname.mockReturnValue("/dashboard");
    api.get.mockResolvedValue({ data: { success: true, data: LABELS } });
  });

  it("moves focus into the menu and makes the page behind inert", async () => {
    // Arrange / Act
    await openDrawer();

    // Assert
    expect(firstMenuItem()).toHaveFocus();
    expect(screen.getByRole("main", { hidden: true })).toHaveAttribute("inert");
  });

  it("gives focus back to the menu button when Escape closes it", async () => {
    // Arrange
    const { user } = await openDrawer();

    // Act
    await user.keyboard("{Escape}");

    // Assert
    expect(menuButton()).toHaveFocus();
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("main")).not.toHaveAttribute("inert");
  });

  it("closes only the palette when Escape is pressed with both open", async () => {
    // Arrange
    const { user } = await openDrawer();
    await user.keyboard("{Control>}k{/Control}");

    // Act
    await user.keyboard("{Escape}");

    // Assert
    expect(screen.queryByRole("dialog", { name: "Jump to" })).not.toBeInTheDocument();
    expect(menuButton("Close menu")).toHaveAttribute("aria-expanded", "true");
  });

  it("closes when the page changes some other way (palette, back button)", async () => {
    // Arrange
    const { user } = await openDrawer();
    mockPathname.mockReturnValue("/dashboard/employees");

    // Act: any re-render now sees the new path (the theme switch is just a way to re-render)
    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));

    // Assert
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("wk-sidebar")).not.toHaveClass("is-open");
  });
});
