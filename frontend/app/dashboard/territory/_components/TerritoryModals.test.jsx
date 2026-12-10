import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { AreaModal, BranchModal } from "./TerritoryModals";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { post: jest.fn(), put: jest.fn() },
}));

const LABELS = {
  "branch.singular": "HQ", "branch.plural": "HQs", "area.singular": "Area", "area.plural": "Areas",
};
const t = (key) => LABELS[key];
const ok = () => Promise.resolve({ data: { success: true, data: { id: 1 } } });
const refused = (message) => Promise.reject(Object.assign(new Error("x"), {
  response: { status: 400, data: { message } },
}));

const BRANCHES = [{ id: 1, name: "Pune" }, { id: 2, name: "Nashik" }];
const PEOPLE = [
  {
    id: 3, name: "Ravi", designationName: "MR", branchName: "Pune",
  },
  { id: 4, name: "Kiran" },
];

function setup(ui) {
  const props = { notify: jest.fn(), onClose: jest.fn(), onSaved: jest.fn() };
  render(ui(props));
  return { ...props, user: userEvent.setup() };
}

describe("BranchModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("asks for a name before saving", async () => {
    // Arrange
    const { user, notify } = setup((p) => <BranchModal branch={null} t={t} {...p} />);

    // Act
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    expect(screen.getByRole("heading", { name: "Add HQ" })).toBeInTheDocument();
    expect(notify).toHaveBeenCalledWith("Name is required.", "warning");
    expect(api.post).not.toHaveBeenCalled();
  });

  it("adds an HQ with a trimmed name and no state", async () => {
    // Arrange
    api.post.mockImplementation(ok);
    const { user, onSaved } = setup((p) => <BranchModal branch={null} t={t} {...p} />);

    // Act
    await user.type(screen.getByLabelText(/name/i), "  Pune ");
    await user.type(screen.getByLabelText("State"), "   ");
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    const body = { name: "Pune", state: null };
    expect(api.post).toHaveBeenCalledWith("/territory/branches", body, { params: {} });
    expect(onSaved).toHaveBeenCalledWith("HQ saved.");
  });

  it("edits an HQ and reports a refused save", async () => {
    // Arrange
    api.put.mockImplementation(() => refused("Pune already exists."));
    const branch = { id: 1, name: "Pune", state: "MH" };
    const { user, notify, onSaved } = setup((p) => (
      <BranchModal branch={branch} companyId={6} t={t} {...p} />
    ));

    // Act
    await user.clear(screen.getByLabelText("State"));
    await user.type(screen.getByLabelText("State"), "Maharashtra");
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    expect(screen.getByRole("heading", { name: "Edit HQ" })).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith("/territory/branches/1", {
      name: "Pune", state: "Maharashtra",
    }, { params: { companyId: 6 } });
    expect(notify).toHaveBeenCalledWith("Pune already exists.", "error");
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /save/i })).toBeEnabled();
  });
});

describe("AreaModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("asks for a name and an HQ before saving", async () => {
    // Arrange
    const { user, notify } = setup((p) => (
      <AreaModal area={null} branchId={null} branches={BRANCHES} people={[]} t={t} {...p} />
    ));

    // Act
    await user.type(screen.getByLabelText(/area name/i), "Baner");
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    expect(screen.getByRole("heading", { name: "Add area" })).toBeInTheDocument();
    expect(screen.getByText("No managers or employees yet.")).toBeInTheDocument();
    expect(notify).toHaveBeenCalledWith("Name and HQ are required.", "warning");
    expect(api.post).not.toHaveBeenCalled();
  });

  it("adds an area in the chosen HQ with its type, distance and people", async () => {
    // Arrange
    api.post.mockImplementation(ok);
    const { user, onSaved } = setup((p) => (
      <AreaModal
        area={null}
        branchId={1}
        branches={BRANCHES}
        people={PEOPLE}
        companyId={6}
        t={t}
        {...p}
      />
    ));

    // Act
    await user.type(screen.getByLabelText(/area name/i), " Baner ");
    await user.selectOptions(screen.getByLabelText("HQ"), "2");
    await user.click(screen.getByRole("button", { name: "Out-station" }));
    await user.type(screen.getByLabelText(/distance/i), "120");
    await user.click(screen.getByLabelText(/Ravi/));
    await user.click(screen.getByLabelText("Kiran"));
    await user.click(screen.getByLabelText("Kiran"));
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    expect(screen.getByRole("button", { name: "Out-station" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("· MR")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/territory/areas", {
      name: "Baner",
      branchId: 2,
      areaType: "OVERNIGHT",
      distanceKm: 120,
      isActive: true,
      userIds: [3],
    }, { params: { companyId: 6 } });
    expect(onSaved).toHaveBeenCalledWith("Area saved.");
  });

  it("edits an area prefilled from it and reports a refused save", async () => {
    // Arrange
    api.put.mockImplementation(() => refused("Kothrud already exists."));
    const area = {
      id: 7,
      name: "Kothrud",
      branchId: 1,
      areaType: "DAY_TRIP",
      distanceKm: 18,
      isActive: false,
      people: [{ id: 4, name: "Kiran" }],
    };
    const { user, notify, onSaved } = setup((p) => (
      <AreaModal area={area} branchId={2} branches={BRANCHES} people={PEOPLE} t={t} {...p} />
    ));

    // Act
    await user.clear(screen.getByLabelText(/distance/i));
    await user.click(screen.getByRole("button", { name: /save/i }));

    // Assert
    expect(screen.getByRole("heading", { name: "Edit Kothrud" })).toBeInTheDocument();
    expect(screen.getByLabelText("Kiran")).toBeChecked();
    expect(api.put).toHaveBeenCalledWith("/territory/areas/7", {
      name: "Kothrud",
      branchId: 1,
      areaType: "DAY_TRIP",
      distanceKm: null,
      isActive: false,
      userIds: [4],
    }, { params: {} });
    expect(notify).toHaveBeenCalledWith("Kothrud already exists.", "error");
    expect(onSaved).not.toHaveBeenCalled();
  });
});
