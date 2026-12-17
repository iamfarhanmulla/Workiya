import { render, screen } from "@testing-library/react";
import ProgressRing from "./ProgressRing";

describe("ProgressRing", () => {
  it("shows done of total with a spoken label", () => {
    // Arrange / Act
    render(<ProgressRing done={5} total={9} label="5 of 9 planned done" />);

    // Assert
    expect(screen.getByRole("img", { name: "5 of 9 planned done" })).toHaveTextContent("5/9");
  });
});
