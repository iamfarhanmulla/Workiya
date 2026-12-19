import {
  askProblem, blankAsk, changedKeys, dupInput, fromAccount, toFields, visitsFor, withType,
  worthChecking,
} from "./askForm";

const ACCOUNT = {
  id: 9,
  name: "Asha Clinic",
  phoneNumber: "98450 22314",
  email: null,
  address: "12 Main Road",
  city: "Pune",
  clientTypeId: 1,
  categoryId: 3,
  areaId: 7,
  extraFields: { speciality: "Paediatrics" },
};

describe("askForm", () => {
  it("finds only the fields that changed, custom fields included", () => {
    // Arrange
    const base = fromAccount(ACCOUNT);
    const form = {
      ...base, categoryId: "4", phoneNumber: " 98450 22314 ", extraFields: { speciality: "ENT" },
    };
    // Act
    const keys = changedKeys(base, form);
    // Assert
    expect(keys).toEqual(["categoryId", "extraFields"]);
  });

  it("sends ids as numbers, blanks as null and only the asked keys", () => {
    // Arrange
    const form = {
      ...fromAccount(ACCOUNT), categoryId: "4", email: "", extraFields: { speciality: "ENT" },
    };
    const fields = [{ fieldKey: "speciality", clientTypeIds: [1] }];
    // Act
    const some = toFields(form, fields, ["categoryId", "email", "extraFields"]);
    const all = toFields(blankAsk({ name: " New one " }), []);
    // Assert
    expect(some).toEqual({ categoryId: 4, email: null, extraFields: { speciality: "ENT" } });
    expect(all).toMatchObject({ name: "New one", areaId: null, clientTypeId: null });
  });

  it("asks the server about duplicates only when there is enough to go on", () => {
    // Arrange
    const short = dupInput(blankAsk({ name: "As" }));
    const named = dupInput({ ...blankAsk({ name: "Asha" }), areaId: "7" }, 9);
    const phoned = dupInput({ ...blankAsk(), phoneNumber: "98450 2" });
    // Act
    const answers = [short, named, phoned].map(worthChecking);
    // Assert
    expect(answers).toEqual([false, true, true]);
    expect(named).toEqual({
      name: "Asha", phoneNumber: null, areaId: 7, clientTypeId: null, excludeAccountId: 9,
    });
  });

  it("says what is missing before sending", () => {
    // Arrange
    const form = blankAsk({ name: "Asha" });
    // Act
    const noName = askProblem(blankAsk(), {});
    const noArea = askProblem(form, { areaRequired: true });
    const noReason = askProblem({ ...form, areaId: "7" }, { reasonRequired: true, reason: " " });
    const fine = askProblem(form, { reasonRequired: true, reason: "Moved" });
    // Assert
    expect([noName, noArea, noReason, fine]).toEqual([
      "Name is required.", "Choose the area.", "Say why it changes.", "",
    ]);
  });

  it("falls back to the first client type and reads category visits", () => {
    // Arrange
    const types = [{ id: 2 }, { id: 5 }];
    const categories = [{ id: 3, visitsPerMonth: 2 }, { id: 4 }];
    // Act
    const typed = withType(blankAsk(), types);
    const kept = withType(blankAsk({ clientTypeId: 5 }), types);
    // Assert
    expect(typed.clientTypeId).toBe("2");
    expect(kept.clientTypeId).toBe("5");
    expect([visitsFor(categories, "3"), visitsFor(categories, 4)]).toEqual([2, null]);
  });
});
