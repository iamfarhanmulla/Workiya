import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "@/lib/apiClient";
import { downloadClientProblems, downloadClientTemplate } from "@/lib/clientSheet";
import ClientImportModal from "./ClientImportModal";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("@/lib/clientSheet", () => ({
  ...jest.requireActual("@/lib/clientSheet"),
  downloadClientTemplate: jest.fn(),
  downloadClientProblems: jest.fn(),
}));

const DOCTOR = {
  id: 1, singular: "Doctor", plural: "Doctors", categories: [],
};
const CHEMIST = {
  id: 2, singular: "Chemist", plural: "Chemists", categories: [],
};
const mockSetup = { clientTypes: [DOCTOR, CHEMIST], features: { territory: true } };
jest.mock("@/hooks/useCompanySetup", () => ({ useCompanySetup: () => mockSetup }));

const LABELS = {
  "area.singular": "Area",
  "area.plural": "Areas",
  "branch.singular": "HQ",
  "branch.plural": "HQs",
};
jest.mock("@/hooks/useTerminology", () => ({
  useTerminology: () => ({ t: (key) => LABELS[key] }),
}));

const mockFields = { fields: undefined };
const SPECIALITY = {
  fieldKey: "speciality", label: "Speciality", dataType: "TEXT", clientTypeIds: [1],
};
jest.mock("@/hooks/useCustomFields", () => ({ useCustomFields: () => mockFields }));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
const CSV = "Type,Name,Area\nDoctor,Dr Asha,Andheri\nDoctor,,Andheri\n";

function csvFile(content = CSV) {
  const file = new File([content], "clients.csv");
  file.text = () => Promise.resolve(content);
  return file;
}

async function openAndCheck(user, props = {}) {
  render(<ClientImportModal onClose={jest.fn()} onDone={jest.fn()} {...props} />);
  await user.upload(screen.getByLabelText("Choose a file"), csvFile());
  await screen.findByRole("heading", { name: "Check before importing" });
}

describe("ClientImportModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFields.fields = undefined;
    api.get.mockImplementation(() => ok([{ id: 11, name: "Andheri", branchName: "Mumbai" }]));
  });

  it("offers the template with a sheet per client type and the company's fields", async () => {
    // Arrange
    mockFields.fields = [SPECIALITY];
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(<ClientImportModal onClose={onClose} onDone={jest.fn()} />);

    // Act
    await user.click(screen.getByRole("button", { name: /download template/i }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Assert
    expect(screen.getByRole("heading", { name: "Import clients from Excel" })).toBeInTheDocument();
    expect(screen.getByText(/One sheet each: Doctors, Chemists\./)).toBeInTheDocument();
    expect(screen.getByText("New areas and HQs in the file are created for you."))
      .toBeInTheDocument();
    expect(screen.getByText(/up to 10,000 clients per file/)).toBeInTheDocument();
    const [types, fieldsOf] = downloadClientTemplate.mock.calls[0];
    expect(types).toEqual([DOCTOR, CHEMIST]);
    expect(fieldsOf(DOCTOR)).toEqual([SPECIALITY]);
    expect(fieldsOf(CHEMIST)).toEqual([]);
    expect(onClose).toHaveBeenCalled();
  });

  it("shows why a file cannot be used", async () => {
    // Arrange
    const user = userEvent.setup({ applyAccept: false });
    render(<ClientImportModal onClose={jest.fn()} onDone={jest.fn()} />);

    // Act
    await user.upload(screen.getByLabelText("Choose a file"), new File(["x"], "clients.pdf"));

    // Assert
    expect(await screen.findByText("Choose an .xlsx or .csv file.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Import clients from Excel" })).toBeInTheDocument();
  });

  it("checks the file, imports the ready rows and offers the rows left behind", async () => {
    // Arrange
    api.post.mockImplementation(() => ok({ imported: 1, skipped: [] }));
    const onDone = jest.fn();
    const user = userEvent.setup();
    await openAndCheck(user, { onDone });

    // Act
    const sub = screen.getByText("clients.csv · 2 rows");
    await user.click(screen.getByRole("button", { name: "Import 1 clients" }));
    await screen.findByRole("heading", { name: "Import finished" });
    await user.click(screen.getByRole("button", { name: /download them with the reasons/i }));
    await user.click(screen.getByRole("button", { name: "View clients" }));

    // Assert
    expect(sub).toBeInTheDocument();
    expect(screen.getByText("1 clients imported")).toBeInTheDocument();
    expect(screen.getByText("1 rows were not imported.")).toBeInTheDocument();
    expect(downloadClientProblems).toHaveBeenCalledWith([
      expect.objectContaining({ row: 3, problem: "Name is missing." }),
    ]);
    expect(onDone).toHaveBeenCalled();
  });

  it("shows progress while importing and cannot be closed then", async () => {
    // Arrange
    let finish;
    api.post.mockImplementation(() => new Promise((resolve) => {
      finish = () => resolve({ data: { data: { imported: 1, skipped: [] } } });
    }));
    const onClose = jest.fn();
    const user = userEvent.setup();
    await openAndCheck(user, { onClose });

    // Act
    await user.click(screen.getByRole("button", { name: "Import 1 clients" }));
    const status = await screen.findByRole("status");
    await user.keyboard("{Escape}");
    finish();

    // Assert
    expect(status).toHaveTextContent("Importing clients…");
    expect(status).toHaveTextContent("0 of 1");
    expect(screen.getByRole("heading", { name: "Importing…" })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText("1 clients imported")).toBeInTheDocument();
    expect(screen.getByText("1 rows were not imported.")).toBeInTheDocument();
  });

  it("goes back to choose another file, and cannot import when nothing is ready", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ClientImportModal onClose={jest.fn()} onDone={jest.fn()} />);
    const vetsOnly = csvFile("Type,Name,Area\nVet,Paws,X");
    await user.upload(screen.getByLabelText("Choose a file"), vetsOnly);
    await screen.findByRole("heading", { name: "Check before importing" });

    // Act
    const importButton = screen.getByRole("button", { name: "Import 0 clients" });
    await user.click(screen.getByRole("button", { name: "Back" }));

    // Assert
    expect(importButton).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Import clients from Excel" })).toBeInTheDocument();
  });
});
