import { renderHook } from "@testing-library/react";
import useStableNotify from "./useStableNotify";

describe("useStableNotify", () => {
  it("keeps one notify function that always calls the latest showToast", () => {
    // Arrange
    const firstToast = jest.fn();
    const latestToast = jest.fn();
    const toasts = [{ id: 1, message: "Saved" }];
    const { result, rerender } = renderHook(
      ({ showToast }) => useStableNotify({ toasts, showToast }),
      { initialProps: { showToast: firstToast } },
    );
    const firstNotify = result.current.notify;

    // Act
    rerender({ showToast: latestToast });
    result.current.notify("Area saved.", "success");

    // Assert
    expect(result.current.notify).toBe(firstNotify);
    expect(result.current.toasts).toBe(toasts);
    expect(latestToast).toHaveBeenCalledWith("Area saved.", "success");
    expect(firstToast).not.toHaveBeenCalled();
  });
});
