import { render, screen } from "@testing-library/react";
import DayDetail from "./DayDetail";

const WORDS = { singular: "DCR" };

describe("DayDetail", () => {
  it("marks a late start and links to the report", () => {
    // Arrange
    const cell = { date: "2026-12-09", future: false, weekOff: false };
    const mark = {
      date: "2026-12-09",
      mark: "HALF",
      late: true,
      dayId: 33,
      startedAt: "2026-12-09T05:30:00Z",
      endedAt: "2026-12-09T10:30:00Z",
      workedMinutes: 300,
      dayType: "Office work",
      status: null,
    };

    // Act
    render(<DayDetail cell={cell} mark={mark} words={WORDS} />);

    // Assert
    expect(screen.getByText("Half day")).toBeInTheDocument();
    expect(screen.getByText(/5h 00m · Office work/)).toBeInTheDocument();
    expect(screen.getByText(/Late start/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open DCR/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/33");
  });

  it.each([
    [{ future: true, weekOff: false }, "Still to come."],
    [{ future: false, weekOff: true }, "Week off."],
  ])("explains an empty day %j", (flags, text) => {
    // Arrange
    const cell = { date: "2026-12-20", ...flags };

    // Act
    render(<DayDetail cell={cell} mark={null} words={WORDS} />);

    // Assert
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
