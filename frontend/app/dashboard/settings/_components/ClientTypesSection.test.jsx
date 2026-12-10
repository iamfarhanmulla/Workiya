import {
  render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import ClientTypesSection from "./ClientTypesSection";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));

const TYPES = [
  {
    id: 1,
    singular: "Doctor",
    plural: "Doctors",
    icon: "stethoscope",
    clientCount: 1200,
    categories: [
      {
        id: 11, name: "A", color: "purple", clientCount: 300, visitsPerMonth: 4,
      },
      {
        id: 12, name: "C", color: null, clientCount: 5, visitsPerMonth: null,
      },
    ],
  },
  {
    id: 2, singular: "Chemist", plural: "Chemists", icon: null, clientCount: 40, categories: [],
  },
];
const FIELDS = [
  {
    id: 5,
    label: "Speciality",
    dataType: "SELECT",
    options: ["Cardio", "Neuro"],
    isRequired: true,
    clientTypeIds: [1],
  },
  {
    id: 6, label: "Birthday", dataType: "DAY_MONTH", isRequired: false, clientTypeIds: [],
  },
  {
    id: 7, label: "Drug licence", dataType: "TEXT", isRequired: true, clientTypeIds: [2],
  },
  {
    id: 8, label: "Odd one", dataType: "WEIRD", isRequired: false, clientTypeIds: null,
  },
];

const mockSetup = { clientTypes: TYPES, reload: jest.fn(() => Promise.resolve()) };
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
const fieldLoads = () => api.get.mock.calls
  .filter(([url]) => url === "/settings/custom-fields").length;

async function renderSection(companyId) {
  const notify = jest.fn();
  render(<ClientTypesSection notify={notify} companyId={companyId} />);
  await screen.findByText("Speciality");
  return { notify, user: userEvent.setup() };
}

const dialog = () => within(screen.getByRole("dialog"));
const rowOf = (text) => within(screen.getByText(text).closest("tr"));

