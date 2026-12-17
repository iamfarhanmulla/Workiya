import {
  DEFAULT_RULES, blankDayType, checkForm, isAwayType, rulesToForm, toBody, toForm,
  withDayTypeChange,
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
    const everyDay = withRules({ weekOff: [0, 1, 2, 3, 4, 5, 6] });
    expect(checkForm(everyDay)).toMatch(/at least one working day/);
    expect(checkForm(withRules({ weekOff: [0, 1, 2, 3, 4, 5] }))).toBe("");
  });

  it("turns location and visits off for leave and holiday day types", () => {
    // Arrange
    const row = { ...blankDayType(), name: "Comp off", visitsExpected: true };
    const holiday = { ...row, countsAs: "HOLIDAY", locationNeeded: true };
    const form = { ...toForm(DATA), dayTypes: [holiday] };

    // Act
    const leave = withDayTypeChange(row, { countsAs: "LEAVE" });
    const back = withDayTypeChange(leave, { countsAs: "PRESENT", locationNeeded: true });
    const body = toBody(form);

    // Assert
    expect(leave).toMatchObject({
      countsAs: "LEAVE", visitsExpected: false, locationNeeded: false,
    });
    expect(back).toMatchObject({ countsAs: "PRESENT", locationNeeded: true });
    expect(isAwayType(leave)).toBe(true);
    expect(isAwayType(back)).toBe(false);
    expect(body.dayTypes[0]).toMatchObject({ visitsExpected: false, locationNeeded: false });
  });
});
