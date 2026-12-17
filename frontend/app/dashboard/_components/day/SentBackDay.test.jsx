import { render, screen } from "@testing-library/react";
import { workDay } from "@/test-utils/workDayFixtures";
import SentBackDay from "./SentBackDay";

describe("SentBackDay", () => {
  it("names the day and offers to fix it even without a note", () => {
    // Arrange
    const day = workDay({ status: "SENT_BACK", reviewNote: null });

    // Act
    render(<SentBackDay day={day} words={{ singular: "DCR" }} />);

    // Assert
    expect(screen.getByText(/DCR for .* was sent back/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Fix and send again/ })).toBeInTheDocument();
  });
});
