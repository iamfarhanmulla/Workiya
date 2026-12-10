import {
  MAX_CLIENT_ROWS,
  baseColumns,
  collectRows,
  downloadClientProblems,
  downloadClientTemplate,
  fieldColumns,
  norm,
  readClientWorkbook,
  rowsOf,
  typeOfSheet,
} from "./clientSheet";

const mockReadXlsx = jest.fn();
jest.mock("read-excel-file/browser", () => ({
  __esModule: true,
  default: (...args) => mockReadXlsx(...args),
}));

const mockToFile = jest.fn(() => Promise.resolve());
const mockWriteXlsx = jest.fn(() => ({ toFile: mockToFile }));
jest.mock("write-excel-file/browser", () => ({
  __esModule: true,
  default: (...args) => mockWriteXlsx(...args),
}));

const LABELS = { "branch.singular": "HQ", "area.singular": "Patch" };
const t = (key) => LABELS[key];
const DOCTOR = {
  id: 1, singular: "Doctor", plural: "Doctors", categories: [],
};
const CHEMIST = {
  id: 2, singular: "Chemist", plural: "Chemists", categories: [],
};
const TYPES = [DOCTOR, CHEMIST];
const SPECIALITY = {
  fieldKey: "speciality", label: "Speciality", isRequired: true, dataType: "TEXT",
};
const columnsOf = (type) => [
  ...baseColumns(t), ...fieldColumns(type?.id === 1 ? [SPECIALITY] : []),
];

function fileOf(name, content = "", size = 0) {
  const file = new File([content], name);
  if (size) Object.defineProperty(file, "size", { value: size });
  file.text = () => Promise.resolve(content);
  return file;
}

describe("clientSheet columns", () => {
  it("normalises text to lower-case letters and digits", () => {
    // Act / Assert
    expect(norm(" Super-Core 1 ")).toBe("supercore1");
    expect(norm(null)).toBe("");
    expect(norm(undefined)).toBe("");
  });

  it("names the base columns with the company's terms", () => {
    // Act
    const columns = baseColumns(t);

    // Assert
    expect(columns[0]).toMatchObject({ key: "name", title: "Name *" });
    expect(columns.find((c) => c.key === "area")).toMatchObject({
      title: "Patch *", names: expect.arrayContaining(["patch", "beat"]),
    });
    expect(columns.find((c) => c.key === "branch").title).toBe("HQ *");
  });

  it("marks required custom fields and accepts their label or key as header", () => {
    // Arrange
    const optional = { fieldKey: "dob", label: "Date of birth", isRequired: false };

    // Act
    const [required, plain] = fieldColumns([SPECIALITY, optional]);

    // Assert
    expect(required).toEqual({
      key: "field:speciality",
      title: "Speciality *",
      names: ["speciality", "speciality"],
      field: SPECIALITY,
    });
    expect(plain).toMatchObject({ title: "Date of birth", names: ["dateofbirth", "dob"] });
  });
});

describe("rowsOf", () => {
  it("reads rows under the header by column name, keeps the Type column and skips blanks", () => {
    // Arrange
    const when = new Date(Date.UTC(1975, 6, 14));
    const data = [
      ["Clients"],
      ["Type", "Doctor Name *", "PATCH", "Mobile No", "Speciality"],
      ["Doctor", " Dr Asha ", "Andheri", 98200, when],
      [null, "", null, "", ""],
      null,
      ["Chemist", "Care Pharmacy"],
    ];

    // Act
    const rows = rowsOf(data, columnsOf(DOCTOR));

    // Assert
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      row: 3,
      values: expect.objectContaining({
        type: "Doctor",
        name: "Dr Asha",
        area: "Andheri",
        phoneNumber: "98200",
        email: "",
        "field:speciality": when,
      }),
    });
    expect(rows[1]).toMatchObject({ row: 6, values: { type: "Chemist", name: "Care Pharmacy" } });
  });

  it("returns null when no row has a Name column", () => {
    // Act
    const rows = rowsOf([["Doctor", "Area"], ["x", "y"]], columnsOf(null));

    // Assert
    expect(rows).toBeNull();
  });
});

describe("typeOfSheet", () => {
  it.each([
    ["Doctors", DOCTOR],
    ["doctor", DOCTOR],
    [" CHEMISTS ", CHEMIST],
    ["Stockists", null],
  ])("finds the type for sheet %s", (name, expected) => {
    // Act / Assert
    expect(typeOfSheet(name, TYPES)).toBe(expected);
  });
});

