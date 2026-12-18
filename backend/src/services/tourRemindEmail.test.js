/* eslint-disable @stylistic/max-len -- readable expected texts */
const { tourRemindEmail, monthLabel } = require("./tourRemindEmail");

describe("tourRemindEmail", () => {
  it("names the plan, month and deadline and escapes names", () => {
    // Act
    const email = tourRemindEmail({
      personName: "Eve <b>",
      reminderName: "Max",
      companyName: "Globex & Co",
      planLabel: "Tour program",
      month: "2027-01",
      deadline: "2026-12-25",
    });

    // Assert
    expect(email.subject).toBe("Please send your tour program for January 2027");
    expect(email.text).toContain("Max reminds you to send your tour program for January 2027 (due 25 Dec).");
    expect(email.text).toContain("/dashboard/tour-program");
    expect(email.html).toContain("Eve &lt;b&gt;");
    expect(email.html).toContain("Globex &amp; Co");
    expect(email.html).not.toContain("<b>");
    expect(monthLabel("2027-02")).toBe("February 2027");
  });
});
