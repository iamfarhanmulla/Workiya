import { render, screen, within } from "@testing-library/react";
import { CoverageKpis, TrendBars } from "./ReportCharts";

const TOTALS = {
  target: 1200,
  scheduled: 1200,
  completed: 900,
  missed: 40,
  open: 260,
  coveragePercent: 75,
  approvalPercent: 67,
};
const TREND = [
  { weekStart: "2026-11-02", completed: 6, missed: 2 },
  { weekStart: "2026-11-09", completed: 3, missed: 0 },
];

describe("CoverageKpis", () => {
  it("shows the month's numbers with notes and the weekly bars", () => {
    // Act
    const { container } = render(<CoverageKpis totals={TOTALS} trend={TREND} />);

    // Assert
    expect(screen.getByText("1,200")).toBeInTheDocument();
    expect(screen.getByText("260 still open")).toBeInTheDocument();
    expect(screen.getByText("40")).toHaveClass("wk-stat-value--danger");
    expect(screen.getByText("Approved 67%")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Coverage 75%" })).toBeInTheDocument();
    expect(container.querySelectorAll(".wk-minibars")).toHaveLength(2);
  });

  it("does not colour missed when nothing was missed", () => {
    // Act
    render(<CoverageKpis totals={{ ...TOTALS, missed: 0, approvalPercent: null }} />);

    // Assert
    expect(screen.getByText("0")).not.toHaveClass("wk-stat-value--danger");
    expect(screen.getByText("Approved —")).toBeInTheDocument();
  });
});

describe("TrendBars", () => {
  it("summarises the weeks and offers the numbers as a table", () => {
    // Act
    render(<TrendBars weeks={TREND} noun="calls" />);

    // Assert
    expect(screen.getByRole("img", { name: "Completed and missed calls per week" }))
      .toBeInTheDocument();
    expect(screen.getByText("This week").nextSibling).toHaveTextContent("3");
    expect(screen.getByText("2 weeks").nextSibling).toHaveTextContent("9");
    expect(screen.getByText("Best week").nextSibling).toHaveTextContent("02 Nov");
    const table = within(screen.getByRole("table", { name: /per week/ }));
    expect(table.getAllByRole("row")).toHaveLength(3);
    expect(table.getByRole("rowheader", { name: "09 Nov" })).toBeInTheDocument();
  });
});
