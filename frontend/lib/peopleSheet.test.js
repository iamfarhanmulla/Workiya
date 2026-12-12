import { parseCsv, readPeopleFile, rowsFromSheet } from "./peopleSheet";

const mockReadXlsx = jest.fn();
jest.mock("read-excel-file/browser", () => ({
  __esModule: true,
  default: (...args) => mockReadXlsx(...args),
}));

const PERSON = ["A", "", "a@b.co", "", "Employee", ""];
const HEADER = ["First name *", "Last name", "Email *", "Phone", "Role *", "Manager email"];

function fileOf(name, content = "", size = 0) {
  const file = new File([content], name);
  if (size) Object.defineProperty(file, "size", { value: size });
  file.text = () => Promise.resolve(content);
  return file;
}

describe("peopleSheet", () => {
  it("reads rows under the header by column name, with sheet row numbers", () => {
    // Arrange
    const data = [
      ["WorKiya people"],
      ["Role", "EMAIL", "First Name", "Manager"],
      ["Employee", "kiran@acme.test", "Kiran", "ravi@acme.test"],
      [null, "", "", ""],
      ["Manager", "ravi@acme.test", "Ravi", null],
    ];

    // Act
    const { rows, error } = rowsFromSheet(data);

    // Assert
    expect(error).toBe("");
    expect(rows).toEqual([
      {
        row: 3,
        firstName: "Kiran",
        lastName: "",
        email: "kiran@acme.test",
        phone: "",
        role: "Employee",
        managerEmail: "ravi@acme.test",
        designation: "",
        hq: "",
      },
      {
        row: 5,
        firstName: "Ravi",
        lastName: "",
        email: "ravi@acme.test",
        phone: "",
        role: "Manager",
        managerEmail: "",
        designation: "",
        hq: "",
      },
    ]);
  });

  it.each([
    ["no Email column", [["Name"], ["Asha"]], /No header row/],
    ["no people", [HEADER, ["", "", "", "", "", ""]], /no people/],
    ["too many people", [HEADER, ...Array(501).fill(PERSON)], /501 people/],
  ])("explains a sheet with %s", (_label, data, message) => {
    // Act
    const { rows, error } = rowsFromSheet(data);

    // Assert
    expect(rows).toEqual([]);
    expect(error).toMatch(message);
  });

  it("parses CSV with quotes, escaped quotes, semicolons and CRLF", () => {
    // Act
    const commas = parseCsv('﻿name,note\r\n"Rao, Asha","said ""hi"""\r\nRavi,x');
    const semicolons = parseCsv("a;b\n1;2");

    // Assert
    expect(commas).toEqual([["name", "note"], ["Rao, Asha", 'said "hi"'], ["Ravi", "x"]]);
    expect(semicolons).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("reads a CSV file and an .xlsx file's People sheet", async () => {
    // Arrange
    mockReadXlsx.mockResolvedValue([
      { sheet: "Instructions", data: [["x"]] },
      { sheet: "People", data: [HEADER, ["Asha", "Rao", "asha@acme.test", "", "Employee", ""]] },
    ]);
    const csv = `${HEADER.join(",")}\nNeha,Singh,neha@acme.test,,Employee,`;

    // Act
    const fromCsv = await readPeopleFile(fileOf("team.csv", csv));
    const fromXlsx = await readPeopleFile(fileOf("team.xlsx"));

    // Assert
    expect(fromCsv.rows[0]).toMatchObject({ row: 2, firstName: "Neha", email: "neha@acme.test" });
    expect(fromXlsx.rows[0]).toMatchObject({ row: 2, firstName: "Asha", lastName: "Rao" });
  });

  it.each([
    ["the wrong type", fileOf("team.pdf"), /\.xlsx or \.csv/],
    ["a file over 2 MB", fileOf("team.xlsx", "", 3 * 1024 * 1024), /2 MB/],
  ])("refuses %s", async (_label, file, message) => {
    // Act
    const { error } = await readPeopleFile(file);

    // Assert
    expect(error).toMatch(message);
  });

  it("explains a file the reader cannot open", async () => {
    // Arrange
    mockReadXlsx.mockRejectedValue(new Error("corrupt"));

    // Act
    const { error } = await readPeopleFile(fileOf("team.xlsx"));

    // Assert
    expect(error).toMatch(/could not be read/);
  });
});
