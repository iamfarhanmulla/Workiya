import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider, useTheme } from "./ThemeProvider";

function Probe() {
  const {
    theme, accent, sidebar, toggle, setTheme, setAccent, setSidebar, toggleSidebar,
  } = useTheme();
  return (
    <div>
      <p>{`${theme} ${accent} ${sidebar}`}</p>
      <button type="button" onClick={(e) => toggle(e.currentTarget)}>theme</button>
      <button type="button" onClick={() => setAccent("indigo")}>indigo</button>
      <button type="button" onClick={() => setAccent("purple")}>purple</button>
      <button type="button" onClick={toggleSidebar}>sidebar</button>
      <button type="button" onClick={(e) => setTheme("light", e.currentTarget)}>light</button>
      <button type="button" onClick={() => setSidebar("wide")}>wide</button>
    </div>
  );
}

function renderProbe() {
  render(<ThemeProvider><Probe /></ThemeProvider>);
  return userEvent.setup();
}

const root = document.documentElement;

describe("ThemeProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    ["data-theme", "data-accent", "data-sidebar"].forEach((a) => root.removeAttribute(a));
    delete window.matchMedia;
    delete document.startViewTransition;
  });

  it("starts light, lime and expanded when nothing is saved", () => {
    // Arrange / Act
    renderProbe();

    // Assert
    expect(screen.getByText("light lime expanded")).toBeInTheDocument();
    expect(root).toHaveAttribute("data-theme", "light");
    expect(root).toHaveAttribute("data-accent", "lime");
    expect(root).toHaveAttribute("data-sidebar", "expanded");
  });

  it("restores the saved choices", () => {
    // Arrange
    localStorage.setItem("wk-theme", "dark");
    localStorage.setItem("wk-accent", "teal");
    localStorage.setItem("wk-sidebar", "collapsed");

    // Act
    renderProbe();

    // Assert
    expect(screen.getByText("dark teal collapsed")).toBeInTheDocument();
    expect(root).toHaveAttribute("data-accent", "teal");
  });

  it("follows the OS dark setting when no theme is saved", () => {
    // Arrange
    window.matchMedia = jest.fn((q) => ({ matches: q.includes("dark") }));

    // Act
    renderProbe();

    // Assert
    expect(root).toHaveAttribute("data-theme", "dark");
  });

  it("saves the accent, ignores unknown ones and toggles the sidebar", async () => {
    // Arrange
    const user = renderProbe();

    // Act
    await user.click(screen.getByRole("button", { name: "indigo" }));
    await user.click(screen.getByRole("button", { name: "purple" }));
    await user.click(screen.getByRole("button", { name: "sidebar" }));

    // Assert
    expect(screen.getByText("light indigo collapsed")).toBeInTheDocument();
    expect(localStorage.getItem("wk-accent")).toBe("indigo");
    expect(localStorage.getItem("wk-sidebar")).toBe("collapsed");
    expect(root).toHaveAttribute("data-accent", "indigo");
  });

  it("toggles the theme at once when the browser has no view transitions", async () => {
    // Arrange
    const user = renderProbe();

    // Act
    await user.click(screen.getByRole("button", { name: "theme" }));

    // Assert
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem("wk-theme")).toBe("dark");
  });

  it("reveals the new theme with a circle from the button where supported", async () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({ matches: false }));
    root.animate = jest.fn();
    let ready;
    document.startViewTransition = jest.fn((update) => {
      update();
      ready = Promise.resolve();
      return { ready };
    });
    const user = renderProbe();

    // Act
    await user.click(screen.getByRole("button", { name: "theme" }));
    await act(() => ready);

    // Assert
    expect(document.startViewTransition).toHaveBeenCalled();
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root.animate).toHaveBeenCalledWith(
      expect.objectContaining({ maskSize: expect.any(Array) }),
      expect.objectContaining({ duration: 800, pseudoElement: "::view-transition-new(root)" }),
    );
  });

  it("skips the reveal for the current theme and ignores unknown sidebar states", async () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({ matches: false }));
    document.startViewTransition = jest.fn();
    const user = renderProbe();

    // Act
    await user.click(screen.getByRole("button", { name: "light" }));
    await user.click(screen.getByRole("button", { name: "wide" }));

    // Assert
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(localStorage.getItem("wk-theme")).toBeNull();
    expect(localStorage.getItem("wk-sidebar")).toBeNull();
    expect(screen.getByText("light lime expanded")).toBeInTheDocument();
  });
});
