import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import PlacementFields, { EMPTY_PLACEMENT, placementOf } from "./PlacementFields";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));

const LABELS = {
  "branch.singular": "HQ", "area.plural": "Areas",
};
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => LABELS[key] }),
}));

const DESIGNATIONS = [
  { id: 1, name: "Area Manager", accessRole: "MANAGER" },
  { id: 2, name: "MR", accessRole: "EMPLOYEE" },
  { id: 3, name: "Senior MR", accessRole: "EMPLOYEE" },
];
const mockSetup = { designations: DESIGNATIONS, features: { territory: true } };
const mockUseCompanySetup = jest.fn(() => mockSetup);
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: (...args) => mockUseCompanySetup(...args),
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));

const BRANCHES = [{ id: 7, name: "Pune" }, { id: 8, name: "Nashik" }];
const AREAS = [
  {
    id: 70, name: "Kothrud", branchId: 7, branchName: "Pune",
  },
  {
    id: 71, name: "Baner", branchId: 7, branchName: "Pune",
  },
  {
    id: 80, name: "Panchavati", branchId: 8, branchName: "Nashik",
  },
];

const ok = (data) => Promise.resolve({ data: { success: true, data } });

function mockPlaces(branches = BRANCHES, areas = AREAS) {
  api.get.mockImplementation((url) => (url === "/territory/branches" ? ok(branches) : ok(areas)));
}

// A small form around the fields, so changes flow back in like on the real page.
function Harness({ kind, initial = EMPTY_PLACEMENT }) {
  const [form, setForm] = useState(initial);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  return (
    <>
      <PlacementFields kind={kind} form={form} set={set} idPrefix="emp" />
      <output data-testid="form">{JSON.stringify(form)}</output>
    </>
  );
}

const formNow = () => JSON.parse(screen.getByTestId("form").textContent);

describe("placementOf", () => {
  it("reads designation, HQ and area ids from a person row", () => {
    // Arrange
    const row = { DesignationId: 2, BranchId: 7, Areas: [{ id: 70 }, { id: 71 }] };

    // Act
    const placement = placementOf(row);

    // Assert
    expect(placement).toEqual({ designationId: 2, branchId: 7, areaIds: [70, 71] });
  });

  it("gives blanks for a person without placement", () => {
    // Act / Assert
    expect(placementOf(null)).toEqual({ ...EMPTY_PLACEMENT });
    expect(placementOf({})).toEqual({ designationId: "", branchId: "", areaIds: [] });
    expect(Object.isFrozen(EMPTY_PLACEMENT)).toBe(true);
  });
});

describe("PlacementFields", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.designations = DESIGNATIONS;
    mockSetup.features = { territory: true };
    mockPlaces();
    useCurrentUser.mockReturnValue({ id: 4, roleCode: "ADMIN" });
  });

  it("offers only the designations of the person's kind, plus HQ and areas", async () => {
    // Arrange / Act
    render(<Harness kind="employee" />);

    // Assert
    const designation = screen.getByLabelText("Designation");
    expect([...designation.options].map((o) => o.text))
      .toEqual(["No designation", "MR", "Senior MR"]);
    expect(await screen.findByRole("option", { name: "Pune" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "No HQ" })).toBeInTheDocument();
    expect(screen.getByText("Areas covered")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  });

  it("narrows the areas to the chosen HQ, keeping areas already ticked", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Harness kind="manager" initial={{ designationId: "", branchId: "", areaIds: [80] }} />);
    await screen.findByLabelText(/kothrud/i);

    // Act
    await user.selectOptions(screen.getByLabelText("Designation"), "1");
    await user.selectOptions(screen.getByLabelText("HQ"), "7");
    await user.click(screen.getByLabelText(/baner/i));

    // Assert
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.getByLabelText(/panchavati/i)).toBeChecked();
    expect(screen.getByText("2 chosen")).toBeInTheDocument();
    expect(formNow()).toEqual({ designationId: "1", branchId: "7", areaIds: [80, 71] });
  });

  it("hides areas of other HQs and unticks an area", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Harness kind="employee" initial={{ designationId: "", branchId: 8, areaIds: [80] }} />);
    const panchavati = await screen.findByLabelText(/panchavati/i);

    // Act
    await user.click(panchavati);

    // Assert
    expect(screen.queryByLabelText(/kothrud/i)).not.toBeInTheDocument();
    expect(formNow().areaIds).toEqual([]);
    expect(screen.queryByText(/chosen/)).not.toBeInTheDocument();
  });

  it("explains that there are no areas yet", async () => {
    // Arrange
    mockPlaces([], []);

    // Act
    render(<Harness kind="employee" />);

    // Assert
    expect(await screen.findByText("None yet. Add them in Territory.")).toBeInTheDocument();
  });

  it("shows HQ and areas when HQs exist even if territory is switched off", async () => {
    // Arrange
    mockSetup.designations = [];
    mockSetup.features = { territory: false };

    // Act
    render(<Harness kind="employee" />);

    // Assert
    expect(await screen.findByLabelText("HQ")).toBeInTheDocument();
    expect(screen.queryByLabelText("Designation")).not.toBeInTheDocument();
  });

  it("shows nothing when the company uses neither designations nor territory", async () => {
    // Arrange
    mockSetup.designations = [{ id: 1, name: "Area Manager", accessRole: "MANAGER" }];
    mockSetup.features = { territory: false };
    mockPlaces([], []);

    // Act
    const { container } = render(
      <PlacementFields kind="employee" form={EMPTY_PLACEMENT} set={jest.fn()} idPrefix="x" />,
    );

    // Assert
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(container).toBeEmptyDOMElement();
  });

  it("still shows designations when HQs cannot be loaded", async () => {
    // Arrange
    mockSetup.features = { territory: false };
    api.get.mockRejectedValue(new Error("offline"));

    // Act
    render(<Harness kind="employee" />);

    // Assert
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.getByLabelText("Designation")).toBeInTheDocument();
    expect(screen.queryByLabelText("HQ")).not.toBeInTheDocument();
  });

  it("loads nothing for a SUPER_ADMIN until a company is chosen", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
    mockSetup.designations = [];
    mockSetup.features = { territory: false };

    // Act
    const { container } = render(<Harness kind="employee" />);
    await Promise.resolve();

    // Assert
    expect(mockUseCompanySetup).toHaveBeenCalledWith(null);
    expect(api.get).not.toHaveBeenCalled();
    expect(container.querySelector("select")).toBeNull();
  });

  it("loads the HQs and areas of the company a SUPER_ADMIN chose", async () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });

    // Act
    render(<Harness kind="employee" initial={{ ...EMPTY_PLACEMENT, companyId: "6" }} />);

    // Assert
    expect(await screen.findByRole("option", { name: "Pune" })).toBeInTheDocument();
    expect(mockUseCompanySetup).toHaveBeenCalledWith(6);
    expect(api.get).toHaveBeenCalledWith("/territory/branches", { params: { companyId: 6 } });
    expect(api.get).toHaveBeenCalledWith("/territory/areas", { params: { companyId: 6 } });
  });
});
