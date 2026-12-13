import { renderHook } from "@testing-library/react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { useHasModule } from "./useHasModule";

jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: jest.fn() }));

describe("useHasModule", () => {
  beforeEach(() => {
    useCompanySetup.mockReturnValue({ modules: ["REPORTS"] });
  });

  it("answers from the company's modules", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ roleCode: "ADMIN" });

    // Act
    const { result } = renderHook(() => useHasModule());

    // Assert
    expect(result.current("REPORTS")).toBe(true);
    expect(result.current("EXCEL_IMPORT")).toBe(false);
  });

  it("always says yes to WorKiya's own admin", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ roleCode: "SUPER_ADMIN" });
    useCompanySetup.mockReturnValue({ modules: [] });

    // Act
    const { result } = renderHook(() => useHasModule());

    // Assert
    expect(result.current("EXCEL_IMPORT")).toBe(true);
  });

  it("says no while the setup has no modules yet", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ roleCode: "MANAGER" });
    useCompanySetup.mockReturnValue({});

    // Act
    const { result } = renderHook(() => useHasModule());

    // Assert
    expect(result.current("REPORTS")).toBe(false);
  });
});
