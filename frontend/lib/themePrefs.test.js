import {
  applyPrefs, readAccent, readSidebar, readTheme, save,
} from "./themePrefs";

describe("themePrefs", () => {
  beforeEach(() => {
    localStorage.clear();
    delete window.matchMedia;
  });

  it("reads saved values and falls back to the defaults", () => {
    // Arrange
    localStorage.setItem("wk-accent", "teal");
    localStorage.setItem("wk-sidebar", "nonsense");

    // Act / Assert
    expect(readAccent()).toBe("teal");
    expect(readSidebar()).toBe("expanded");
    expect(readTheme()).toBe("light");
  });

  it("falls back quietly when storage throws", () => {
    // Arrange
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    // Act / Assert
    expect(readAccent()).toBe("lime");
    expect(() => save("wk-accent", "teal")).not.toThrow();
    get.mockRestore();
    set.mockRestore();
  });

  it("writes each given choice as a data attribute on <html>", () => {
    // Arrange
    const root = document.documentElement;
    root.removeAttribute("data-sidebar");

    // Act
    applyPrefs({ theme: "dark", accent: "indigo" });

    // Assert
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root).toHaveAttribute("data-accent", "indigo");
    expect(root).not.toHaveAttribute("data-sidebar");
  });
});
