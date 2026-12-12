import { act, renderHook, waitFor } from "@testing-library/react";
import { api } from "@/lib/apiClient";
import useTerritory from "./useTerritory";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), delete: jest.fn() },
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
const failed = (message) => Promise.reject(Object.assign(new Error("x"), {
  response: { status: 500, data: message ? { message } : {} },
}));

function mockGets({ branches = [{ id: 1, name: "Pune" }], areas = ok([]) } = {}) {
  api.get.mockImplementation((url) => {
    if (url === "/territory/summary") return ok({ branches: branches.length });
    if (url === "/territory/branches") return ok(branches);
    if (url === "/team") {
      return ok([
        { id: 2, roleCode: "ADMIN", isActive: true },
        { id: 3, roleCode: "EMPLOYEE", isActive: true },
        { id: 4, roleCode: "MANAGER", isActive: false },
      ]);
    }
    return areas;
  });
}

async function renderTerritory() {
  const notify = jest.fn();
  const view = renderHook(() => useTerritory(notify));
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  await waitFor(() => expect(view.result.current.areasLoading).toBe(false));
  return { ...view, notify };
}

describe("useTerritory", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads the territory, keeps active non-admins and chooses the first HQ", async () => {
    // Arrange
    mockGets();

    // Act
    const { result } = await renderTerritory();

    // Assert
    expect(result.current.people.map((p) => p.id)).toEqual([3]);
    expect(result.current.selectedId).toBe(1);
    expect(result.current.selected).toEqual({ id: 1, name: "Pune" });
  });

  it("loads nothing while disabled, then the named company's territory", async () => {
    // Arrange
    mockGets();
    api.delete.mockImplementation(() => ok(null));
    const notify = jest.fn();
    const { result, rerender } = renderHook(
      (options) => useTerritory(notify, options),
      { initialProps: { companyId: null, enabled: false } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    const callsWhileOff = api.get.mock.calls.length;

    // Act
    rerender({ companyId: 6, enabled: true });
    await waitFor(() => expect(result.current.selectedId).toBe(1));
    await act(() => result.current.remove("area", { id: 7, name: "Kothrud" }));

    // Assert
    expect(callsWhileOff).toBe(0);
    expect(result.current.companyId).toBe(6);
    expect(api.get).toHaveBeenCalledWith("/territory/branches", { params: { companyId: 6 } });
    expect(api.get).toHaveBeenCalledWith("/territory/areas", {
      params: { branchId: 1, companyId: 6 },
    });
    expect(api.delete).toHaveBeenCalledWith("/territory/areas/7", { params: { companyId: 6 } });
  });

  it("asks for no areas when there is no HQ, and ignores an unknown choice", async () => {
    // Arrange
    mockGets({ branches: [] });
    const { result } = await renderTerritory();

    // Act
    act(() => result.current.setSelectedId(99));

    // Assert
    expect(result.current.selectedId).toBeNull();
    expect(result.current.selected).toBeNull();
    expect(api.get).not.toHaveBeenCalledWith("/territory/areas", expect.anything());
  });

  it("reports load failures for the territory and the areas", async () => {
    // Arrange
    api.get.mockImplementation((url) => (url === "/territory/areas"
      ? failed("Areas are down.")
      : failed()));
    const notify = jest.fn();

    // Act
    const { result } = renderHook(() => useTerritory(notify));
    await waitFor(() => expect(result.current.loading).toBe(false));

    // Assert
    expect(notify).toHaveBeenCalledWith("Could not load the territory.", "error");
    expect(result.current.branches).toEqual([]);
  });

  it("reports the areas failing to load", async () => {
    // Arrange
    mockGets({ areas: failed("Areas are down.") });

    // Act
    const { notify } = await renderTerritory();

    // Assert
    expect(notify).toHaveBeenCalledWith("Areas are down.", "error");
  });

  it("deletes an HQ, then reloads", async () => {
    // Arrange
    mockGets();
    api.delete.mockImplementation(() => ok(null));
    const { result, notify } = await renderTerritory();
    const before = api.get.mock.calls.length;

    // Act
    await act(() => result.current.remove("branch", { id: 1, name: "Pune" }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/territory/branches/1", { params: {} });
    expect(notify).toHaveBeenCalledWith("Pune deleted.", "success");
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
  });

  it("explains a refused delete", async () => {
    // Arrange
    mockGets();
    api.delete.mockImplementation(() => failed());
    const { result, notify } = await renderTerritory();

    // Act
    await act(() => result.current.remove("area", { id: 7, name: "Kothrud" }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/territory/areas/7", { params: {} });
    expect(notify).toHaveBeenCalledWith("Could not delete Kothrud.", "error");
  });
});
