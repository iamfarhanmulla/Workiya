import { render, screen, within } from "@testing-library/react";
import FieldTimeline, { TIMELINE_PEOPLE, TimelineLegend } from "./FieldTimeline";

const NOW = new Date(2026, 11, 16, 14, 0);
const at = (h, m = 0) => new Date(2026, 11, 16, h, m).toISOString();
const WORDS = { singular: "visit", plural: "visits" };

function visit(id, status, [assignedTo, assignedToName], due, done) {
  return {
    id,
    status,
    assignedTo,
    assignedToName,
    accountName: `Client ${id}`,
    dueAtUtc: due,
    completedAtUtc: done,
  };
}

describe("FieldTimeline", () => {
  it("draws a block per status and half hour on each person's line", () => {
    // Arrange
    const items = [
      visit(1, "Completed", [7, "Priya"], at(18), at(10)),
      visit(2, "Pending", [7, "Priya"], at(18)),
      visit(3, "Pending", [7, "Priya"], at(18)),
      visit(4, "Missed", [8, "Amit"], at(18)),
    ];

    // Act
    render(<FieldTimeline items={items} words={WORDS} now={NOW} />);

    // Assert
    const priya = screen.getByRole("list", { name: "Priya's day" });
    const blocks = within(priya).getAllByRole("listitem");
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toHaveClass("wk-sd-blk--completed");
    expect(blocks[0]).toHaveStyle({ left: "10%", width: "5%" });
    expect(blocks[1]).toHaveTextContent(/^×2/);
    expect(blocks[0].querySelector("svg")).toBeInTheDocument();
    expect(within(blocks[1]).getByText(/^Client 2, Client 3: Pending/)).toHaveClass("wk-sr");
    expect(screen.getByText("3 visits")).toBeInTheDocument();
    expect(screen.getByText("1 visit")).toBeInTheDocument();
  });

  it("marks the current time and lists the hours of the working day", () => {
    // Arrange
    const items = [visit(1, "Pending", [7, "Priya"], at(12))];

    // Act
    const { container } = render(<FieldTimeline items={items} words={WORDS} now={NOW} />);

    // Assert
    const line = container.querySelector(".wk-sd-now");
    expect(line.style.getPropertyValue("--wk-sd-at")).toBe("0.5");
    expect(line).toHaveTextContent(/^Now /);
    const hours = container.querySelectorAll(".wk-sd-gh span");
    expect(hours).toHaveLength(11);
    expect(hours[1]).toHaveTextContent("9 am");
  });

  it("caps the people shown and says the table has everyone", () => {
    // Arrange
    const items = Array.from({ length: TIMELINE_PEOPLE + 2 }, (_, i) => (
      visit(i + 1, "Pending", [i + 1, `Person ${String(i).padStart(2, "0")}`], at(12))
    ));

    // Act
    render(<FieldTimeline items={items} words={WORDS} now={NOW} />);

    // Assert
    expect(screen.getAllByRole("list", { name: /'s day$/ })).toHaveLength(TIMELINE_PEOPLE);
    const note = `Showing ${TIMELINE_PEOPLE} of ${TIMELINE_PEOPLE + 2} people; `
      + "the table below lists everyone.";
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it("names every status in the key", () => {
    // Arrange / Act
    render(<TimelineLegend />);

    // Assert
    const key = screen.getByRole("list", { name: "Key" });
    expect(within(key).getAllByRole("listitem").map((li) => li.textContent))
      .toEqual(["Completed", "In progress", "Pending", "Missed"]);
  });
});
