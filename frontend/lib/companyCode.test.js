import {
  COMPANY_CODE_KEY, forgetCompanyCode, readCompanyCode, rememberCompanyCode,
} from "./companyCode";

describe("companyCode", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  it("remembers, reads and forgets the code on this device", () => {
    // Arrange
    rememberCompanyCode("ACME");
    const remembered = readCompanyCode();

    // Act
    forgetCompanyCode();

    // Assert
    expect(remembered).toBe("ACME");
    expect(localStorage.getItem(COMPANY_CODE_KEY)).toBeNull();
    expect(readCompanyCode()).toBe("");
  });

  it("works without storage (blocked by the browser)", () => {
    // Arrange
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    // Act
    const read = () => readCompanyCode();
    const save = () => rememberCompanyCode("ACME");

    // Assert
    expect(read()).toBe("");
    expect(save).not.toThrow();
  });
});
