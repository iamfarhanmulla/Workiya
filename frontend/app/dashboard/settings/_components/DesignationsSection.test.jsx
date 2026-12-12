import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import DesignationsSection from "./DesignationsSection";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));

const DESIGNATIONS = [
  {
    id: 1, name: "Area Manager", accessRole: "MANAGER", peopleCount: 2,
  },
  {
    id: 2, name: "MR", accessRole: "EMPLOYEE", peopleCount: 14,
  },
];
const mockSetup = { designations: DESIGNATIONS, reload: jest.fn(() => Promise.resolve()) };
const mockUseCompanySetup = jest.fn(() => mockSetup);
jest.mock("@/hooks/useCompanySetup", () => ({
  useCompanySetup: (...args) => mockUseCompanySetup(...args),
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
// Request config of the user's own company (no ?companyId).
const OWN = { params: {} };
const refused = (message) => Promise.reject(Object.assign(new Error("x"), {
  response: { status: 409, data: message ? { message } : {} },
}));

function renderSection(companyId) {
  const notify = jest.fn();
  render(<DesignationsSection notify={notify} companyId={companyId} />);
  return { notify, user: userEvent.setup() };
}

const dialog = () => within(screen.getByRole("dialog"));

describe("DesignationsSection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.designations = DESIGNATIONS;
    api.post.mockImplementation(() => ok({ id: 3 }));
    api.put.mockImplementation(() => ok({}));
    api.delete.mockImplementation(() => ok(null));
  });

  it("lists designations top to bottom with their access and people", () => {
    // Arrange / Act
    renderSection();

    // Assert
    const mr = within(screen.getByText("MR").closest("tr"));
    expect(mr.getByText("2")).toBeInTheDocument();
    expect(mr.getByText("Employee")).toBeInTheDocument();
    expect(mr.getByText("14")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move Area Manager up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move MR down" })).toBeDisabled();
  });

  it("shows an empty state when there are no designations", () => {
    // Arrange
    mockSetup.designations = [];

    // Act
    renderSection();

    // Assert
    expect(screen.getByText("No designations yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("moves a designation down and saves the new order", async () => {
    // Arrange
    const { notify, user } = renderSection();

    // Act
    await user.click(screen.getByRole("button", { name: "Move Area Manager down" }));

    // Assert
    expect(api.put).toHaveBeenCalledWith("/setup/designations/order", { ids: [2, 1] }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Order saved.", "success"));
    expect(mockSetup.reload).toHaveBeenCalled();
  });

  it("explains when the order cannot be saved", async () => {
    // Arrange
    api.put.mockImplementation(() => refused());
    const { notify, user } = renderSection();

    // Act
    await user.click(screen.getByRole("button", { name: "Move MR up" }));

    // Assert
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Could not save the order.", "error"));
    expect(mockSetup.reload).not.toHaveBeenCalled();
  });

  it("asks for a name, then adds a designation with its access", async () => {
    // Arrange
    const { notify, user } = renderSection();
    await user.click(screen.getByRole("button", { name: /add designation/i }));

    // Act
    await user.click(dialog().getByRole("button", { name: "Save" }));
    const warned = notify.mock.calls.slice();
    await user.type(dialog().getByLabelText(/designation/i), "  Zonal Manager ");
    await user.selectOptions(dialog().getByLabelText("Access"), "MANAGER");
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    expect(warned).toEqual([["Name is required.", "warning"]]);
    expect(api.post).toHaveBeenCalledWith("/setup/designations", {
      name: "Zonal Manager", accessRole: "MANAGER",
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Designation added.", "success"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("edits a designation and keeps the dialog open when the save fails", async () => {
    // Arrange
    api.put.mockImplementationOnce(() => refused("That name is taken."));
    const { notify, user } = renderSection();
    await user.click(screen.getByRole("button", { name: "Edit MR" }));
    const name = dialog().getByDisplayValue("MR");

    // Act
    await user.clear(name);
    await user.type(name, "Senior MR");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("That name is taken.", "error"));
    const stayedOpen = screen.queryByRole("heading", { name: "Edit designation" }) !== null;
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    expect(stayedOpen).toBe(true);
    expect(api.put).toHaveBeenLastCalledWith("/setup/designations/2", {
      name: "Senior MR", accessRole: "EMPLOYEE",
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Designation saved.", "success"));
  });

  it("closes the edit dialog on Cancel without saving", async () => {
    // Arrange
    const { user } = renderSection();
    await user.click(screen.getByRole("button", { name: "Edit MR" }));

    // Act
    await user.click(dialog().getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
  });

  it("deletes a designation after confirming", async () => {
    // Arrange
    const { notify, user } = renderSection();
    await user.click(screen.getByRole("button", { name: "Delete MR" }));

    // Act
    await user.click(dialog().getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(api.delete).toHaveBeenCalledWith("/setup/designations/2", OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Designation deleted.", "success"));
  });

  it("closes the confirm and explains when the delete is refused", async () => {
    // Arrange
    api.delete.mockImplementation(() => refused("2 people still hold it."));
    const { notify, user } = renderSection();
    await user.click(screen.getByRole("button", { name: "Delete Area Manager" }));
    const asked = screen.queryByRole("heading", { name: "Delete Area Manager?" }) !== null;

    // Act
    await user.click(dialog().getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(asked).toBe(true);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("2 people still hold it.", "error"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cancels a delete", async () => {
    // Arrange
    const { user } = renderSection();
    await user.click(screen.getByRole("button", { name: "Delete MR" }));

    // Act
    await user.click(dialog().getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("works on the company a SUPER_ADMIN chose", async () => {
    // Arrange
    const company = { params: { companyId: 6 } };
    const { notify, user } = renderSection(6);

    // Act
    await user.click(screen.getByRole("button", { name: "Move MR up" }));
    await user.click(screen.getByRole("button", { name: /add designation/i }));
    await user.type(dialog().getByLabelText(/designation/i), "RM");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Designation added.", "success"));
    await user.click(screen.getByRole("button", { name: "Delete MR" }));
    await user.click(dialog().getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(mockUseCompanySetup).toHaveBeenCalledWith(6);
    expect(api.put).toHaveBeenCalledWith("/setup/designations/order", { ids: [2, 1] }, company);
    expect(api.post).toHaveBeenCalledWith("/setup/designations", {
      name: "RM", accessRole: "EMPLOYEE",
    }, company);
    expect(api.delete).toHaveBeenCalledWith("/setup/designations/2", company);
  });
});
