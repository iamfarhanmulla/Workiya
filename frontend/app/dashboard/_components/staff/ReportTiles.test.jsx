import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReportTiles from "./ReportTiles";

const base = {
  loading: false, failed: false, coverage: null, trend: [], reload: jest.fn(),
};

describe("ReportTiles", () => {
  it("says so when the month has no plan instead of showing a number", () => {
    // Arrange
    const reports = { ...base, coverage: { totals: { coveragePercent: null } } };

    // Act
    render(<ReportTiles reports={reports} plural="visits" />);

    // Assert
    const tile = screen.getByText("Plan coverage").parentElement;
    expect(tile).toHaveTextContent("—");
    expect(tile).toHaveTextContent("No plan for this month yet");
    expect(screen.getByText("Completed vs missed").parentElement).toHaveTextContent("0this week");
  });

  it("offers a retry when the reports fail", async () => {
    // Arrange
    const reload = jest.fn();
    const user = userEvent.setup();
    render(<ReportTiles reports={{ ...base, failed: true, reload }} plural="visits" />);

    // Act
    await user.click(screen.getByRole("button", { name: "Try again" }));

    // Assert
    expect(screen.getByText("Couldn't load reports.")).toBeInTheDocument();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("shows two loading cards while the reports load", () => {
    // Arrange / Act
    render(<ReportTiles reports={{ ...base, loading: true }} plural="visits" />);

    // Assert
    expect(screen.getAllByLabelText("Loading")).toHaveLength(2);
  });
});
