import EARLY_SCRIPT from "./earlyScript";

const root = document.documentElement;

// Runs the inline script the way the browser would, before the page paints.
function runEarlyScript() {
  // eslint-disable-next-line no-new-func -- executing the exact inline script under test
  new Function(EARLY_SCRIPT)();
}

describe("EARLY_SCRIPT", () => {
  beforeEach(() => {
    localStorage.clear();
    ["data-theme", "data-accent", "data-sidebar"].forEach((a) => root.removeAttribute(a));
    root.classList.remove("js");
    delete window.matchMedia;
  });

  it("applies the saved theme, accent and sidebar and marks that JavaScript is on", () => {
    // Arrange
    localStorage.setItem("wk-theme", "dark");
    localStorage.setItem("wk-accent", "indigo");
    localStorage.setItem("wk-sidebar", "collapsed");

    // Act
    runEarlyScript();

    // Assert
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root).toHaveAttribute("data-accent", "indigo");
    expect(root).toHaveAttribute("data-sidebar", "collapsed");
    expect(root).toHaveClass("js");
  });

  it("defaults to light, lime and expanded, ignoring unknown saved values", () => {
    // Arrange
    localStorage.setItem("wk-theme", "sepia");
    localStorage.setItem("wk-accent", "purple");

    // Act
    runEarlyScript();

    // Assert
    expect(root).toHaveAttribute("data-theme", "light");
    expect(root).toHaveAttribute("data-accent", "lime");
    expect(root).toHaveAttribute("data-sidebar", "expanded");
  });

  it("uses the OS dark setting when no theme is saved", () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({ matches: true }));

    // Act
    runEarlyScript();

    // Assert
    expect(root).toHaveAttribute("data-theme", "dark");
  });

  it("still applies the OS theme and the defaults when storage is blocked", () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({ matches: true }));
    const spy = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    // Act
    runEarlyScript();

    // Assert
    spy.mockRestore();
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root).toHaveAttribute("data-accent", "lime");
    expect(root).toHaveAttribute("data-sidebar", "expanded");
    expect(root).toHaveClass("js");
  });
});
