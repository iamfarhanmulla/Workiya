import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AreaTable, BranchTable } from "./TerritoryTables";

const LABELS = {
  "branch.singular": "HQ",
  "branch.plural": "HQs",
  "area.singular": "Area",
  "area.plural": "Areas",
  "account.plural": "Clients",
};
const t = (key) => LABELS[key];

const BRANCHES = [
  {
    id: 1, name: "Pune", areaCount: 3, peopleCount: 2, clientCount: 12500,
  },
  {
    id: 2, name: "Nashik", areaCount: 1, peopleCount: 0, clientCount: null,
  },
];
const AREA = {
  id: 7,
  name: "Kothrud",
  areaType: "DAY_TRIP",
  distanceKm: 18,
  clientCount: 40,
  people: [{ id: 3, name: "Ravi" }, { id: 4, name: "Kiran" }],
};

describe("BranchTable", () => {
  it("shows a loading state, then an empty state", () => {
    // Arrange
    const props = { selectedId: null, onSelect: jest.fn(), t };

    // Act
    const { rerender } = render(<BranchTable {...props} branches={[]} loading />);
    const loading = screen.getByLabelText("Loading");
    rerender(<BranchTable {...props} branches={[]} loading={false} />);

    // Assert
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("No hqs yet")).toBeInTheDocument();
    expect(screen.getByText(/import your clients/)).toBeInTheDocument();
  });

  it("lists the HQs, marks the chosen one and an empty HQ, and selects on click", async () => {
    // Arrange
    const onSelect = jest.fn();
    const user = userEvent.setup();
    render(
      <BranchTable branches={BRANCHES} loading={false} selectedId={1} onSelect={onSelect} t={t} />,
    );

    // Act
    await user.click(screen.getByRole("button", { name: "Nashik" }));

    // Assert
    const [pune, nashik] = screen.getAllByRole("row").slice(1);
    expect(pune).toHaveClass("is-selected");
    expect(within(pune).getByText("12,500")).toBeInTheDocument();
    expect(within(nashik).getAllByText("0")[0]).toHaveClass("wk-warn-text");
    expect(onSelect).toHaveBeenCalledWith(2);
  });
});

describe("AreaTable", () => {
  it("shows a loading state, then an empty state", () => {
    // Arrange
    const props = { onEdit: jest.fn(), onDelete: jest.fn(), t };

    // Act
    const { rerender } = render(<AreaTable {...props} areas={[]} loading />);
    const loading = screen.getByLabelText("Loading");
    rerender(<AreaTable {...props} areas={[]} loading={false} />);

    // Assert
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("No areas yet")).toBeInTheDocument();
  });

  it("lists areas with type, distance and who covers them, with edit and delete", async () => {
    // Arrange
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const user = userEvent.setup();
    const empty = {
      ...AREA, id: 8, name: "Baner", areaType: "OVERNIGHT", distanceKm: null, people: [],
    };
    render(
      <AreaTable
        areas={[AREA, empty]}
        loading={false}
        onEdit={onEdit}
        onDelete={onDelete}
        t={t}
      />,
    );

    // Act
    await user.click(screen.getByRole("button", { name: "Edit Kothrud" }));
    await user.click(screen.getByRole("button", { name: "Delete Baner" }));

    // Assert
    expect(screen.getByText("Ex-HQ")).toBeInTheDocument();
    expect(screen.getByText("Out-station")).toBeInTheDocument();
    expect(screen.getByText("Ravi, Kiran")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("No one yet")).toBeInTheDocument();
    expect(onEdit).toHaveBeenCalledWith(AREA);
    expect(onDelete).toHaveBeenCalledWith(empty);
  });
});
