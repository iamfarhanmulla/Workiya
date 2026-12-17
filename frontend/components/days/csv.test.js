import { csvCell, downloadCsv, toCsv } from "./csv";

describe("csvCell", () => {
  it("quotes commas, quotes and line breaks, and defuses formulas", () => {
    // Arrange / Act / Assert
    expect(csvCell("Thane, West")).toBe("\"Thane, West\"");
    expect(csvCell("say \"hi\"")).toBe("\"say \"\"hi\"\"\"");
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell(null)).toBe("");
    expect(csvCell(42)).toBe("42");
  });
});

describe("toCsv", () => {
  it("writes a header line and one line per row", () => {
    // Arrange
    const columns = [{ label: "Name", value: (r) => r.name }, { label: "Km", value: (r) => r.km }];

    // Act
    const csv = toCsv([{ name: "Asha", km: 4.5 }, { name: "Ravi, K", km: null }], columns);

    // Assert
    expect(csv).toBe("Name,Km\r\nAsha,4.5\r\n\"Ravi, K\",");
  });
});

describe("downloadCsv", () => {
  it("clicks a temporary download link and frees the file", () => {
    // Arrange
    URL.createObjectURL = jest.fn(() => "blob:1");
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    // Act
    downloadCsv("a.csv", "x");

    // Assert
    expect(click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
    expect(document.querySelector("a[download]")).toBeNull();
    click.mockRestore();
  });
});
