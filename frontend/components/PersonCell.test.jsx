import { render, screen } from "@testing-library/react";
import PersonCell, { ActiveState, personTone } from "./PersonCell";

const avatarOf = (container) => container.querySelector(".wk-avatar");

describe("personTone", () => {
  it("gives the same name the same tone every time", () => {
    // Arrange / Act
    const first = personTone("Priya Deshmukh");
    const again = personTone("Priya Deshmukh");

    // Assert
    expect(first).toBe(again);
    expect(["", "amber", "blue", "teal", "rose", "slate"]).toContain(first);
    expect(personTone(undefined)).toBe("");
  });
});

describe("PersonCell", () => {
  it("shows the name, the second line and the initials, hidden from screen readers", () => {
    // Arrange / Act
    const { container } = render(<PersonCell name="Priya Deshmukh" sub="priya@example.com" />);

    // Assert
    expect(screen.getByText("Priya Deshmukh")).toBeInTheDocument();
    expect(screen.getByText("priya@example.com")).toBeInTheDocument();
    expect(avatarOf(container)).toHaveAttribute("aria-hidden", "true");
    expect(avatarOf(container)).toHaveTextContent("PD");
  });

  it("uses a given tone and a square shape", () => {
    // Arrange / Act
    const { container } = render(<PersonCell name="Globex" tone="blue" square />);

    // Assert
    expect(avatarOf(container)).toHaveClass("wk-avatar", "wk-avatar--blue", "wk-avatar--square");
  });

  it("paints a company badge colour with white initials and no tone class", () => {
    // Arrange / Act
    const { container } = render(<PersonCell name="Globex Foods" color="#4E63C9" square />);

    // Assert
    expect(avatarOf(container).className).toBe("wk-avatar wk-avatar--square");
    expect(avatarOf(container)).toHaveStyle({ background: "#4E63C9", color: "#fff" });
  });
});

describe("ActiveState", () => {
  it("says Active or Inactive in words", () => {
    // Arrange / Act
    const { rerender } = render(<ActiveState isActive />);
    const active = screen.getByText("Active");
    const activeClass = active.className;
    rerender(<ActiveState isActive={false} />);

    // Assert
    expect(activeClass).toBe("wk-state wk-state--active");
    expect(screen.getByText("Inactive")).toHaveClass("wk-state");
  });
});
