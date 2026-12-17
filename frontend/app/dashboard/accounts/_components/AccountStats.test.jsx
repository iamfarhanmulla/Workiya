import { render, screen, within } from "@testing-library/react";
import AccountStats, { TypeStats } from "./AccountStats";

const TYPES = [
  { id: 1, plural: "Doctors", icon: "stethoscope" },
  { id: 2, plural: "Chemists" },
  { id: 3, plural: "Stockists" },
  { id: 4, plural: "Hospitals" },
];

const cell = (strip, label) => within(strip).getByText(label).closest(".wk-strip-item");

describe("TypeStats", () => {
  it("shows the total of every type, then the first three types", () => {
    // Arrange
    const counts = {
      1: 1200, 2: 30, 4: 5, null: 2,
    };

    // Act
    render(<TypeStats types={TYPES} counts={counts} plural="Clients" />);

    // Assert
    const strip = screen.getByRole("region", { name: "Clients summary" });
    expect(cell(strip, "All clients")).toHaveTextContent("1,237");
    expect(cell(strip, "Doctors")).toHaveTextContent("1,200");
    expect(cell(strip, "Stockists")).toHaveTextContent("0");
    expect(within(strip).queryByText("Hospitals")).not.toBeInTheDocument();
  });
});

describe("AccountStats", () => {
  it("counts the shown page and says so, with the server total first", () => {
    // Arrange
    const items = [
      {
        id: 1, isActive: true, city: "Pune", assignedUsers: [{ userId: 2 }],
      },
      {
        id: 2, isActive: false, city: "Pune", assignedUsers: [],
      },
      { id: 3, isActive: true, city: "" },
    ];

    // Act
    render(<AccountStats items={items} total={40} plural="Accounts" />);

    // Assert
    const strip = screen.getByRole("region", { name: "Accounts summary" });
    expect(cell(strip, "Total Accounts")).toHaveTextContent("40matching the filters");
    expect(cell(strip, "Active Accounts")).toHaveTextContent("2on this page");
    expect(cell(strip, "Unassigned")).toHaveTextContent("2no rep, on this page");
    expect(cell(strip, "Cities covered")).toHaveTextContent("1on this page");
    expect(within(cell(strip, "Unassigned")).getByText("no rep, on this page"))
      .toHaveClass("wk-strip-note--down");
  });
});
