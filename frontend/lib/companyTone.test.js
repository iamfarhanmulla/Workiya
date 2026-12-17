import { COMPANY_TONES, companyTone } from "./companyTone";

describe("companyTone", () => {
  it("returns the same colour for the same company every time", () => {
    // Arrange
    const id = 42;
    // Act
    const first = companyTone(id);
    const second = companyTone(id);
    // Assert
    expect(first).toBe(second);
    expect(COMPANY_TONES).toContain(first);
  });

  it("falls back to the first tone when there is no id", () => {
    // Arrange + Act
    const tone = companyTone(undefined);
    // Assert
    expect(tone).toBe(COMPANY_TONES[0]);
  });
});
