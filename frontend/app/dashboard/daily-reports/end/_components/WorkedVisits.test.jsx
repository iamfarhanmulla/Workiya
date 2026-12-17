import { render, screen } from "@testing-library/react";
import { workDay } from "@/test-utils/workDayFixtures";
import WorkedVisits from "./WorkedVisits";

describe("WorkedVisits", () => {
  it("counts a running day up to now with planned and extra visits", () => {
    // Arrange
    const now = new Date("2026-12-17T07:00:00Z");

    // Act
    render(<WorkedVisits day={workDay()} labels={{ activities: "Visits" }} now={now} />);

    // Assert
    expect(screen.getByText("3h 18m")).toBeInTheDocument();
    expect(screen.getByText(/– now/)).toBeInTheDocument();
    expect(screen.getByText("5 of 9 planned · 2 extra")).toBeInTheDocument();
  });
});
