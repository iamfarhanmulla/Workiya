const { PLATFORM_CODE, normalizeCompanyCode, isPlatformCode } = require("./platform");

describe("platform code", () => {
  it("is the reserved WORKIYA-ADMIN code", () => {
    // Assert
    expect(PLATFORM_CODE).toBe("WORKIYA-ADMIN");
  });

  it.each([
    ["WORKIYA-ADMIN", true],
    ["  workiya-admin ", true],
    ["Workiya-Admin", true],
    ["workiya", false],
    ["king-pharma", false],
    ["", false],
    [undefined, false],
    [42, false],
  ])("recognises %p: %p", (value, expected) => {
    // Act
    const result = isPlatformCode(value);

    // Assert
    expect(result).toBe(expected);
  });

  it("normalises a typed company code to trimmed lower case", () => {
    // Act
    const results = [normalizeCompanyCode(" King-Pharma "), normalizeCompanyCode(null)];

    // Assert
    expect(results).toEqual(["king-pharma", ""]);
  });
});