describe("ClientTypesSection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetup.clientTypes = TYPES;
    api.get.mockImplementation(() => ok(FIELDS));
    api.post.mockImplementation(() => ok({ id: 50 }));
    api.put.mockImplementation(() => ok({}));
    api.delete.mockImplementation(() => ok(null));
  });

  it("shows the first type with its own fields and categories", async () => {
    // Arrange / Act
    await renderSection();

    // Assert
    expect(api.get).toHaveBeenCalledWith("/settings/custom-fields", {
      params: { entityType: "ACCOUNT", includeInactive: true },
    });
    const nav = within(screen.getByRole("navigation", { name: "Client types" }));
    expect(nav.getByRole("button", { name: /doctor/i })).toHaveAttribute("aria-current", "true");
    expect(nav.getByRole("button", { name: /chemist/i })).not.toHaveAttribute("aria-current");
    expect(screen.getByText('Plural "Doctors" · 1200 clients')).toBeInTheDocument();
    expect(rowOf("Speciality").getByText("List · 2 options")).toBeInTheDocument();
    expect(rowOf("Speciality").getByText("Yes")).toBeInTheDocument();
    expect(rowOf("Birthday").getByText("Day and month")).toBeInTheDocument();
    expect(rowOf("Birthday").getByText("· every type")).toBeInTheDocument();
    expect(rowOf("Odd one").getByText("WEIRD")).toBeInTheDocument();
    expect(screen.queryByText("Drug licence")).not.toBeInTheDocument();
    expect(rowOf("A").getByText("300")).toBeInTheDocument();
    expect(rowOf("C").getByText("—")).toBeInTheDocument();
  });

  it("switches to another type", async () => {
    // Arrange
    const { user } = await renderSection();

    // Act
    await user.click(screen.getByRole("button", { name: /chemist/i }));

    // Assert
    expect(screen.getByRole("heading", { name: "Chemist" })).toBeInTheDocument();
    expect(screen.getByText("Drug licence")).toBeInTheDocument();
    expect(screen.queryByText("Speciality")).not.toBeInTheDocument();
    expect(screen.getByText("No categories")).toBeInTheDocument();
  });

  it("shows an empty state when there are no types or fields", async () => {
    // Arrange
    mockSetup.clientTypes = [];
    api.get.mockImplementation(() => ok([]));

    // Act
    render(<ClientTypesSection notify={jest.fn()} />);

    // Assert
    expect(screen.getByText("No client types yet")).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
  });

  it("asks for both names, then adds a client type and reloads", async () => {
    // Arrange
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: /add client type/i }));

    // Act
    await user.click(dialog().getByRole("button", { name: "Save" }));
    const warned = notify.mock.calls.slice();
    await user.type(dialog().getByLabelText(/name \(one\)/i), "Stockist");
    await user.type(dialog().getByLabelText(/name \(many\)/i), "Stockists");
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    expect(warned).toEqual([["Both names are required.", "warning"]]);
    expect(api.post).toHaveBeenCalledWith("/setup/client-types", {
      singular: "Stockist", plural: "Stockists", icon: null,
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Client type added.", "success"));
    expect(mockSetup.reload).toHaveBeenCalled();
    await waitFor(() => expect(fieldLoads()).toBe(2));
  });

  it("renames a type and explains when the save fails", async () => {
    // Arrange
    api.put.mockImplementationOnce(() => refused());
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: "Rename Doctor" }));

    // Act
    await user.type(dialog().getByLabelText(/name \(many\)/i), "!");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(notify)
      .toHaveBeenCalledWith("Could not save the client type.", "error"));
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    expect(api.put).toHaveBeenLastCalledWith("/setup/client-types/1", {
      singular: "Doctor", plural: "Doctors!", icon: "stethoscope",
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Client type saved.", "success"));
  });

  it("asks for a name, then adds a category with visits and a colour", async () => {
    // Arrange
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: /add category/i }));

    // Act
    await user.click(dialog().getByRole("button", { name: "Save" }));
    const warned = notify.mock.calls.slice();
    await user.type(dialog().getByLabelText(/^category/i), "D");
    await user.type(dialog().getByLabelText("Visits a month"), "2");
    await user.selectOptions(dialog().getByLabelText("Colour"), "teal");
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    expect(warned).toEqual([["Name is required.", "warning"]]);
    expect(api.post).toHaveBeenCalledWith("/setup/client-types/1/categories", {
      name: "D", visitsPerMonth: 2, color: "teal",
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Category added.", "success"));
  });

  it("edits a category, clearing its visits, and explains a failed save", async () => {
    // Arrange
    api.put.mockImplementationOnce(() => refused("Name is taken."));
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: "Edit A" }));

    // Act
    await user.clear(dialog().getByLabelText("Visits a month"));
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Name is taken.", "error"));
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    expect(api.put).toHaveBeenLastCalledWith("/setup/categories/11", {
      name: "A", visitsPerMonth: null, color: "purple",
    }, OWN);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Category saved.", "success"));
  });

  it("adds a field limited to the selected type", async () => {
    // Arrange
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: /add field/i }));

    // Act
    await user.type(dialog().getByLabelText(/label/i), "Region");
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Field saved.", "success"));
    expect(api.post).toHaveBeenCalledWith("/settings/custom-fields", expect.objectContaining({
      entityType: "ACCOUNT", fieldKey: "region", label: "Region", clientTypeIds: [1],
    }), expect.anything());
  });

  it("closes a dialog on Cancel", async () => {
    // Arrange
    const { user } = await renderSection();
    await user.click(screen.getByRole("button", { name: /add field/i }));

    // Act
    await user.click(dialog().getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    ["field", "Delete Speciality", "Delete Speciality?", "/settings/custom-fields/5"],
    ["category", "Delete A", "Delete A?", "/setup/categories/11"],
    ["type", "Delete Doctor", "Delete Doctor?", "/setup/client-types/1"],
  ])("deletes a %s after confirming", async (_kind, button, title, url) => {
    // Arrange
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: button }));
    const asked = screen.queryByRole("heading", { name: title }) !== null;

    // Act
    await user.click(dialog().getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(asked).toBe(true);
    expect(api.delete.mock.calls[0][0]).toBe(url);
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Deleted.", "success"));
  });

  it("explains a refused delete and closes the confirm", async () => {
    // Arrange
    api.delete.mockImplementation(() => refused("Clients still use it."));
    const { notify, user } = await renderSection();
    await user.click(screen.getByRole("button", { name: "Delete C" }));

    // Act
    await user.click(dialog().getByRole("button", { name: /yes, delete/i }));

    // Assert
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Clients still use it.", "error"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockSetup.reload).not.toHaveBeenCalled();
  });

  it("works on the company a SUPER_ADMIN chose", async () => {
    // Arrange
    const company = { companyId: 6 };
    const { notify, user } = await renderSection(6);

    // Act
    await user.click(screen.getByRole("button", { name: /add category/i }));
    await user.type(dialog().getByLabelText(/^category/i), "D");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Category added.", "success"));
    await user.click(screen.getByRole("button", { name: "Rename Doctor" }));
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Client type saved.", "success"));
    await user.click(screen.getByRole("button", { name: "Delete Speciality" }));
    await user.click(dialog().getByRole("button", { name: /yes, delete/i }));

    // Assert
    expect(mockUseCompanySetup).toHaveBeenCalledWith(6);
    expect(api.get).toHaveBeenCalledWith("/settings/custom-fields", {
      params: { ...company, entityType: "ACCOUNT", includeInactive: true },
    });
    expect(api.post).toHaveBeenCalledWith("/setup/client-types/1/categories", {
      name: "D", visitsPerMonth: null, color: null,
    }, { params: company });
    expect(api.put).toHaveBeenCalledWith("/setup/client-types/1", expect.anything(), {
      params: company,
    });
    expect(api.delete).toHaveBeenCalledWith("/settings/custom-fields/5", { params: company });
  });

  it("adds a field to the chosen company's type", async () => {
    // Arrange
    const { notify, user } = await renderSection(6);
    await user.click(screen.getByRole("button", { name: /add field/i }));

    // Act
    await user.type(dialog().getByLabelText(/label/i), "Region");
    await user.click(dialog().getByRole("button", { name: "Save" }));

    // Assert
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Field saved.", "success"));
    expect(api.post).toHaveBeenCalledWith(
      "/settings/custom-fields",
      expect.objectContaining({ companyId: 6, clientTypeIds: [1] }),
      { params: { companyId: 6 } },
    );
  });
});
