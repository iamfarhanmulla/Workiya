import { act, renderHook, waitFor } from "@testing-library/react";
import { api } from "@/lib/apiClient";
import useClientImport, { CLIENT_BATCH, runClientImport } from "./useClientImport";

jest.mock("@/lib/apiClient", () => ({
  ...jest.requireActual("@/lib/apiClient"),
  api: { get: jest.fn(), post: jest.fn() },
}));

const ok = (data) => Promise.resolve({ data: { success: true, data } });
const LABELS = { "branch.singular": "HQ", "area.singular": "Area" };
const t = (key) => LABELS[key];
const DOCTOR = {
  id: 1, singular: "Doctor", plural: "Doctors", categories: [{ id: 7, name: "Core" }],
};
const SETUP = { clientTypes: [DOCTOR], features: { territory: true } };
const AREAS = [{ id: 11, name: "Andheri", branchName: "Mumbai" }];
const FIELDS = [
  {
    fieldKey: "speciality", label: "Speciality", dataType: "TEXT", clientTypeIds: [1],
  },
  { fieldKey: "notes", label: "Notes", dataType: "TEXT" },
  {
    fieldKey: "beds", label: "Beds", dataType: "NUMBER", clientTypeIds: [2],
  },
];

function csvFile(name, content) {
  const file = new File([content], name);
  file.text = () => Promise.resolve(content);
  return file;
}

const readyRow = (n, newArea) => ({
  sheet: "Doctors",
  row: n + 1,
  name: `C${n}`,
  payload: { name: `C${n}`, areaId: newArea ? null : 11 },
  newArea,
});

describe("runClientImport", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates the new areas, imports in batches and maps skipped rows back", async () => {
    // Arrange
    const kothrud = { name: "Kothrud", branchName: "Pune" };
    const ready = Array.from(
      { length: CLIENT_BATCH + 2 },
      (_, i) => readyRow(i, i === 1 ? kothrud : undefined),
    );
    api.post.mockImplementation((url, body) => {
      if (url === "/accounts/import/areas") {
        return ok([{ id: 40, name: "KOTHRUD", branchName: "pune" }]);
      }
      const skipped = body.rows.length === 2
        ? [{ row: CLIENT_BATCH + 2, problem: "Already in WorKiya." }] : [];
      return ok({ imported: body.rows.length - skipped.length, skipped });
    });
    const onProgress = jest.fn();

    // Act
    const result = await runClientImport(ready, [kothrud], onProgress);

    // Assert
    expect(api.post).toHaveBeenCalledWith("/accounts/import/areas", { areas: [kothrud] });
    const batches = api.post.mock.calls.filter(([url]) => url === "/accounts/import");
    expect(batches.map(([, body]) => body.rows.length)).toEqual([CLIENT_BATCH, 2]);
    expect(batches[0][1].rows[1]).toEqual({ name: "C1", areaId: 40, row: 2 });
    expect(batches[0][1].rows[0]).toEqual({ name: "C0", areaId: 11, row: 1 });
    expect(result).toEqual({
      imported: CLIENT_BATCH + 1,
      skipped: [{
        sheet: "Doctors",
        row: CLIENT_BATCH + 2,
        name: `C${CLIENT_BATCH + 1}`,
        problem: "Already in WorKiya.",
      }],
    });
    expect(onProgress).toHaveBeenNthCalledWith(1, { label: "Creating areas…", done: 0, total: 1 });
    expect(onProgress).toHaveBeenLastCalledWith({
      label: "Done", done: CLIENT_BATCH + 2, total: CLIENT_BATCH + 2,
    });
  });

  it("imports into the company a SUPER_ADMIN chose", async () => {
    // Arrange
    const kothrud = { branchName: "Pune", name: "Kothrud" };
    api.post.mockImplementation((url) => (url === "/accounts/import/areas"
      ? ok([{ ...kothrud, id: 31 }])
      : ok({ imported: 1, skipped: [] })));

    // Act
    await runClientImport([readyRow(0)], [kothrud], jest.fn(), 5);

    // Assert
    expect(api.post).toHaveBeenCalledWith(
      "/accounts/import/areas",
      { companyId: 5, areas: [kothrud] },
    );
    expect(api.post).toHaveBeenCalledWith(
      "/accounts/import",
      expect.objectContaining({ companyId: 5 }),
    );
  });

  it("skips the area step when there is nothing to create", async () => {
    // Arrange
    api.post.mockImplementation(() => ok({ imported: 1, skipped: [] }));

    // Act
    const result = await runClientImport([readyRow(0)], [], jest.fn());

    // Assert
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ imported: 1, skipped: [] });
  });
});

