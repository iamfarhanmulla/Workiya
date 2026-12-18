import {
  checkForm, rulesToForm, toBody, toForm,
} from "./tourRulesForm";
import { groupCategories, typeName } from "./TopCategoriesModal";
import { weekOffText } from "./TourDayTypes";

describe("tourRulesForm", () => {
  it("fills missing rules with the defaults and keeps numbers as text", () => {
    // Act
    const form = toForm({ rules: { sendByDay: 20 } });

    // Assert
    expect(form.rules).toMatchObject({
      sendByDay: "20", maxVisitsPerDay: "12", farAreaKm: "15", changeMode: "WITH_APPROVAL",
    });
    expect(form.categories).toEqual([]);
    expect(form.activityTypes).toEqual([]);
  });

  it("turns the form back into numbers for the API", () => {
    // Arrange
    const form = { rules: { ...rulesToForm({}), farAreaKm: "12.5", activityTypeId: 3 } };

    // Act
    const body = toBody(form);

    // Assert
    expect(body).toMatchObject({
      sendByDay: 25, farAreaKm: 12.5, activityTypeId: 3, approvalRequired: true, topCategoryIds: [],
    });
  });

  it("checks ranges, whole numbers and min not above max", () => {
    // Arrange
    const ok = { rules: rulesToForm({}) };
    const withRule = (patch) => ({ rules: { ...ok.rules, ...patch } });

    // Act / Assert
    expect(checkForm(ok)).toBe("");
    expect(checkForm(withRule({ sendByDay: "29" })))
      .toBe("Send by day: enter a whole number from 1 to 28.");
    expect(checkForm(withRule({ minFieldDays: "2.5" })))
      .toBe("Too few field days: enter a whole number from 0 to 31.");
    expect(checkForm(withRule({ farAreaKm: "" })))
      .toBe("Areas far apart: enter a number from 1 to 500.");
    expect(checkForm(withRule({ minVisitsPerDay: "13" })))
      .toBe("Too few visits must not be more than too many visits.");
  });

  it("groups categories by client type and names week offs", () => {
    // Arrange
    const cats = [
      { id: 1, name: "A", clientType: { plural: "Shops" } },
      { id: 2, name: "Gold", clientType: "Stores" },
      { id: 3, name: "B", clientType: { plural: "Shops" } },
      { id: 4, name: "Misc", clientType: null },
    ];

    // Act
    const groups = groupCategories(cats);

    // Assert
    expect(groups.map(([h, list]) => [h, list.length])).toEqual([
      ["Shops", 2], ["Stores", 1], ["Other", 1],
    ]);
    expect(typeName({ code: "X" })).toBe("X");
    expect(weekOffText([6, 0])).toBe("Saturday, Sunday");
    expect(weekOffText([])).toBe("None");
  });
});
