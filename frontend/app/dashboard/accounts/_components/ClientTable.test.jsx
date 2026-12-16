import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ClientTable from "./ClientTable";

const LABELS = {
  "area.singular": "Area", "branch.singular": "HQ", "rep.plural": "MRs",
};
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => LABELS[key] }),
}));

const FIELDS = [
  { fieldKey: "speciality" }, { fieldKey: "beds" }, { fieldKey: "clinic" }, { fieldKey: "x" },
];
const TAGGED = {
  id: 1,
  name: "Dr. Shinde",
  extraFields: {
    speciality: "General Physician", beds: 4, clinic: "Shinde Clinic", x: "Hidden",
  },
  categoryName: "A",
  categoryColor: "purple",
  areaName: "Kothrud",
  branchName: "Pune",
  assignedUsers: [{ userId: 5, displayName: "Ravi Kumar" }],
  phoneNumber: "98200 00000",
  latitude: 18.5,
  longitude: 73.8,
};
const BARE = {
  id: 2,
  name: "Dr. Patil",
  extraFields: { speciality: "  " },
  categoryName: null,
  areaName: null,
  branchName: null,
  assignedUsers: [],
  phoneNumber: "",
  latitude: null,
  longitude: null,
};

function renderTable(canManage = true) {
  const handlers = {
    onView: jest.fn(), onEdit: jest.fn(), onAssign: jest.fn(), onDelete: jest.fn(),
  };
  render(
    <ClientTable
      items={[TAGGED, BARE]}
      singular="Doctor"
      fields={FIELDS}
      canManage={canManage}
      handlers={handlers}
    />,
  );
  return handlers;
}

const rowOf = (name) => within(screen.getByText(name).closest("tr"));

describe("ClientTable", () => {
  it("shows each client's category, place, reps, phone and geo-tag", () => {
    // Arrange / Act
    renderTable();

    // Assert
    expect(screen.getByRole("columnheader", { name: "Doctor" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Area · HQ" })).toBeInTheDocument();
    const shinde = rowOf("Dr. Shinde");
    expect(shinde.getByText("General Physician · Shinde Clinic")).toBeInTheDocument();
    expect(shinde.getByText("A")).toHaveClass("wk-cat--purple");
    expect(shinde.getByText("Kothrud · Pune")).toBeInTheDocument();
    expect(shinde.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(shinde.getByText("Tagged")).toBeInTheDocument();
    const patil = rowOf("Dr. Patil");
    expect(patil.getAllByText("—")).toHaveLength(3);
    expect(patil.getByText("No rep")).toBeInTheDocument();
    expect(patil.getByText("Not tagged")).toBeInTheDocument();
  });

  it("shows the type's name under a client with no field values, and a tinted icon tile", () => {
    // Arrange / Act
    renderTable();

    // Assert
    const patil = rowOf("Dr. Patil");
    expect(patil.getByText("Doctor")).toHaveClass("wk-person-meta");
    expect(rowOf("Dr. Shinde").getByText("A")).toHaveClass("wk-class-pill");
    const tile = screen.getByText("Dr. Patil").closest("td").querySelector(".wk-tile");
    expect(tile).toHaveClass("wk-tile--acc");
    expect(tile).toHaveAttribute("aria-hidden", "true");
  });

  it("passes the row's client to the action handlers", async () => {
    // Arrange
    const handlers = renderTable();
    const user = userEvent.setup();

    // Act
    await user.click(rowOf("Dr. Patil").getByRole("button", { name: "Edit" }));
    await user.click(rowOf("Dr. Shinde").getByRole("button", { name: "Assign MRs" }));

    // Assert
    expect(handlers.onEdit).toHaveBeenCalledWith(BARE);
    expect(handlers.onAssign).toHaveBeenCalledWith(TAGGED);
  });

  it("offers only View to someone who cannot manage clients", () => {
    // Arrange / Act
    renderTable(false);

    // Assert
    expect(rowOf("Dr. Shinde").getAllByRole("button").map((b) => b.getAttribute("aria-label")))
      .toEqual(["View"]);
  });
});
