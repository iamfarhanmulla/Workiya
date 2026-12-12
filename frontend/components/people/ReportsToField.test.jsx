import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { getReportsTo } from "@/lib/companySetup";
import ReportsToField from "./ReportsToField";
import { changeOf } from "./PersonCompanyField";

jest.mock("@/lib/companySetup", () => ({ getReportsTo: jest.fn() }));

const ADMIN = { id: 4, name: "Kiran Admin", roleCode: "ADMIN" };
const BOSS = {
  id: 7, name: "Ravi Head", roleCode: "MANAGER", designationName: "Zonal Manager",
};

function Field({ initial = "", ...props }) {
  const [value, setValue] = useState(initial);
  return <ReportsToField id="boss" value={value} onChange={setValue} {...props} />;
}

describe("ReportsToField", () => {
  beforeEach(() => jest.clearAllMocks());

  it("waits for a company before loading anyone", () => {
    // Arrange / Act
    render(<Field forRole="EMPLOYEE" enabled={false} />);

    // Assert
    expect(screen.getByLabelText("Reports to")).toBeDisabled();
    expect(screen.getByRole("option", { name: "Choose a company first" })).toBeInTheDocument();
    expect(getReportsTo).not.toHaveBeenCalled();
  });

  it("lets an employee have no manager yet", async () => {
    // Arrange
    getReportsTo.mockResolvedValue([BOSS]);

    // Act
    render(<Field forRole="EMPLOYEE" companyId="5" />);

    // Assert
    expect(await screen.findByRole("option", { name: "Ravi Head · Zonal Manager" }))
      .toBeInTheDocument();
    expect(screen.getByLabelText("Reports to")).toHaveValue("");
    expect(screen.getByLabelText("Reports to")).toBeEnabled();
    expect(getReportsTo).toHaveBeenCalledWith("EMPLOYEE", undefined, "5");
  });

  it("puts a manager under the first admin and keeps it open when there are others", async () => {
    // Arrange
    getReportsTo.mockResolvedValue([ADMIN, BOSS]);

    // Act
    render(<Field forRole="MANAGER" personId={12} />);

    // Assert
    const select = screen.getByLabelText("Reports to");
    await waitFor(() => expect(select).toHaveValue("4"));
    expect(select).toBeEnabled();
    expect(screen.getByRole("option", { name: "Kiran Admin · Company admin" }))
      .toBeInTheDocument();
    expect(getReportsTo).toHaveBeenCalledWith("MANAGER", 12, null);
  });

  it("keeps a chosen boss on edit instead of the default admin", async () => {
    // Arrange
    getReportsTo.mockResolvedValue([ADMIN, BOSS]);

    // Act
    render(<Field forRole="MANAGER" initial="7" />);

    // Assert
    await screen.findByRole("option", { name: "Ravi Head · Zonal Manager" });
    expect(screen.getByLabelText("Reports to")).toHaveValue("7");
  });

  it("shows nobody when the list cannot load", async () => {
    // Arrange
    getReportsTo.mockRejectedValue(new Error("offline"));

    // Act
    render(<Field forRole="MANAGER" />);

    // Assert
    await waitFor(() => expect(getReportsTo).toHaveBeenCalled());
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: "Nobody yet" })).toBeInTheDocument();
  });
});

describe("changeOf", () => {
  it("forgets the boss and the old company's placement on a new company", () => {
    // Arrange / Act / Assert
    expect(changeOf("companyId", "6")).toEqual({
      companyId: "6", managerId: "", designationId: "", branchId: "", areaIds: [],
    });
    expect(changeOf("roleId", "2")).toEqual({ roleId: "2", managerId: "" });
    expect(changeOf("email", "a@b.in")).toEqual({ email: "a@b.in" });
  });
});
