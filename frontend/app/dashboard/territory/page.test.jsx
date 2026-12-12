import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import TerritoryPage from "./page";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));
jest.mock("@/hooks/useCurrentUser", () => ({ useCurrentUser: jest.fn() }));
const LABELS = {
  "branch.singular": "HQ", "branch.plural": "HQs", "area.singular": "Area", "area.plural": "Areas",
};
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => LABELS[key] }),
}));
const mockSetup = { features: { territory: true }, loading: false };
const mockUseCompanySetup = jest.fn(() => mockSetup);
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: (...args) => mockUseCompanySetup(...args),
}));

const SUMMARY = {
  branches: 2,
  areas: 3,
  areasByType: { LOCAL: 2, DAY_TRIP: 1, OVERNIGHT: 0 },
  areasWithoutPeople: 1,
  clientsPlaced: 30,
  clients: 40,
};
const BRANCHES = [
  {
    id: 1, name: "Pune", state: "MH", areaCount: 2, peopleCount: 1, clientCount: 30,
  },
  {
    id: 2, name: "Nashik", state: null, areaCount: 1, peopleCount: 0, clientCount: 0,
  },
];
const TEAM = [
  {
    id: 1, name: "Asha", roleCode: "ADMIN", isActive: true,
  },
  {
    id: 3, name: "Ravi Kumar", roleCode: "EMPLOYEE", isActive: true,
  },
  {
    id: 4, name: "Kiran Joshi", roleCode: "EMPLOYEE", isActive: false,
  },
];
const AREAS = {
  1: [{
    id: 7,
    name: "Kothrud",
    branchId: 1,
    areaType: "LOCAL",
    distanceKm: 5,
    clientCount: 30,
    isActive: true,
    people: [{ id: 3, name: "Ravi Kumar" }],
  }],
  2: [{
    id: 8,
    name: "Sinnar",
    branchId: 2,
    areaType: "DAY_TRIP",
    distanceKm: 30,
    clientCount: 0,
    isActive: true,
    people: [],
  }],
};

const ok = (data) => Promise.resolve({ data: { success: true, data } });

function mockApi() {
  api.get.mockImplementation((url, config) => {
    if (url === "/territory/summary") return ok(SUMMARY);
    if (url === "/territory/branches") return ok(BRANCHES);
    if (url === "/team") return ok(TEAM);
    if (url === "/companies") return ok([{ Id: 6, Name: "Moonlight Labs" }]);
    if (url === "/territory/areas") return ok(AREAS[config.params.branchId]);
    return Promise.reject(new Error(url));
  });
  api.post.mockImplementation(() => ok({ id: 50 }));
  api.put.mockImplementation(() => ok({ id: 7 }));
  api.delete.mockImplementation(() => ok(null));
}

async function renderPage(roleCode = "ADMIN") {
  useCurrentUser.mockReturnValue({ id: 1, roleCode });
  const user = userEvent.setup();
  render(<TerritoryPage />);
  await screen.findByText("Kothrud");
  return user;
}

const callsTo = (url) => api.get.mock.calls.filter(([u]) => u === url).length;

