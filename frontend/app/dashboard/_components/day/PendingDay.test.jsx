import { render, screen } from "@testing-library/react";
import { RULES, workDay } from "@/test-utils/workDayFixtures";
import PendingDay from "./PendingDay";

const LABELS = { activity: "Visit", activities: "Visits" };

describe("PendingDay", () => {
  it("names an older day and lists every day waiting to be sent", () => {
    // Arrange
    const pending = [
      workDay({ id: 40, date: "2026-12-15", status: "IN_PROGRESS" }),
      workDay({
        id: 39, date: "2026-12-14", status: "AUTO_CLOSED", locked: true,
      }),
    ];

    // Act
    render(<PendingDay pending={pending} date="2026-12-17" rules={RULES} labels={LABELS} />);

    // Assert
    expect(screen.getByText(/isn't finished/)).not.toHaveTextContent("Yesterday");
    expect(screen.getByText(/Please end it and send the report/)).toBeInTheDocument();
    expect(screen.getByText("Waiting to be sent")).toBeInTheDocument();
    expect(screen.getByText(/locked · ask your manager to unlock it/)).toBeInTheDocument();
    expect(screen.queryByText(/You can start today/)).not.toBeInTheDocument();
  });
});
