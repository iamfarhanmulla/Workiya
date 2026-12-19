import {
  approveBody, compareRows, copyChoices, effectText, historyLines, newClientBody, rejectBody,
} from "./reviewModel";

const REQUEST = { requestedBy: { id: 3, name: "Arjun Mehta" }, visitCount: 0, type: "NEW" };
const CLIENT = {
  name: "Kavita Reddy",
  phoneNumber: "98450 12345",
  areaName: "Indiranagar",
  categoryId: 4,
  categoryName: "Core",
  address: "100 Feet Road",
};
const CANDIDATE = {
  id: 21,
  name: "Kavitha Reddy",
  phone: "+91 98450-12345",
  area: "Indiranagar",
  category: "B",
  ownerName: "Arjun Mehta",
  visitsThisMonth: 2,
};

describe("reviewModel", () => {
  it("tints matching fields and highlights different ones", () => {
    // Arrange / Act
    const rows = compareRows(REQUEST, CLIENT, CANDIDATE, "Patch");
    // Assert
    expect(rows.map((r) => [r.key, r.tone])).toEqual([
      ["name", "new"], ["phone", "same"], ["area", "same"], ["category", "new"],
      ["owner", ""], ["visits", ""],
    ]);
    expect(rows[2].label).toBe("Patch");
    expect(rows[5]).toMatchObject({ asked: "None yet", existing: "2 visits this month" });
  });

  it("offers to copy only what the existing client lacks or has differently", () => {
    // Arrange / Act
    const choices = copyChoices(CLIENT, CANDIDATE);
    // Assert
    expect(choices.map((c) => c.field)).toEqual(["categoryId", "address"]);
  });

  it("keeps the existing client (merge) or approves with corrected details", () => {
    // Arrange
    const base = { categoryId: 4, areaId: 7 };
    // Act
    const merge = newClientBody({
      choice: "SAME", candidate: CANDIDATE, copy: ["address"], note: " Same person ",
    });
    const approve = newClientBody({
      choice: "NEW", candidate: CANDIDATE, edits: { categoryId: "5", areaId: 7 }, base,
    });
    const plain = newClientBody({ choice: "NEW", edits: { categoryId: 4, areaId: "7" }, base });
    // Assert
    expect(merge).toEqual({
      decision: "MERGE", mergeIntoAccountId: 21, applyToExisting: ["address"], note: "Same person",
    });
    expect(approve).toEqual({ decision: "APPROVE", edits: { categoryId: 5 } });
    expect(plain).toEqual({ decision: "APPROVE" });
  });

  it("approves all or some fields and needs a note to reject", () => {
    // Arrange
    const asked = ["categoryId", "phoneNumber"];
    // Act
    const all = approveBody(asked, asked);
    const some = approveBody(asked, ["categoryId"], "Only the category");
    // Assert
    expect(all).toEqual({ decision: "APPROVE" });
    expect(some).toEqual({
      decision: "APPROVE", fields: ["categoryId"], note: "Only the category",
    });
    expect(rejectBody("  ")).toBeNull();
    expect(rejectBody("Duplicate")).toEqual({ decision: "REJECT", note: "Duplicate" });
  });

  it("explains the effect on visits and the client's history", () => {
    // Arrange
    const effect = { plannedVisitsAffected: [{ date: "2027-01-20" }] };
    const history = {
      requests: [{
        type: "EDIT",
        status: "APPROVED",
        sentAt: "2026-08-03T10:00:00Z",
        requestedBy: { name: "Nandini" },
        decidedBy: { name: "Sanjay" },
      }],
      visitsLast6Months: 19,
      monthsWithVisits: 6,
    };
    // Act
    const removal = effectText({ type: "REMOVE" }, effect);
    const change = effectText({ type: "EDIT" }, { visitsNeededFrom: 2, visitsNeededTo: 3 });
    const lines = historyLines(history).map((l) => l.text);
    // Assert
    expect(removal).toBe("1 planned visit is dropped from the plan (20 Jan). Past visits stay"
      + " in reports.");
    expect(change).toBe("The new category needs 3 visits a month instead of 2.");
    expect(lines).toEqual([
      "3 Aug · Change asked by Nandini, approved by Sanjay",
      "19 visits in the last 6 months, in 6 months",
    ]);
  });
});
