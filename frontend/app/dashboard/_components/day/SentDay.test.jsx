import { render, screen } from "@testing-library/react";
import { LEAVE, workDay } from "@/test-utils/workDayFixtures";
import SentDay from "./SentDay";

const LABELS = { activity: "Visit", activities: "Visits" };
const WORDS = { singular: "Daily report", plural: "Daily reports" };

describe("SentDay", () => {
  it("shows a sent leave day without an edit link and links to the report", () => {
    // Arrange
    const day = workDay({
      status: "SUBMITTED", dayType: LEAVE, leaveReason: "Unwell", canEdit: false,
    });

    // Act
    render(<SentDay day={day} reviewer={null} labels={LABELS} words={WORDS} />);

    // Assert
    expect(screen.getByRole("heading", { name: "Daily report sent" })).toBeInTheDocument();
    expect(screen.getByText("Your manager will review it")).toBeInTheDocument();
    expect(screen.getByText("Leave sent")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Edit until/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open daily report/ }))
      .toHaveAttribute("href", "/dashboard/daily-reports/41");
  });
});
