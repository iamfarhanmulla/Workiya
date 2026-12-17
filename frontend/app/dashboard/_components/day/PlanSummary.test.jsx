import { render, screen } from "@testing-library/react";
import PlanSummary from "./PlanSummary";

const LABELS = { activity: "Call", activities: "Calls" };

describe("PlanSummary", () => {
  it("shows the planned count, the areas and the company's type names", () => {
    // Arrange
    const plan = {
      planned: 9, byType: [{ code: "C", plural: "Clinics", count: 6 }], areas: ["North"],
    };

    // Act
    render(<PlanSummary plan={plan} labels={LABELS} />);

    // Assert
    expect(screen.getByText(/planned in North/)).toHaveTextContent("9 Calls planned in North");
    expect(screen.getByText("6 Clinics")).toBeInTheDocument();
  });

  it("says when nothing is planned", () => {
    // Arrange / Act
    render(<PlanSummary plan={{ planned: 0 }} labels={LABELS} />);

    // Assert
    expect(screen.getByText("No calls planned today.")).toBeInTheDocument();
  });
});