describe("readClientWorkbook", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reads a CSV file as one unnamed sheet", async () => {
    // Act
    const book = await readClientWorkbook(fileOf("clients.CSV", "Name,Area\nAsha,Andheri"));

    // Assert
    expect(book).toEqual({ sheets: [{ name: "", data: [["Name", "Area"], ["Asha", "Andheri"]] }] });
  });

  it("reads every sheet of an .xlsx file", async () => {
    // Arrange
    mockReadXlsx.mockResolvedValue([{ sheet: "Doctors", data: [["Name"]] }]);

    // Act
    const book = await readClientWorkbook(fileOf("clients.xlsx"));

    // Assert
    expect(book).toEqual({ sheets: [{ name: "Doctors", data: [["Name"]] }] });
  });

  it.each([
    ["a file over 5 MB", fileOf("c.xlsx", "", 6 * 1024 * 1024), /5 MB/],
    ["another file type", fileOf("c.pdf"), /\.xlsx or \.csv/],
  ])("refuses %s", async (_label, file, message) => {
    // Act
    const { error } = await readClientWorkbook(file);

    // Assert
    expect(error).toMatch(message);
  });

  it("explains a file the reader cannot open", async () => {
    // Arrange
    mockReadXlsx.mockRejectedValue(new Error("corrupt"));

    // Act
    const { error } = await readClientWorkbook(fileOf("c.xlsx"));

    // Assert
    expect(error).toMatch(/could not be read/);
  });
});

describe("collectRows", () => {
  it("takes the type from the sheet name, or from the Type column of other sheets", () => {
    // Arrange
    const sheets = [
      { name: "Instructions", data: [["Name"], ["ignored"]] },
      { name: "Doctors", data: [["Name", "Speciality"], ["Asha", "Cardio"]] },
      { name: "", data: [["Type", "Name"], ["chemists", "Care"], ["Vets", "Paws"]] },
    ];

    // Act
    const { rows, error } = collectRows(sheets, TYPES, columnsOf);

    // Assert
    expect(error).toBe("");
    expect(rows).toEqual([
      {
        sheet: "Doctors",
        row: 2,
        typeId: 1,
        values: expect.objectContaining({ "field:speciality": "Cardio" }),
      },
      {
        sheet: "Sheet", row: 2, typeId: 2, values: expect.objectContaining({ name: "Care" }),
      },
      {
        sheet: "Sheet", row: 3, typeId: null, values: expect.objectContaining({ name: "Paws" }),
      },
    ]);
  });

  it("explains a workbook without clients", () => {
    // Act
    const { rows, error } = collectRows([{ name: "Doctors", data: [["Area"]] }], TYPES, columnsOf);

    // Assert
    expect(rows).toEqual([]);
    expect(error).toMatch(/No clients found/);
  });

  it("refuses more than the maximum number of clients", () => {
    // Arrange
    const data = [["Name"], ...Array.from({ length: MAX_CLIENT_ROWS + 1 }, (_, i) => [`C${i}`])];

    // Act
    const { rows, error } = collectRows([{ name: "Doctors", data }], TYPES, columnsOf);

    // Assert
    expect(rows).toEqual([]);
    expect(error).toBe(`The file has ${MAX_CLIENT_ROWS + 1} clients; import at most 10000.`);
  });
});

describe("downloads", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("writes a template with one sheet per type plus the instructions", async () => {
    // Arrange
    const longType = { ...CHEMIST, plural: "C".repeat(40) };

    // Act
    const fieldsOf = (type) => (type.id === 1 ? [SPECIALITY] : []);
    await downloadClientTemplate([DOCTOR, longType], fieldsOf, t);

    // Assert
    const [sheets] = mockWriteXlsx.mock.calls[0];
    expect(sheets.map((s) => s.sheet)).toEqual(["Doctors", "C".repeat(31), "Instructions"]);
    expect(sheets[0].data[0].map((c) => c.value)).toEqual(expect.arrayContaining([
      "Name *", "Patch *", "HQ *", "Speciality *",
    ]));
    expect(sheets[1].data[0].map((c) => c.value)).not.toContain("Speciality *");
    expect(sheets[2].data[2][0]).toMatch(/Name and Patch are required.*a new patch/);
    expect(mockToFile).toHaveBeenCalledWith("WorKiya clients template.xlsx");
  });

  it("writes the problem rows grouped by sheet", async () => {
    // Arrange
    const problems = [
      {
        sheet: "Doctors", row: 3, name: "Asha", problem: "Name is missing.",
      },
      {
        sheet: "Chemists", row: 2, name: "Care", problem: "Same as row 1.",
      },
      {
        sheet: "Doctors", row: 9, name: "Ravi", problem: "Email is not valid.",
      },
    ];

    // Act
    await downloadClientProblems(problems);

    // Assert
    const [sheets] = mockWriteXlsx.mock.calls[0];
    expect(sheets.map((s) => s.sheet)).toEqual(["Doctors", "Chemists"]);
    expect(sheets[0].data.slice(1)).toEqual([
      [3, "Asha", "Name is missing."], [9, "Ravi", "Email is not valid."],
    ]);
    expect(mockToFile).toHaveBeenCalledWith("WorKiya client import problems.xlsx");
  });
});
