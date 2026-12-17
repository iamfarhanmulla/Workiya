import { act, renderHook } from "@testing-library/react";
import useMediaQuery from "./useMediaQuery";

describe("useMediaQuery", () => {
  afterEach(() => {
    delete window.matchMedia;
  });

  it("is false where matchMedia is missing", () => {
    // Arrange / Act
    const { result } = renderHook(() => useMediaQuery("(max-width: 1023px)"));

    // Assert
    expect(result.current).toBe(false);
  });

  it("follows the query as it starts and stops matching", () => {
    // Arrange
    let matches = true;
    const listeners = new Set();
    window.matchMedia = jest.fn(() => ({
      get matches() {
        return matches;
      },
      addEventListener: (_, fn) => listeners.add(fn),
      removeEventListener: (_, fn) => listeners.delete(fn),
    }));
    const { result, unmount } = renderHook(() => useMediaQuery("(max-width: 1023px)"));
    expect(result.current).toBe(true);

    // Act
    act(() => {
      matches = false;
      listeners.forEach((fn) => fn());
    });

    // Assert
    expect(result.current).toBe(false);
    unmount();
    expect(listeners.size).toBe(0);
  });
});
