import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import ClientClassFields from "./ClientClassFields";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));

jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => ({ "area.singular": "Area" })[key] }),
  useSettingsCompany: (id) => ({ companyId: Number(id) || null, enabled: true }),
}));

const TYPES = [
  {
    id: 1, singular: "Doctor", categories: [{ id: 11, name: "A" }, { id: 12, name: "B" }],
  },
  { id: 2, singular: "Chemist", categories: [] },
];
const mockSetup = { clientTypes: TYPES, features: { territory: true } };
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: () => mockSetup }));

const AREAS = [{ id: 70, name: "Kothrud", branchName: "Pune" }];
const ok = (data) => Promise.resolve({ data: { success: true, data } });
const BLANK = { clientTypeId: "", categoryId: "", areaId: "" };

// Keeps the form in state so a choice shows up like on the real modal.
function Harness({ initial = BLANK, onChange = () => {} }) {
  const [form, setForm] = useState(initial);
  const change = (key, value) => {
    onChange(key, value);
    setForm((f) => ({ ...f, [key]: value }));
  };
  return <ClientClassFields form={form} onChange={change} />;
}

describe("ClientClassFields", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.clientTypes = TYPES;
    mockSetup.features = { territory: true };
    api.get.mockImplementation(() => ok(AREAS));
  });

  it("picks a type, clearing the category, then a category and an area", async () => {
    // Arrange
    const onChange = jest.fn();
    const user = userEvent.setup();
    render(<Harness initial={{ ...BLANK, clientTypeId: "2" }} onChange={onChange} />);
    await screen.findByRole("option", { name: "Kothrud (Pune)" });
    const categoryBefore = screen.queryByLabelText("Category");

    // Act
    await user.click(screen.getByRole("button", { name: "Doctor" }));
    await user.selectOptions(screen.getByLabelText("Category"), "12");
    await user.selectOptions(screen.getByLabelText("Area"), "70");

    // Assert
    expect(categoryBefore).toBeNull();
    expect(screen.getByRole("button", { name: "Doctor" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("option", { name: "No area" })).toBeInTheDocument();
    expect(onChange.mock.calls).toEqual([
      ["clientTypeId", "1"], ["categoryId", ""], ["categoryId", "12"], ["areaId", "70"],
    ]);
  });

  it("shows only the area when the company has no client types", async () => {
    // Arrange
    mockSetup.clientTypes = [];

    // Act
    render(<Harness />);

    // Assert
    expect(await screen.findByRole("option", { name: "Kothrud (Pune)" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Client type" })).not.toBeInTheDocument();
  });

  it("does not load areas when territory is off", () => {
    // Arrange
    mockSetup.features = { territory: false };

    // Act
    render(<Harness />);

    // Assert
    expect(screen.getByRole("group", { name: "Client type" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Area")).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("shows nothing without client types or territory", () => {
    // Arrange
    mockSetup.clientTypes = [];
    mockSetup.features = { territory: false };

    // Act
    const { container } = render(<Harness />);

    // Assert
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps an empty area list when the areas cannot be loaded", async () => {
    // Arrange
    api.get.mockRejectedValue(new Error("offline"));

    // Act
    render(<Harness />);

    // Assert
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect([...screen.getByLabelText("Area").options].map((o) => o.text)).toEqual(["No area"]);
  });
});
