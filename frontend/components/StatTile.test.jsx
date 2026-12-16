import { render, screen } from "@testing-library/react";
import StatTile from "./StatTile";

describe("StatTile", () => {
  it("shows the label, icon tile, value and total, with extra lines below", () => {
    // Arrange / Act
    const { container } = render(
      <StatTile icon="task_alt" label="Completed" value={7} total={9}>
        <span>Meter here</span>
      </StatTile>,
    );

    // Assert
    const card = screen.getByText("Completed").parentElement;
    expect(card).toHaveClass("wk-card", "wk-stat");
    expect(card).toHaveTextContent("7/ 9");
    expect(container.querySelector(".wk-tile--acc svg")).toBeInTheDocument();
    expect(screen.getByText("Meter here")).toBeInTheDocument();
  });

  it("tints the value and tile for a warning tone and shows a change pill and note", () => {
    // Arrange / Act
    const { container } = render(
      <StatTile
        icon="error"
        label="Need attention"
        value={4}
        tone="danger"
        delta={{ value: "2", dir: "up", label: "2 more than last week" }}
        note="companies"
      />,
    );

    // Assert
    expect(screen.getByText("4")).toHaveClass("wk-stat-value--danger");
    expect(container.querySelector(".wk-tile--rd")).toBeInTheDocument();
    const pill = screen.getByText("2 more than last week").closest(".wk-delta");
    expect(pill).toHaveClass("wk-delta--up");
    expect(screen.getByText("2")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("companies")).toHaveClass("wk-stat-note");
  });
});
