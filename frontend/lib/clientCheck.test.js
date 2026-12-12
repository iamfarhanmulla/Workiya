import {
  areaOf, categoryOf, fieldValue, toDayMonth, toIsoDate,
} from "./clientCheck";

const field = (dataType, extra = {}) => ({
  fieldKey: "f", label: "Field", dataType, ...extra,
});
const noMatch = () => undefined;

describe("toDayMonth", () => {
  it.each([
    ["14 Jul", "07-14"],
    ["14-July-1975", "07-14"],
    ["3 sep, 80", "09-03"],
    ["14/07", "07-14"],
    ["14.7.1975", "07-14"],
    ["1975-07-14", "07-14"],
    ["29 Feb", "02-29"],
    [new Date(Date.UTC(1975, 6, 14)), "07-14"],
  ])("reads %s as %s", (raw, expected) => {
    // Act / Assert
    expect(toDayMonth(raw)).toBe(expected);
  });

  it.each(["31 Apr", "14 Xyz", "32/01", "14/13", "July 14", ""])("refuses %s", (raw) => {
    // Act / Assert
    expect(toDayMonth(raw)).toBeNull();
  });
});

describe("toIsoDate", () => {
  it.each([
    ["2026-7-4", "2026-07-04"],
    ["14/07/2026", "2026-07-14"],
    ["4.7.2026", "2026-07-04"],
    [new Date(Date.UTC(2026, 6, 14)), "2026-07-14"],
  ])("reads %s as %s", (raw, expected) => {
    // Act / Assert
    expect(toIsoDate(raw)).toBe(expected);
  });

  it.each(["14 Jul 2026", "14/07/26", "tomorrow"])("refuses %s", (raw) => {
    // Act / Assert
    expect(toIsoDate(raw)).toBeNull();
  });
});

describe("fieldValue", () => {
  it.each([
    [field("DAY_MONTH"), "14 Jul", { value: "07-14" }],
    [field("DAY_MONTH"), "someday", { problem: "Field: use a date like 14 Jul." }],
    [field("DATE"), "14/07/2026", { value: "2026-07-14" }],
    [field("DATE"), "July", { problem: "Field: use a date like 14/07/2026." }],
    [field("NUMBER"), " 12.5 ", { value: 12.5 }],
    [field("NUMBER"), "ten", { problem: "Field: use a number." }],
    [field("BOOLEAN"), "Yes", { value: true }],
    [field("BOOLEAN"), "N", { value: false }],
    [field("BOOLEAN"), "maybe", { problem: "Field: use Yes or No." }],
    [field("SELECT", { options: ["Cardio"] }), "CARDIO", { value: "Cardio" }],
    [field("TEXT"), "  free text ", { value: "free text" }],
  ])("reads a %j cell %j", (f, raw, expected) => {
    // Act / Assert
    expect(fieldValue(f, raw, noMatch)).toEqual(expected);
  });

  it("asks for a match for an unknown list value, then uses the chosen one", () => {
    // Arrange
    const select = field("SELECT", { options: ["Cardiology"] });
    const chosen = { Cardio: "Cardiology", None: null };
    const matchOf = (kind, text) => chosen[text];

    // Act
    const unknown = fieldValue(select, "Neuro", matchOf);
    const matched = fieldValue(select, "Cardio", matchOf);
    const leftEmpty = fieldValue(select, "None", matchOf);
    const noOptions = fieldValue(field("SELECT"), "x", noMatch);

    // Assert
    expect(unknown).toEqual({ unknown: "Neuro" });
    expect(matched).toEqual({ value: "Cardiology" });
    expect(leftEmpty).toEqual({});
    expect(noOptions).toEqual({ unknown: "x" });
  });
});

describe("categoryOf", () => {
  const type = { id: 3, categories: [{ id: 7, name: "Super Core" }] };

  it("finds the category by spelling, or uses the match the admin chose", () => {
    // Arrange
    const matchOf = jest.fn((kind, raw) => (raw === "SC" ? 7 : undefined));

    // Act
    const blank = categoryOf(type, "", matchOf);
    const found = categoryOf(type, "super-core", matchOf);
    const matched = categoryOf(type, "SC", matchOf);
    const unknown = categoryOf(type, "Gold", matchOf);

    // Assert
    expect(blank).toEqual({ categoryId: null });
    expect(found).toEqual({ categoryId: 7 });
    expect(matched).toEqual({ categoryId: 7 });
    expect(unknown).toEqual({ unknown: "Gold" });
    expect(matchOf).toHaveBeenCalledWith("category:3", "SC");
  });

  it("asks for a match when the type has no categories", () => {
    // Act / Assert
    expect(categoryOf(null, "A", noMatch)).toEqual({ unknown: "A" });
  });
});

describe("areaOf", () => {
  const AREAS = [
    { id: 1, name: "Andheri", branchName: "Mumbai" },
    { id: 2, name: "Central", branchName: "Mumbai" },
    { id: 3, name: "Central", branchName: "Pune" },
  ];

  it.each([
    ["an area in one HQ, without the HQ", { area: "andheri" }, { areaId: 1 }],
    ["an area with its HQ", { area: "Central", branch: "PUNE" }, { areaId: 3 }],
    ["a new area under an HQ", { area: "Kothrud", branch: "Pune" }, {
      newArea: { name: "Kothrud", branchName: "Pune" },
    }],
    ["a known area name in another HQ", { area: "Andheri", branch: "Pune" }, {
      newArea: { name: "Andheri", branchName: "Pune" },
    }],
    ["a name used in two HQs, without the HQ", { area: "Central" }, {
      problem: '"Central" is in more than one HQ: fill the HQ.',
    }],
    ["a new area without an HQ", { area: "Kothrud" }, {
      problem: 'New area "Kothrud" needs a HQ.',
    }],
  ])("reads %s", (_label, values, expected) => {
    // Act / Assert
    expect(areaOf(values, AREAS, true)).toEqual(expected);
  });

  it("needs the area only when the company uses territory", () => {
    // Act / Assert
    expect(areaOf({ area: " " }, AREAS, true)).toEqual({ problem: "Area is missing." });
    expect(areaOf({}, AREAS, false)).toEqual({ areaId: null });
  });
});