describe("TerritoryPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.features = { territory: true };
    mockSetup.loading = false;
    mockApi();
  });

  it("tells a non-admin that the territory is managed by the admin", () => {
    // Arrange
    useCurrentUser.mockReturnValue({ id: 9, roleCode: "MANAGER" });
    api.get.mockReturnValue(new Promise(() => {}));

    // Act
    render(<TerritoryPage />);

    // Assert
    expect(screen.getByText("Territory is managed by your admin")).toBeInTheDocument();
  });

  it("shows the summary, the HQs and the first HQ's areas", async () => {
    // Act
    await renderPage();

    // Assert
    expect(screen.getByRole("heading", { name: "Territory" })).toBeInTheDocument();
    expect(screen.getByText("HQs and the areas your team covers")).toBeInTheDocument();
    expect(screen.getByText("2 HQ · 1 Ex-HQ · 0 Out-station")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pune · 2 areas" })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/territory/areas", { params: { branchId: 1 } });
    expect(api.get).toHaveBeenCalledWith("/team", { params: {} });
    expect(api.get).not.toHaveBeenCalledWith("/companies");
    expect(screen.queryByText(/Territory is off/)).not.toBeInTheDocument();
  });

  it("warns when territory is switched off", async () => {
    // Arrange
    mockSetup.features = { territory: false };

    // Act
    await renderPage();

    // Assert
    expect(screen.getByText(/Territory is off/)).toBeInTheDocument();
  });

  it("loads another HQ's areas when it is chosen", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Nashik" }));

    // Assert
    expect(await screen.findByText("Sinnar")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nashik · 1 areas" })).toBeInTheDocument();
    expect(screen.queryByText("Kothrud")).not.toBeInTheDocument();
  });

  it("adds an HQ, then shows a toast and reloads everything", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: /add hq/i }));
    await user.type(screen.getByLabelText(/name/i), "Nagpur");
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    expect(await screen.findByText("HQ saved.")).toBeInTheDocument();
    const body = { name: "Nagpur", state: null };
    expect(api.post).toHaveBeenCalledWith("/territory/branches", body, { params: {} });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(callsTo("/territory/summary")).toBe(2));
    await waitFor(() => expect(callsTo("/territory/areas")).toBe(2));
  });

  it("edits the chosen HQ", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: /edit hq/i }));
    const dialog = within(screen.getByRole("dialog"));
    const name = dialog.getByLabelText(/name/i);
    const prefilled = name.value;
    await user.click(dialog.getByRole("button", { name: /save/i }));

    // Assert
    expect(prefilled).toBe("Pune");
    const body = { name: "Pune", state: "MH" };
    expect(api.put).toHaveBeenCalledWith("/territory/branches/1", body, { params: {} });
  });

  it("adds an area to the chosen HQ, offering only active non-admins", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: /add area/i }));
    const dialog = within(screen.getByRole("dialog"));
    const people = dialog.getAllByRole("checkbox").map((c) => c.parentElement.textContent);
    await user.type(dialog.getByLabelText(/area name/i), "Baner");
    await user.click(dialog.getByRole("button", { name: /save/i }));

    // Assert
    expect(people).toEqual(["Ravi Kumar"]);
    expect(api.post).toHaveBeenCalledWith("/territory/areas", expect.objectContaining({
      name: "Baner", branchId: 1, areaType: "LOCAL",
    }), { params: {} });
    expect(await screen.findByText("Area saved.")).toBeInTheDocument();
  });

  it("edits an area from its row", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Edit Kothrud" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("deletes an area after confirming", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Delete Kothrud" }));
    const title = screen.getByRole("heading", { name: "Delete Kothrud?" }).textContent;
    await user.click(screen.getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(title).toBe("Delete Kothrud?");
    expect(api.delete).toHaveBeenCalledWith("/territory/areas/7", { params: {} });
    expect(await screen.findByText("Kothrud deleted.")).toBeInTheDocument();
  });

  it("does not delete when the confirmation is cancelled", async () => {
    // Arrange
    const user = await renderPage();

    // Act
    await user.click(screen.getByRole("button", { name: "Delete Kothrud" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
  });
});

describe("TerritoryPage for a SUPER_ADMIN", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.features = { territory: true };
    mockSetup.loading = false;
    mockApi();
    useCurrentUser.mockReturnValue({ id: 1, roleCode: "SUPER_ADMIN" });
  });

  async function chooseCompany(user) {
    await screen.findByRole("option", { name: "Moonlight Labs" });
    await user.selectOptions(screen.getByLabelText("Company"), "6");
    await screen.findByText("Kothrud");
  }

  it("asks for a company first and loads nothing until one is chosen", async () => {
    // Act
    render(<TerritoryPage />);
    await screen.findByRole("option", { name: "Moonlight Labs" });

    // Assert
    expect(screen.getByText("Choose a company to see its territory")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add hq/i })).toBeDisabled();
    expect(api.get.mock.calls.map(([url]) => url)).toEqual(["/companies"]);
    expect(mockUseCompanySetup).toHaveBeenLastCalledWith(null);
  });

  it("loads and changes the chosen company's territory", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<TerritoryPage />);
    const scoped = { params: { companyId: 6 } };

    // Act
    await chooseCompany(user);
    await user.click(screen.getByRole("button", { name: /add hq/i }));
    await user.type(screen.getByLabelText(/name/i), "Nagpur");
    await user.click(screen.getByRole("button", { name: /save/i }));
    await user.click(screen.getByRole("button", { name: "Delete Kothrud" }));
    await user.click(screen.getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(mockUseCompanySetup).toHaveBeenLastCalledWith(6);
    expect(api.get).toHaveBeenCalledWith("/territory/summary", scoped);
    expect(api.get).toHaveBeenCalledWith("/territory/areas", {
      params: { branchId: 1, companyId: 6 },
    });
    expect(api.post).toHaveBeenCalledWith(
      "/territory/branches",
      { name: "Nagpur", state: null },
      scoped,
    );
    expect(api.delete).toHaveBeenCalledWith("/territory/areas/7", scoped);
  });
});
