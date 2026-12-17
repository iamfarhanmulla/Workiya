import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import HeroCard from "./HeroCard";

describe("HeroCard", () => {
  it("shows the headline number, change, comparison, goal and weekly bars", () => {
    // Arrange / Act
    const { container } = render(
      <HeroCard
        label="People active"
        period="December to date"
        value={412}
        unit="of 486"
        delta={{ value: "9.4%", dir: "up" }}
        compare="vs. 377 last month"
        goal={{
          label: "Q4 goal 450", pct: 92, marker: 78, right: "92% reached", footLeft: "Avg 388",
        }}
        bars={[{ label: "W50", value: 389 }, { label: "W51", value: 1412 }]}
      />,
    );

    // Assert
    expect(screen.getByRole("heading", { name: "People active · December to date" }))
      .toBeInTheDocument();
    expect(screen.getByText("412")).toBeInTheDocument();
    expect(screen.getByText("9.4%")).toBeInTheDocument();
    expect(screen.getByText("vs. 377 last month")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "92% of the goal reached" })).toBeInTheDocument();
    expect(container.querySelector(".wk-goal-mark")).toHaveStyle({ left: "78%" });
    expect(screen.getByText("1,412").closest(".wk-hbar")).toHaveClass("wk-hbar--now");
    expect(screen.getByText("389").closest(".wk-hbar")).not.toHaveClass("wk-hbar--now");
  });

  it("keeps the goal inside 0-100% and leaves out what is not given", () => {
    // Arrange / Act
    const { container } = render(
      <HeroCard
        label="Visits"
        value="2,140"
        delta={{ value: "1%", dir: "down" }}
        goal={{ label: "Goal", pct: 140 }}
      />,
    );

    // Assert
    expect(container.querySelector(".wk-goal-fill")).toHaveStyle({ width: "100%" });
    expect(container.querySelector(".wk-hero-delta--down")).toBeInTheDocument();
    expect(container.querySelector(".wk-hbars")).not.toBeInTheDocument();
    expect(container.querySelector(".wk-goal-mark")).not.toBeInTheDocument();
  });

  it("shows a bar's value and unit in a tooltip on hover", async () => {
    // Arrange
    const user = userEvent.setup();
    const bars = [{ label: "W50", value: 1200 }, { label: "W51", value: 1500 }];
    const { container } = render(
      <HeroCard label="Visits" value={2700} bars={bars} barsUnit="visits completed" />,
    );

    // Act
    await user.hover(container.querySelectorAll(".wk-hbar")[0]);

    // Assert
    expect(screen.getByText("visits completed")).toBeInTheDocument();
    expect(container.querySelectorAll(".wk-hbar")[0]).toHaveClass("is-active");
  });
});
