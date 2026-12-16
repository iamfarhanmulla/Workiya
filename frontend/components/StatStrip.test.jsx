import { render, screen } from "@testing-library/react";
import StatStrip from "./StatStrip";

describe("StatStrip", () => {
  it("shows each number with its label, icon tile and note", () => {
    // Arrange / Act
    const { container } = render(
      <StatStrip
        label="Company totals"
        items={[
          {
            label: "Companies", value: 1300, icon: "domain", note: "+2", noteTone: "up",
          },
          { label: "Inactive", value: "1", tone: "rd" },
        ]}
      />,
    );

    // Assert
    expect(screen.getByRole("region", { name: "Company totals" })).toBeInTheDocument();
    expect(screen.getByText("1,300")).toBeInTheDocument();
    expect(screen.getByText("+2")).toHaveClass("wk-strip-note--up");
    expect(screen.getByText("Inactive")).toBeInTheDocument();
    expect(container.querySelectorAll(".wk-tile")).toHaveLength(1);
  });
});
