import {
  render, renderHook, screen, waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import ClientTabs, { CLIENT_TABS_ID, useTypeCounts } from "./ClientTabs";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));

const TYPES = [{ id: 1, plural: "Doctors" }, { id: 2, plural: "Chemists" }];
const ok = (data) => Promise.resolve({ data: { success: true, data } });

describe("ClientTabs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows one tab per type with its count and selects a tab", async () => {
    // Arrange
    const onSelect = jest.fn();
    const user = userEvent.setup();
    render(<ClientTabs types={TYPES} selectedId={1} counts={{ 1: 12500 }} onSelect={onSelect} />);

    // Act
    await user.click(screen.getByRole("tab", { name: /chemists/i }));

    // Assert
    expect(screen.getByRole("tablist", { name: "Client types" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Doctors" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Chemists" }))
      .toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("12,500")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("0")).toHaveClass("wk-tab-n");
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("points each tab at the list panel for its type", () => {
    // Arrange / Act
    render(<ClientTabs types={TYPES} selectedId={2} counts={{}} onSelect={jest.fn()} />);

    // Assert
    expect(screen.getByRole("tab", { name: "Chemists" }))
      .toHaveAttribute("aria-controls", `${CLIENT_TABS_ID}-2-panel`);
  });
});

describe("useTypeCounts", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads the totals per client type and reloads with the version", async () => {
    // Arrange
    api.get.mockImplementation(() => ok({
      byType: [{ clientTypeId: 1, total: 40 }, { clientTypeId: 2, total: 3 }],
    }));

    // Act
    const { result, rerender } = renderHook(({ version }) => useTypeCounts(version, true), {
      initialProps: { version: 0 },
    });
    await waitFor(() => expect(result.current).toEqual({ 1: 40, 2: 3 }));
    rerender({ version: 1 });

    // Assert
    expect(api.get).toHaveBeenCalledWith("/accounts/type-counts", { params: {} });
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  it("loads nothing when the company has no client types", () => {
    // Act
    const { result } = renderHook(() => useTypeCounts(0, false));

    // Assert
    expect(result.current).toEqual({});
    expect(api.get).not.toHaveBeenCalled();
  });

  it("keeps empty counts when the response has none or the call fails", async () => {
    // Arrange
    api.get
      .mockImplementationOnce(() => ok({}))
      .mockImplementationOnce(() => Promise.reject(new Error("x")));

    // Act
    const first = renderHook(() => useTypeCounts(0, true));
    const second = renderHook(() => useTypeCounts(0, true));

    // Assert
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(first.result.current).toEqual({});
    expect(second.result.current).toEqual({});
  });
});
