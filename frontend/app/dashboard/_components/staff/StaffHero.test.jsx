import { render, screen, within } from "@testing-library/react";
import StaffHero from "./StaffHero";
import { summarize } from "../dashboardStats";

const NOW = new Date(2026, 11, 16, 13, 48);
const at = (h, m = 0) => new Date(2026, 11, 16, h, m).toISOString();

const ITEMS = [
  { status: "Completed", completedAtUtc: at(9, 30) },
  { status: "Completed", completedAtUtc: at(13, 5) },
  { status: "InProgress" },
  { status: "Pending" },
  { status: "Cancelled" },
];

function renderHero(items = ITEMS) {
  return render(
    <StaffHero
      label="Team visits"
      stats={summarize(items)}
      items={items}
      people={3}
      plural="visits"
      now={NOW}
    />,
  );
}

describe("StaffHero", () => {
  it("shows today's done of planned with the completion pill", () => {
    // Arrange / Act
    renderHero();

    // Assert
    const hero = screen.getByRole("region", { name: "Team visits today" });
    expect(hero).toHaveTextContent("2of 4 planned50%");
    expect(hero).toHaveTextContent("3 people have visits today · 2 still to do");
  });

  it("measures the plan against the working day", () => {
    // Arrange / Act
    renderHero();

    // Assert
    const goal = screen.getByRole("img", {
      name: "50% done; 48% of the working day has passed",
    });
    expect(goal.querySelector(".wk-goal-mark")).toHaveStyle({ left: "48%" });
    expect(screen.getByText("Expected by now").closest("span")).toHaveTextContent("48%");
    expect(screen.getByText("9:00–19:00")).toBeInTheDocument();
  });

  it("draws completions per hour up to now, striping the current hour", () => {
    // Arrange / Act
    renderHero();

    // Assert
    const bars = screen.getByRole("group", { name: "visits completed per hour" });
    const columns = bars.querySelectorAll(".wk-hbar");
    expect(columns).toHaveLength(5);
    expect(columns[0]).toHaveTextContent("19 9 am");
    expect(within(columns[0]).getByText("9")).toHaveAttribute("aria-hidden", "true");
    expect(columns[4]).toHaveClass("wk-hbar--now");
    expect(within(columns[4]).getByText("(now)", { exact: false })).toHaveClass("wk-sr");
  });

  it("leaves the bars out before the day starts", () => {
    // Arrange / Act
    render(
      <StaffHero
        label="Visits done"
        stats={summarize([])}
        items={[]}
        people={0}
        plural="visits"
        now={new Date(2026, 11, 16, 7, 0)}
      />,
    );

    // Assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Visits done today" }))
      .toHaveTextContent("0of 0 planned0%");
  });
});
