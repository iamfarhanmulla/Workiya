import { act, renderHook, waitFor } from "@testing-library/react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { listBranches } from "@/lib/companySetup";
import useDayCompany from "./useDayCompany";
import useBranches from "./useBranches";
import useModuleOff from "./useModuleOff";
import useReportNav from "./useReportNav";
import { saveReportNav } from "./reportNav";

jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: jest.fn() }));
jest.mock("@/lib/companySetup", () => ({ listBranches: jest.fn() }));

describe("useDayCompany", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("keeps a Super Admin's company for the tab and shares it", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    const first = renderHook(() => useDayCompany());

    // Act
    act(() => first.result.current.setCompanyId(6));
    const second = renderHook(() => useDayCompany());

    // Assert
    expect(first.result.current).toMatchObject({ isSuper: true, companyId: 6, ready: true });
    expect(second.result.current.companyId).toBe(6);
    act(() => first.result.current.setCompanyId(null));
    expect(first.result.current.ready).toBe(false);
  });

  it("never names a company for other roles", () => {
    // Arrange
    window.sessionStorage.setItem("wk-days-company", "6");
    useCurrentUser.mockReturnValue({ id: 2, roleCode: "MANAGER" });

    // Act
    const { result } = renderHook(() => useDayCompany());

    // Assert
    expect(result.current).toMatchObject({ isSuper: false, companyId: null, ready: true });
  });
});

describe("useBranches", () => {
  it("loads the branches once ready and treats a refusal as none", async () => {
    // Arrange
    listBranches.mockResolvedValueOnce([{ id: 1, name: "Pune" }])
      .mockRejectedValueOnce(new Error());

    // Act
    const ok = renderHook(() => useBranches(true, 4));
    const refused = renderHook(() => useBranches(true, 5));
    const waiting = renderHook(() => useBranches(false, null));

    // Assert
    await waitFor(() => expect(ok.result.current).toEqual([{ id: 1, name: "Pune" }]));
    expect(listBranches).toHaveBeenCalledWith(4);
    expect(refused.result.current).toEqual([]);
    expect(waiting.result.current).toEqual([]);
    expect(listBranches).toHaveBeenCalledTimes(2);
  });
});

describe("useModuleOff", () => {
  it("is true only once the setup is loaded without the module", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 2, roleCode: "ADMIN" });
    useCompanySetup.mockReturnValueOnce({ loading: true, modules: [] })
      .mockReturnValueOnce({ loading: true, modules: [] });

    // Act
    const loading = renderHook(() => useModuleOff("ATTENDANCE")).result.current;
    useCompanySetup.mockReturnValue({ loading: false, modules: ["DAILY_REPORTS"] });
    const off = renderHook(() => useModuleOff("ATTENDANCE")).result.current;
    const on = renderHook(() => useModuleOff("DAILY_REPORTS")).result.current;

    // Assert
    expect(loading).toBe(false);
    expect(off).toBe(true);
    expect(on).toBe(false);
  });
});

describe("useReportNav", () => {
  it("finds the report in the saved list", () => {
    // Arrange
    saveReportNav([3, 4, 5]);

    // Act
    const { result } = renderHook(() => useReportNav("4"));

    // Assert
    expect(result.current).toEqual({
      index: 1, total: 3, prev: 3, next: 5,
    });
  });
});
