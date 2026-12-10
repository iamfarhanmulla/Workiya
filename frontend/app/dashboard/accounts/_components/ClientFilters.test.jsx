import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import ClientFilters from "./ClientFilters";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn() },
}));

const LABELS = {
  "branch.singular": "HQ", "branch.plural": "HQs", "area.singular": "Area", "area.plural": "Areas",
};
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => LABELS[key] }),
}));

const BRANCHES = [{ id: 7, name: "Pune" }, { id: 8, name: "Nashik" }];
const AREAS = [
  { id: 70, name: "Kothrud", branchId: 7 },
  { id: 80, name: "Panchavati", branchId: 8 },
];
const CATEGORIES = [{ id: 11, name: "A" }, { id: 12, name: "B" }];

const ok = (data) => Promise.resolve({ data: { success: true, data } });
const optionsOf = (label) => [...screen.getByLabelText(label).options].map((o) => o.text);

function renderFilters({ filters = {}, categories = CATEGORIES, territory = true } = {}) {
  const setFilter = jest.fn();
  render(
    <ClientFilters list={{ filters, setFilter }} categories={categories} territory={territory} />,
  );
  return { setFilter, user: userEvent.setup() };
}

describe("ClientFilters", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockImplementation((url) => (url === "/territory/branches" ? ok(BRANCHES) : ok(AREAS)));
  });

  it("filters by HQ, area, category and location, sending ids as numbers", async () => {
    // Arrange
    const { setFilter, user } = renderFilters();
    await screen.findByRole("option", { name: "Pune" });

    // Act
    await user.selectOptions(screen.getByLabelText("HQ"), "8");
    await user.selectOptions(screen.getByLabelText("Area"), "70");
    await user.selectOptions(screen.getByLabelText("Category"), "12");
    await user.selectOptions(screen.getByLabelText("Location"), "untagged");
    await user.selectOptions(screen.getByLabelText("Location"), "");

    // Assert
    expect(optionsOf("HQ")).toEqual(["All HQs", "Pune", "Nashik"]);
    expect(optionsOf("Area")).toEqual(["All areas", "Kothrud", "Panchavati"]);
    expect(setFilter.mock.calls).toEqual([
      ["branchId", 8], ["areaId", 70], ["categoryId", 12],
      ["location", "untagged"], ["location", ""],
    ]);
  });

  it("lists only the areas of the chosen HQ", async () => {
    // Arrange / Act
    renderFilters({ filters: { branchId: 8, areaId: 80 } });
    await screen.findByRole("option", { name: "Panchavati" });

    // Assert
    expect(optionsOf("Area")).toEqual(["All areas", "Panchavati"]);
    expect(screen.getByLabelText("Area")).toHaveValue("80");
  });

  it("shows only the location filter without territory or categories", () => {
    // Arrange / Act
    renderFilters({ categories: [], territory: false });

    // Assert
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(optionsOf("Location")).toEqual(["Location: any", "Location tagged", "Not tagged"]);
    expect(api.get).not.toHaveBeenCalled();
  });

  it("keeps the HQ list empty when the places cannot be loaded", async () => {
    // Arrange
    api.get.mockRejectedValue(new Error("offline"));

    // Act
    renderFilters();
    await Promise.resolve();

    // Assert
    expect(optionsOf("HQ")).toEqual(["All HQs"]);
  });
});