describe("useClientImport", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockImplementation(() => ok(AREAS));
  });

  async function renderFlow() {
    const hook = renderHook(() => useClientImport({ setup: SETUP, fields: FIELDS, t }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/territory/areas", { params: {} }));
    return hook;
  }

  it("reads the file, checks it against the areas and matches spellings", async () => {
    // Arrange
    const { result } = await renderFlow();
    const csv = "Type,Name,Area,HQ,Category,Speciality,Notes\n"
      + "Doctors,Dr Asha,Andheri,Mumbai,Core,Cardio,ok\n"
      + "Doctors,Dr Ravi,Kothrud,Pune,Gold,,\n";

    // Act
    await act(() => result.current.choose(csvFile("clients.csv", csv)));
    const before = result.current.check.summary;
    act(() => result.current.setMatch("category:1|gold", 7));
    const matched = result.current.check.summary;
    act(() => result.current.setMatch("category:1|gold", undefined));

    // Assert
    expect(result.current.step).toBe("check");
    expect(result.current.file.name).toBe("clients.csv");
    expect(before).toEqual({
      total: 2, ready: 1, problems: 1, newAreas: 1,
    });
    expect(matched).toMatchObject({ ready: 2, problems: 0 });
    expect(result.current.matches).toEqual({});
    expect(result.current.check.rows[0].payload).toMatchObject({
      areaId: 11, categoryId: 7, extraFields: { speciality: "Cardio", notes: "ok" },
    });
  });

  it("shows the reading error and stays on the upload step", async () => {
    // Arrange
    const { result } = await renderFlow();

    // Act
    await act(() => result.current.choose(csvFile("clients.pdf", "")));
    const wrongType = result.current.error;
    await act(() => result.current.choose(csvFile("clients.csv", "Area\nAndheri")));

    // Assert
    expect(wrongType).toMatch(/\.xlsx or \.csv/);
    expect(result.current.error).toMatch(/No clients found/);
    expect(result.current.step).toBe("upload");
  });

  it("imports the ready rows and lists the rows left behind", async () => {
    // Arrange
    api.post.mockImplementation(() => ok({ imported: 1, skipped: [] }));
    const { result } = await renderFlow();
    const csv = "Type,Name,Area\nDoctor,Dr Asha,Andheri\nDoctor,,Andheri\nVet,Paws,Andheri\n";
    await act(() => result.current.choose(csvFile("clients.csv", csv)));

    // Act
    await act(() => result.current.start());

    // Assert
    expect(api.post).toHaveBeenCalledWith("/accounts/import", {
      rows: [expect.objectContaining({ name: "Dr Asha", areaId: 11, row: 1 })],
    });
    expect(result.current.step).toBe("done");
    expect(result.current.progress).toEqual({ label: "Done", done: 1, total: 1 });
    expect(result.current.result).toMatchObject({ imported: 1, skipped: [] });
    expect(result.current.result.notImported.map((r) => r.problem)).toEqual([
      "Name is missing.", "Unknown client type: use the sheet names.",
    ]);
  });

  it("goes back to the check step with the server's message when the import stops", async () => {
    // Arrange
    api.post.mockRejectedValue(Object.assign(new Error("x"), {
      response: { status: 400, data: { message: "Area not found." } },
    }));
    const { result } = await renderFlow();
    const file = csvFile("c.csv", "Type,Name,Area\nDoctor,Dr Asha,Andheri");
    await act(() => result.current.choose(file));

    // Act
    await act(() => result.current.start());
    const afterError = result.current.step;
    act(() => result.current.back());

    // Assert
    expect(afterError).toBe("check");
    expect(result.current.error).toBe("Area not found.");
    expect(result.current.step).toBe("upload");
  });
});
