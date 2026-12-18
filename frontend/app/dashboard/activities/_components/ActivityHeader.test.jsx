import { render, screen } from "@testing-library/react";
import ActivityHeader from "./ActivityHeader";

let mockModules = [];
jest.mock("@/hooks/useHasModule", () => ({
  useHasModule: () => (key) => key === "VISIT_PLANS",
}));
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: () => ({ modules: mockModules }),
}));
jest.mock("@/hooks/useCan", () => ({ useCan: () => () => true }));
jest.mock("./GeneratePlanModal", () => function GeneratePlanModal() {
  return null;
});

const LABELS = {
  account: "Client", activity: "Visit", activities: "Visits",
};

function renderHeader() {
  return render(
    <ActivityHeader
      labels={LABELS}
      activities={[]}
      total={0}
      isStaff
      onAdd={jest.fn()}
      plan={{ user: null, notify: jest.fn(), reload: jest.fn() }}
    />,
  );
}

describe("ActivityHeader", () => {
  it("offers Generate plan with the Visit plans module", () => {
    // Arrange
    mockModules = ["VISIT_PLANS"];

    // Act
    renderHeader();

    // Assert
    expect(screen.getByRole("button", { name: "Generate plan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Visit" })).toBeInTheDocument();
  });

  it("hides Generate plan when the company plans visits through monthly plans", () => {
    // Arrange
    mockModules = ["VISIT_PLANS", "TOUR_PROGRAMS"];

    // Act
    renderHeader();

    // Assert
    expect(screen.queryByRole("button", { name: "Generate plan" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Visit" })).toBeInTheDocument();
  });
});
