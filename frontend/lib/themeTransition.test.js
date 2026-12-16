import {
  canAnimateTheme, revealKeyframes, runThemeTransition,
} from "./themeTransition";

describe("themeTransition", () => {
  afterEach(() => {
    delete window.matchMedia;
    delete document.startViewTransition;
  });

  it("grows the circle from the button centre to past the far corner", () => {
    // Arrange
    const rect = {
      left: 90, top: 10, width: 20, height: 20,
    };

    // Act
    const frames = revealKeyframes(rect, { width: 1000, height: 800 });

    // Assert
    const end = Math.hypot(900, 780) * 2.5;
    expect(frames.maskSize).toEqual(["0px 0px", `${end}px ${end}px`]);
    expect(frames.maskPosition[0]).toBe("100px 20px");
    expect(frames.webkitMaskPosition).toEqual(frames.maskPosition);
  });

  it("applies at once without the View Transitions API or with reduced motion", () => {
    // Arrange
    const apply = jest.fn();
    const origin = document.createElement("button");

    // Act
    runThemeTransition(apply, origin);
    window.matchMedia = jest.fn(() => ({ matches: true }));
    document.startViewTransition = jest.fn();
    runThemeTransition(apply, origin);

    // Assert
    expect(apply).toHaveBeenCalledTimes(2);
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(canAnimateTheme()).toBe(false);
  });

  it("applies at once when there is no origin element", () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({ matches: false }));
    document.startViewTransition = jest.fn();
    const apply = jest.fn();

    // Act
    runThemeTransition(apply, null);

    // Assert
    expect(apply).toHaveBeenCalled();
    expect(document.startViewTransition).not.toHaveBeenCalled();
  });

  it("still applies the theme when the transition is skipped", async () => {
    // Arrange
    window.matchMedia = jest.fn(() => ({ matches: false }));
    const ready = Promise.reject(new Error("skipped"));
    document.startViewTransition = jest.fn((update) => {
      update();
      return { ready };
    });
    const apply = jest.fn();

    // Act
    runThemeTransition(apply, document.createElement("button"));
    await ready.catch(() => {});

    // Assert
    expect(apply).toHaveBeenCalled();
  });
});
