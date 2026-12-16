import { render } from "@testing-library/react";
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
});
