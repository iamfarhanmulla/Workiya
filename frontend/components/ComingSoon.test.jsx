import { render, screen } from "@testing-library/react";
import ComingSoon from "./ComingSoon";

const POINTS = [
  { icon: "event", title: "Weekly totals", text: "Totals for each week." },
  {
    icon: "download", title: "Export", text: "Download to Excel.", tone: "or",
  },
];

describe("ComingSoon", () => {
  it("says the feature is coming and shows a preview card for each planned feature", () => {
    // Arrange / Act
    render(
      <ComingSoon
        title="Reports"
        sub="Coverage over time"
        icon="monitoring"
        points={POINTS}
        link={{ href: "/dashboard", label: "Open the dashboard" }}
      />,
    );

    // Assert
    expect(screen.getByRole("heading", { level: 1, name: "Reports" })).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toHaveClass("wk-pill");
    expect(screen.getByRole("heading", { level: 2, name: "We are building Reports" }))
      .toBeInTheDocument();
    expect(screen.getByText(/no numbers to show/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent))
      .toEqual(["Weekly totalsTotals for each week.", "ExportDownload to Excel."]);
    expect(screen.getByRole("link", { name: "Open the dashboard" }))
      .toHaveAttribute("href", "/dashboard");
  });

  it("gives cards a tone in turn unless one is set", () => {
    // Arrange / Act
    const { container } = render(<ComingSoon title="Leaves" icon="beach_access" points={POINTS} />);

    // Assert
    const tiles = [...container.querySelectorAll(".wk-soon-item .wk-tile")];
    expect(tiles.map((t) => t.className)).toEqual(["wk-tile wk-tile--acc", "wk-tile wk-tile--or"]);
  });

  it("shows crumbs when given and no link when none is given", () => {
    // Arrange / Act
    render(
      <ComingSoon
        title="Leaves"
        icon="beach_access"
        crumbs={[{ label: "Attendance" }, { label: "Leaves" }]}
        points={POINTS}
      />,
    );

    // Assert
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }))
      .toHaveTextContent("AttendanceLeaves");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
