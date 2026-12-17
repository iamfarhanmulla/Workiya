import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MiniBars, Sparkline, barHeights, sparkPoints,
} from "./Bars";

describe("Bars", () => {
  it("scales bar heights to the largest value with a visible minimum", () => {
    // Arrange / Act / Assert
    expect(barHeights([0, 5, 10])).toEqual([6, 50, 100]);
    expect(barHeights([0, 0])).toEqual([6, 6]);
  });

  it("draws mini bars, hidden from screen readers", () => {
    // Arrange / Act
    const { container } = render(<MiniBars values={[1, 2, 4]} tone="orange" />);

    // Assert
    const bars = container.querySelector(".wk-minibars");
    expect(bars).toHaveClass("wk-minibars--orange");
    expect(bars).toHaveAttribute("aria-hidden", "true");
    expect(bars.querySelectorAll("i")).toHaveLength(3);
    expect(bars.querySelectorAll("i")[2]).toHaveStyle({ height: "100%" });
  });

  it("draws nothing for empty data", () => {
    // Arrange / Act
    const { container } = render(<><MiniBars values={[]} /><Sparkline values={[3]} /></>);

    // Assert
    expect(container).toBeEmptyDOMElement();
  });

  it("plots a sparkline with the highest value at the top", () => {
    // Arrange / Act
    const points = sparkPoints([0, 10]);
    const { container } = render(<Sparkline values={[0, 10, 5]} tone="dark" />);

    // Assert
    expect(points).toBe("0.0,46.0 200.0,6.0");
    expect(container.querySelector("svg")).toHaveClass("wk-spark--dark");
    expect(container.querySelector("polyline")).toHaveAttribute("points", sparkPoints([0, 10, 5]));
    expect(sparkPoints([])).toBe("");
  });

  it("shows a bar's tooltip on hover when tips are given", async () => {
    // Arrange
    const user = userEvent.setup();
    const tips = [
      { title: "Week of 1 Dec", rows: [{ value: "3", label: "completed" }] },
      { title: "Week of 8 Dec", rows: [{ value: "5", label: "completed" }] },
    ];
    const { container } = render(<MiniBars values={[3, 5]} tips={tips} />);

    // Act
    await user.hover(container.querySelectorAll(".wk-minibars--tips > span")[1]);

    // Assert
    expect(screen.getByText("Week of 8 Dec")).toBeInTheDocument();
    expect(container.querySelector(".wk-minibars")).toHaveClass("has-active");
  });
});
