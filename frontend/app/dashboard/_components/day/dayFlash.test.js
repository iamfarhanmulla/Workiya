import { setDayFlash, takeDayFlash } from "./dayFlash";

describe("dayFlash", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("hands a message over once", () => {
    // Arrange
    setDayFlash("Daily report sent.");

    // Act
    const first = takeDayFlash();
    const second = takeDayFlash();

    // Assert
    expect(first).toBe("Daily report sent.");
    expect(second).toBeNull();
  });
});
