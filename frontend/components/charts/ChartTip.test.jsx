import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChartTip, { boxClass, markClass, tipText } from "./ChartTip";
import useChartTip, { sideOf } from "./useChartTip";

const TIPS = {
  a: { title: "Mon", rows: [{ value: "4", label: "visits", color: "red" }], note: "best day" },
  b: { title: "Tue", rows: [{ value: "2", label: "visits" }] },
};

// A tiny chart: two marks (a focusable, b hover only) sharing one tooltip.
function Demo() {
  const { setBox, ...chart } = useChartTip();
  return (
    <div className={boxClass("demo", chart.active)} ref={setBox} data-testid="box">
      <button
        type="button"
        className={markClass("bar", "a", chart.active)}
        {...chart.mark("a", TIPS.a, { focusable: true })}
      >
        A
      </button>
      <span className={markClass("bar", "b", chart.active)} {...chart.mark("b", TIPS.b)}>B</span>
      <ChartTip tip={chart.tip} />
    </div>
  );
}

describe("ChartTip helpers", () => {
  it("hangs the tooltip inward near a card's sides", () => {
    // Arrange
    const left = 0;
    const right = 600;

    // Act
    const sides = [sideOf(20, left, right), sideOf(300, left, right), sideOf(590, left, right)];

    // Assert
    expect(sides).toEqual(["start", "middle", "end"]);
  });

  it("puts a tooltip's words into one sentence for a mark's label", () => {
    // Act
    const text = tipText(TIPS.a);

    // Assert
    expect(text).toBe("Mon: 4 visits. best day");
  });

  it("marks the active mark and the box that holds it", () => {
    // Act
    const classes = [markClass("bar", "a", "a"), markClass("bar", "b", "a"), boxClass("x", null)];

    // Assert
    expect(classes).toEqual(["bar wk-tip-mark is-active", "bar wk-tip-mark", "x wk-tipbox"]);
  });
});

describe("useChartTip", () => {
  it("shows a mark's tooltip while it is hovered and lifts that mark", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Demo />);

    // Act
    await user.hover(screen.getByText("B"));

    // Assert
    expect(screen.getByText("Tue")).toBeInTheDocument();
    expect(screen.getByText("B")).toHaveClass("is-active");
    expect(screen.getByText("A")).not.toHaveClass("is-active");
    expect(screen.getByTestId("box")).toHaveClass("has-active");
  });

  it("hides the tooltip when the pointer leaves", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Demo />);
    await user.hover(screen.getByText("B"));

    // Act
    await user.unhover(screen.getByText("B"));

    // Assert
    expect(screen.queryByText("Tue")).not.toBeInTheDocument();
    expect(screen.getByTestId("box")).not.toHaveClass("has-active");
  });

  it("shows the tooltip on keyboard focus for focusable marks", () => {
    // Arrange
    render(<Demo />);

    // Act
    fireEvent.focus(screen.getByText("A"));

    // Assert
    expect(screen.getByText("best day")).toBeInTheDocument();
    expect(screen.getByText("A")).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("B")).not.toHaveAttribute("tabindex");
  });

  it("keeps the tooltip out of the accessibility tree", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Demo />);

    // Act
    await user.hover(screen.getByText("A"));

    // Assert
    expect(screen.getByText("Mon").closest(".wk-tip")).toHaveAttribute("aria-hidden", "true");
  });
});
