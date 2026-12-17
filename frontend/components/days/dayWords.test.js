import dayWords from "./dayWords";

describe("dayWords", () => {
  it("uses the company's words when it has them", () => {
    // Arrange
    const t = (key) => ({ "dailyReport.singular": "DCR", "dailyReport.plural": "DCRs" }[key]);

    // Act / Assert
    expect(dayWords(t)).toEqual({ singular: "DCR", plural: "DCRs" });
  });

  it("falls back to the default words while the keys are missing", () => {
    // Act / Assert
    expect(dayWords((key) => key)).toEqual({ singular: "Daily report", plural: "Daily reports" });
    expect(dayWords(() => undefined).plural).toBe("Daily reports");
    expect(dayWords(null).singular).toBe("Daily report");
  });
});
