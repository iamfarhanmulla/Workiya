import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@/components/ThemeProvider";
import ThemeSettings from "./ThemeSettings";

function renderSettings() {
  render(
    <ThemeProvider>
      <ThemeSettings />
      <button type="button">Elsewhere</button>
    </ThemeProvider>,
  );
  return userEvent.setup();
}

const openButton = () => screen.getByRole("button", { name: "Theme settings" });

describe("ThemeSettings", () => {
  beforeEach(() => {
    localStorage.clear();
    ["data-theme", "data-accent", "data-sidebar"].forEach((a) => {
      document.documentElement.removeAttribute(a);
    });
  });

  it("opens the drawer from the edge tab with the current choices pressed", async () => {
    // Arrange
    const user = renderSettings();

    // Act
    await user.click(openButton());

    // Assert
    expect(openButton()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "Theme settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lime" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Expanded" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Close theme settings" })).toHaveFocus();
  });

  it("switches the accent, mode and sidebar and saves each choice", async () => {
    // Arrange
    const user = renderSettings();
    await user.click(openButton());

    // Act
    await user.click(screen.getByRole("button", { name: "Teal" }));
    await user.click(screen.getByRole("button", { name: "Dark" }));
    await user.click(screen.getByRole("button", { name: "Collapsed" }));

    // Assert
    const root = document.documentElement;
    expect(root).toHaveAttribute("data-accent", "teal");
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root).toHaveAttribute("data-sidebar", "collapsed");
    expect(localStorage.getItem("wk-accent")).toBe("teal");
    expect(localStorage.getItem("wk-theme")).toBe("dark");
    expect(localStorage.getItem("wk-sidebar")).toBe("collapsed");
    expect(screen.getByRole("button", { name: "Teal" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Lime" })).toHaveAttribute("aria-pressed", "false");
  });

  it("closes on Escape and gives focus back to the edge tab", async () => {
    // Arrange
    const user = renderSettings();
    await user.click(openButton());

    // Act
    await user.keyboard("{Escape}");

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(openButton()).toHaveFocus();
  });

  it("closes on a click outside the drawer", async () => {
    // Arrange
    const user = renderSettings();
    await user.click(openButton());

    // Act
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(openButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes from its close button", async () => {
    // Arrange
    const user = renderSettings();
    await user.click(openButton());

    // Act
    await user.click(screen.getByRole("button", { name: "Close theme settings" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(openButton()).toHaveFocus();
  });
});
