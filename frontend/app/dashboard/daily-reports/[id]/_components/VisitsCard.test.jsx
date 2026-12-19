import { render, screen } from "@testing-library/react";
import VisitsCard from "./VisitsCard";

const visit = (id, name, extra = {}) => ({
  activityId: id,
  submissionId: id,
  client: { name },
  done: true,
  time: "2026-12-18T05:00:00Z",
  planned: false,
  ...extra,
});

describe("VisitsCard client tags", () => {
  it("tags visits to clients waiting for approval or rejected", () => {
    // Arrange
    const day = {
      plan: null,
      visitList: [
        visit(1, "Pallavi Shenoy", { clientPending: true }),
        visit(2, "K. Raghu", { clientRejected: true }),
        visit(3, "Ramesh Iyer"),
      ],
    };

    // Act
    render(<VisitsCard day={day} planWord="Plan" />);

    // Assert
    expect(screen.getByText("New client")).toBeInTheDocument();
    expect(screen.getByText("Rejected client")).toBeInTheDocument();
    expect(screen.getAllByText(/client$/)).toHaveLength(2);
  });
});
