import {
  BLANK_FORM, fieldsForType, formatLocation, isStaff, toBody, toForm,
} from "./accountForm";

const FIELDS = [
  { fieldKey: "speciality", clientTypeIds: [1] },
  { fieldKey: "birthday", clientTypeIds: [] },
  { fieldKey: "licence", clientTypeIds: [2] },
  { fieldKey: "notes2" },
];

describe("fieldsForType", () => {
  it.each([
    ["a type's own and shared fields", "1", ["speciality", "birthday", "notes2"]],
    ["another type's fields", 2, ["birthday", "licence", "notes2"]],
    ["only shared fields without a type", "", ["birthday", "notes2"]],
    ["only shared fields for a non-number", "abc", ["birthday", "notes2"]],
  ])("keeps %s", (_label, typeId, keys) => {
    // Act
    const shown = fieldsForType(FIELDS, typeId);

    // Assert
    expect(shown.map((f) => f.fieldKey)).toEqual(keys);
  });
});

describe("accountForm", () => {
  it("turns an account into form values and back into a body", () => {
    // Arrange
    const account = {
      name: " Dr. Rao ",
      phoneNumber: null,
      latitude: 18.5,
      longitude: null,
      companyId: 3,
      extraFields: { speciality: "Cardio", licence: "L-1" },
      clientTypeId: 1,
      categoryId: null,
      areaId: 70,
    };

    // Act
    const form = toForm(account);
    const body = toBody(form, { includeCompany: true, fields: FIELDS });

    // Assert
    expect(form).toMatchObject({
      name: " Dr. Rao ", phoneNumber: "", latitude: "18.5", clientTypeId: "1", categoryId: "",
    });
    expect(body).toMatchObject({
      name: "Dr. Rao",
      latitude: 18.5,
      longitude: null,
      extraFields: { speciality: "Cardio" },
      clientTypeId: 1,
      categoryId: null,
      areaId: 70,
      companyId: 3,
    });
  });

  it("leaves out the company unless asked, and knows staff and locations", () => {
    // Act
    const body = toBody({ ...BLANK_FORM, companyId: "3" }, { includeCompany: false });

    // Assert
    expect(body).not.toHaveProperty("companyId");
    expect(body.extraFields).toEqual({});
    expect(isStaff({ roleCode: "MANAGER" })).toBe(true);
    expect(isStaff({ roleCode: "EMPLOYEE" })).toBe(false);
    expect(formatLocation({ city: "Pune", state: "", country: "India" })).toBe("Pune, India");
  });
});
