import { render, screen, within } from "@testing-library/react";
import MarkLegend from "./MarkLegend";

describe("MarkLegend", () => {
  it("explains each mark and the late dot", () => {
    // Arrange / Act
    render(<MarkLegend />);

    // Assert
    const items = within(screen.getByRole("list", { name: "Legend" })).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      "PPresent", "½Half day", "LLeave", "HHoliday", "AAbsent / no report", "Late start",
    ]);
  });
});
