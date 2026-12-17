import {
  DEFAULT_RULES, blankDayType, checkForm, rulesToForm, toBody, toForm,
} from "./dayRulesForm";

const DATA = {
  rules: { ...DEFAULT_RULES, lateAfter: "10:30:00", fullDayMinutes: 450 },
  dayTypes: [{
    id: 1,
    code: "FIELD",
    name: "Field work",
    icon: "directions_walk",
    countsAs: "PRESENT",
    visitsExpected: true,
    locationNeeded: true,
    shownToReps: true,
    sortOrder: 0,
  }],
  travelModes: [{ id: 3, name: "Bike", sortOrder: 0 }],
};

describe("dayRulesForm", () => {
  it("turns the API data into form fields and back", () => {
    // Arrange
    const form = toForm(DATA);
    form.dayTypes.push({ ...blankDayType(), name: " Stockist day " });
    form.travelModes.push({ key: "new-x", name: "Car " });

    // Act
    const body = toBody(form);

    // Assert
    expect(form.rules).toMatchObject({
      lateAfter: "10:30", fullDayHours: "7.5", halfDayHours: "4", sendWithinDays: "2",
    });
    expect(body.rules).toMatchObject({
      lateAfter: "10:30", fullDayMinutes: 450, halfDayMinutes: 240, sendWithinDays: 2,
    });
    expect(body.rules.fullDayHours).toBeUndefined();
    expect(body.dayTypes[1]).toMatchObject({ code: null, name: "Stockist day", sortOrder: 1 });
    expect(body.dayTypes[0].key).toBeUndefined();
    expect(body.travelModes).toEqual([
      { id: 3, name: "Bike", sortOrder: 0 }, { name: "Car", sortOrder: 1 },
    ]);
  });

  it("uses the defaults for a company without rules", () => {
    // Act
    const form = toForm();

    // Assert
    expect(form.rules).toMatchObject({ weekOff: [0], autoCloseAt: "23:59", farVisitMeters: "500" });
    expect(rulesToForm({}).fullDayHours).toBe("7");
  });

  it("finds the first problem with the form", () => {
    // Arrange
    const ok = toForm(DATA);
    const withRules = (patch) => ({ ...ok, rules: { ...ok.rules, ...patch } });

    // Act / Assert
    expect(checkForm(ok)).toBe("");
    expect(checkForm(withRules({ fullDayHours: "" }))).toMatch(/full and half day/);
    expect(checkForm(withRules({ halfDayHours: "8" }))).toMatch(/shorter/);
    expect(checkForm(withRules({ sendWithinDays: "0" }))).toMatch(/Send within/);
    expect(checkForm(withRules({ farVisitMeters: "x" }))).toMatch(/metres/);
    expect(checkForm(withRules({ lateAfter: "" }))).toMatch(/times/);
    expect(checkForm({ ...ok, dayTypes: [...ok.dayTypes, blankDayType()] })).toMatch(/name/);
    const twin = { ...blankDayType(), name: "field WORK" };
    expect(checkForm({ ...ok, dayTypes: [...ok.dayTypes, twin] })).toMatch(/same name/);
    expect(checkForm({ ...ok, travelModes: [] })).toMatch(/travel mode/);
  });
});
