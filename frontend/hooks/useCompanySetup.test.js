import { act, renderHook, waitFor } from "@testing-library/react";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { CompanyScopeProvider } from "@/hooks/companyScope";
import { loadCompanySetup, resetCompanySetup, useCompanySetup } from "./useCompanySetup";

jest.mock("@/lib/apiClient", () => ({ api: { get: jest.fn() } }));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
const FEATURES = { territory: true, teamLevels: true, categories: false };
const TYPES = [{ id: 1, singular: "Doctor", plural: "Doctors" }];
const DESIGNATIONS = [{ id: 3, name: "MR", level: 1 }];

function mockSetupApi(industry = "PHARMA") {
  api.get.mockImplementation((url) => {
    if (url === "/setup") return ok({ industry, features: FEATURES, industries: ["PHARMA"] });
    if (url === "/setup/client-types") return ok(TYPES);
    if (url === "/setup/designations") return ok(DESIGNATIONS);
    return Promise.reject(new Error(url));
  });
}

describe("useCompanySetup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    act(() => resetCompanySetup());
    mockSetupApi();
  });

  it("loads the setup once and shares it between components", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 4, roleCode: "ADMIN" });

    // Act
    const first = renderHook(() => useCompanySetup());
    const loadingAtFirst = first.result.current.loading;
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    const second = renderHook(() => useCompanySetup());

    // Assert
    expect(loadingAtFirst).toBe(true);
    expect(second.result.current).toMatchObject({
      status: "ready",
      ownerKey: "user:4",
      industry: "PHARMA",
      features: FEATURES,
      industries: ["PHARMA"],
      clientTypes: TYPES,
      designations: DESIGNATIONS,
      loading: false,
    });
    expect(api.get).toHaveBeenCalledTimes(3);
    expect(api.get).toHaveBeenCalledWith("/setup", { params: {} });
  });

  it("reloads after a settings change", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 4, roleCode: "MANAGER" });
    const { result } = renderHook(() => useCompanySetup());
    await waitFor(() => expect(result.current.industry).toBe("PHARMA"));
    mockSetupApi("FMCG");

    // Act
    await act(() => result.current.reload());

    // Assert
    expect(result.current.industry).toBe("FMCG");
    expect(api.get).toHaveBeenCalledTimes(6);
  });

  it("loads nothing for a SUPER_ADMIN without a chosen company, or an unknown user", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });

    // Act
    const { result, rerender } = renderHook(() => useCompanySetup());
    const reloaded = result.current.reload();
    useCurrentUser.mockReturnValue(null);
    rerender();

    // Assert
    expect(reloaded).toBeNull();
    expect(result.current).toMatchObject({
      status: "idle", loading: false, clientTypes: [], features: { territory: false },
    });
    expect(api.get).not.toHaveBeenCalled();
  });

  it("loads the company a SUPER_ADMIN chose", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });

    // Act
    const { result } = renderHook(() => useCompanySetup("9"));
    await waitFor(() => expect(result.current.status).toBe("ready"));

    // Assert
    expect(result.current.ownerKey).toBe("company:9");
    expect(api.get).toHaveBeenCalledWith("/setup/client-types", { params: { companyId: 9 } });
  });

  it("loads again when another user signs in, never showing the previous setup", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 4, roleCode: "ADMIN" });
    const { result, rerender } = renderHook(() => useCompanySetup());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    mockSetupApi("FMCG");

    // Act
    useCurrentUser.mockReturnValue({ id: 5, roleCode: "ADMIN" });
    rerender();
    const whileLoading = result.current;
    await waitFor(() => expect(result.current.industry).toBe("FMCG"));

    // Assert
    expect(whileLoading).toMatchObject({ loading: true, ownerKey: "user:5", industry: null });
    expect(result.current.ownerKey).toBe("user:5");
  });

  it("drops a late answer for a user who is no longer signed in", async () => {
    // Arrange
    const answers = [];
    api.get.mockImplementation(() => new Promise((resolve) => {
      answers.push(resolve);
    }));
    const late = loadCompanySetup("user:4");
    mockSetupApi("FMCG");

    // Act
    await act(() => loadCompanySetup("user:5"));
    answers[0]({ data: { data: { industry: "OLD", features: FEATURES, industries: [] } } });
    answers[1]({ data: { data: [] } });
    answers[2]({ data: { data: [] } });
    await act(() => late);
    useCurrentUser.mockReturnValue({ id: 5, roleCode: "ADMIN" });
    const { result } = renderHook(() => useCompanySetup());

    // Assert
    expect(result.current).toMatchObject({ ownerKey: "user:5", industry: "FMCG" });
  });

  it("reports an error without retrying in a loop", async () => {
    // Arrange
    api.get.mockRejectedValue(new Error("down"));
    useCurrentUser.mockReturnValue({ id: 4, roleCode: "ADMIN" });

    // Act
    const { result } = renderHook(() => useCompanySetup());
    await waitFor(() => expect(result.current.status).toBe("error"));

    // Assert
    expect(result.current).toMatchObject({ loading: false, clientTypes: [], industry: null });
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  it("follows the page's company scope for a SUPER_ADMIN", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    const wrapper = ({ children }) => (
      <CompanyScopeProvider value={7}>{children}</CompanyScopeProvider>
    );

    // Act
    const { result } = renderHook(() => useCompanySetup(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    // Assert
    expect(result.current.ownerKey).toBe("company:7");
    expect(api.get).toHaveBeenCalledWith("/setup", { params: { companyId: 7 } });
  });
});
