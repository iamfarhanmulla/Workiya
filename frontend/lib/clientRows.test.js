import checkClientRows from "./clientRows";

const DOCTOR = {
  id: 1, singular: "Doctor", plural: "Doctors", categories: [{ id: 7, name: "Core" }],
};
const SPECIALITY = {
  fieldKey: "speciality",
  label: "Speciality",
  dataType: "SELECT",
  isRequired: false,
  options: ["Cardiology", "Neurology"],
};
const VISITS = {
  fieldKey: "visits", label: "Visits", dataType: "NUMBER", isRequired: true,
};
const REF = {
  types: [DOCTOR],
  areas: [{ id: 11, name: "Andheri", branchName: "Mumbai" }],
  territory: true,
  fieldsOf: (typeId) => (typeId === 1 ? [SPECIALITY, VISITS] : []),
};

let nextRow = 2;
function rowOf(values, typeId = 1) {
  nextRow += 1;
  return {
    sheet: "Doctors",
    row: nextRow,
    typeId,
    values: {
      name: "Dr Asha", area: "Andheri", branch: "", "field:visits": "2", ...values,
    },
  };
}

describe("checkClientRows", () => {
  beforeEach(() => {
    nextRow = 1;
  });

  it("builds the payload of a ready row", () => {
    // Arrange
    const rows = [rowOf({
      phoneNumber: " 98200 ",
      email: "asha@clinic.in",
      latitude: "19.1",
      longitude: 72.8,
      category: "core",
      "field:speciality": "neurology",
    })];

    // Act
    const check = checkClientRows(rows, REF, {});

    // Assert
    expect(check.rows).toEqual([{
      sheet: "Doctors",
      row: 2,
      name: "Dr Asha",
      status: "ready",
      newArea: undefined,
      payload: {
        name: "Dr Asha",
        phoneNumber: "98200",
        email: "asha@clinic.in",
        address: null,
        city: null,
        state: null,
        latitude: 19.1,
        longitude: 72.8,
        clientTypeId: 1,
        categoryId: 7,
        areaId: 11,
        extraFields: { speciality: "Neurology", visits: 2 },
      },
    }]);
    expect(check.summary).toEqual({
      total: 1, ready: 1, problems: 0, newAreas: 0,
    });
  });

  it.each([
    ["an unknown type", rowOf({}, 99), "Unknown client type: use the sheet names."],
    ["no name", rowOf({ name: " " }), "Name is missing."],
    ["a bad email", rowOf({ email: "asha@" }), "Email is not valid."],
    ["a bad latitude", rowOf({ latitude: "91" }), "Latitude / longitude are not valid."],
    ["a bad longitude", rowOf({ longitude: "east" }), "Latitude / longitude are not valid."],
    ["no area", rowOf({ area: "" }), "Area is missing."],
    ["a missing required field", rowOf({ "field:visits": "" }), "Visits is required."],
    ["a bad field value", rowOf({ "field:visits": "two" }), "Visits: use a number."],
  ])("marks a row with %s as a problem", (_label, row, problem) => {
    // Act
    const check = checkClientRows([row], REF, {});

    // Assert
    expect(check.rows[0]).toMatchObject({ status: "problem", problem });
    expect(check.summary).toMatchObject({ ready: 0, problems: 1 });
  });

  it("lists each new area once, and flags rows repeated in the file", () => {
    // Arrange
    const rows = [
      rowOf({ area: "Kothrud", branch: "Pune" }),
      rowOf({ name: "Dr Ravi", area: "kothrud", branch: "PUNE" }),
      rowOf({ name: "DR ASHA", area: "Kothrud", branch: "Pune" }),
    ];

    // Act
    const check = checkClientRows(rows, REF, {});

    // Assert
    expect(check.rows.map((r) => r.status)).toEqual(["new", "new", "problem"]);
    expect(check.rows[2].problem).toBe("Same as row 2.");
    expect(check.newAreas).toHaveLength(1);
    expect(check.newAreas[0].name.toLowerCase()).toBe("kothrud");
    expect(check.summary).toEqual({
      total: 3, ready: 2, problems: 1, newAreas: 1,
    });
  });

  it("collects the unknown spellings with their counts and choices", () => {
    // Arrange
    const rows = [
      rowOf({ category: "Gold", "field:speciality": "Cardio" }),
      rowOf({ name: "Dr Ravi", "field:speciality": "CARDIO" }),
    ];

    // Act
    const check = checkClientRows(rows, REF, {});

    // Assert
    expect(check.rows.map((r) => r.status)).toEqual(["match", "match"]);
    expect(check.rows[0].problem).toBe("Match the spelling below.");
    expect(check.unknowns).toEqual([
      {
        key: "speciality|cardio",
        kind: "speciality",
        text: "Cardio",
        count: 2,
        label: "Speciality",
        choices: [
          { value: "Cardiology", label: "Cardiology" },
          { value: "Neurology", label: "Neurology" },
        ],
      },
      {
        key: "category:1|gold",
        kind: "category:1",
        text: "Gold",
        count: 1,
        label: "Category (Doctor)",
        choices: [{ value: 7, label: "Core" }],
      },
    ]);
    expect(check.summary).toMatchObject({ ready: 0, problems: 2 });
  });

  it("uses the spellings the admin matched", () => {
    // Arrange
    const rows = [rowOf({ category: "Gold", "field:speciality": "Cardio" })];
    const matches = { "speciality|cardio": "Cardiology", "category:1|gold": null };

    // Act
    const check = checkClientRows(rows, REF, matches);

    // Assert
    expect(check.unknowns).toEqual([]);
    expect(check.rows[0]).toMatchObject({
      status: "ready",
      payload: { categoryId: null, extraFields: { speciality: "Cardiology", visits: 2 } },
    });
  });
});
