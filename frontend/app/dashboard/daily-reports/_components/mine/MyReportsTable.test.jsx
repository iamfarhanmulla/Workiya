import { render, screen, within } from "@testing-library/react";
import { MEETING, workDay } from "@/test-utils/workDayFixtures";
import MyReportsTable from "./MyReportsTable";

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe("MyReportsTable", () => {
  it("shows a day without a plan by its visit count only", () => {
    // Arrange
    const day = workDay({
      dayType: MEETING,
      visits: {
        done: 0, planned: 0, plannedDone: 0, extra: 0, missed: 0, byType: [],
      },
    });

    // Act
    const labels = { plural: "Daily reports", activities: "Visits" };
    render(<MyReportsTable items={[day]} labels={labels} />);

    // Assert
    const table = screen.getByRole("table", { name: "My daily reports" });
    const row = within(table).getAllByRole("row")[1];
    expect(row.cells[1]).toHaveTextContent("Meeting");
    expect(row.cells[4]).toHaveTextContent(/^0$/);
    expect(screen.getByRole("columnheader", { name: "Visits" })).toBeInTheDocument();
  });
});
