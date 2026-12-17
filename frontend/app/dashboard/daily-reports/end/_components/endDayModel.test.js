import { workDay } from "@/test-utils/workDayFixtures";
import {
  areaChoices, doneMessage, editable, endBody, endProblem, initialForm, missedVisits, submitLabel,
} from "./endDayModel";

const MISSED = {
  submissionId: null,
  activityId: 70,
  client: { id: 1, name: "Sunil Pawar" },
  planned: true,
  done: false,
  reason: null,
};
const DONE = { ...MISSED, activityId: 71, done: true };
const DAY = workDay({ visitList: [MISSED, DONE] });

describe("initialForm and missedVisits", () => {
  it("starts from the day's km, areas and saved reasons", () => {
    // Arrange
    const day = workDay({
      kmReported: 40, stay: "HQ", visitList: [{ ...MISSED, reason: "Shop shut for a festival" }],
    });

    // Act
    const form = initialForm(day);

    // Assert
    expect(missedVisits(DAY)).toEqual([MISSED]);
    expect(form).toMatchObject({
      km: "40", areaIds: [3], stay: "HQ", highlight: "",
    });
    expect(form.reasons[70]).toEqual({ choice: "Other", other: "Shop shut for a festival" });
    expect(initialForm(workDay({ km: null, kmAuto: null })).km).toBe("");
  });
});

describe("endBody", () => {
  it("sends reasons, areas, stay, a changed km and the end location", () => {
    // Arrange
    const form = {
      ...initialForm(DAY),
      km: "42.6",
      stay: "OUTSTATION",
      highlight: " Good day ",
      reasons: { 70: { choice: "Closed", other: "" } },
    };

    // Act
    const body = endBody(form, DAY, { latitude: 1, longitude: 2, accuracyM: 5 });

    // Assert
    expect(body).toEqual({
      areaIds: [3],
      stay: "OUTSTATION",
      highlight: "Good day",
      kmReported: 42.6,
      missedReasons: [{ activityId: 70, reason: "Closed" }],
      latitude: 1,
      longitude: 2,
      accuracyM: 5,
    });
  });

  it("leaves km and location out when unchanged or not ending", () => {
    // Arrange
    const day = { ...DAY, status: "SENT_BACK" };
    const form = { ...initialForm(day), reasons: { 70: { choice: "Other", other: " Away " } } };

    // Act
    const body = endBody(form, day, { latitude: 1, longitude: 2 });

    // Assert
    expect(body).not.toHaveProperty("kmReported");
    expect(body).not.toHaveProperty("latitude");
    expect(body.missedReasons).toEqual([{ activityId: 70, reason: "Away" }]);
  });
});

describe("endProblem", () => {
  it("needs a reason per missed visit and a sensible km", () => {
    // Arrange
    const form = initialForm(DAY);

    // Act / Assert
    expect(endProblem(form, DAY)).toBe("Say why Sunil Pawar wasn't done.");
    const two = { ...DAY, visitList: [MISSED, { ...MISSED, activityId: 72 }] };
    expect(endProblem(initialForm(two), two, "calls"))
      .toBe("Say why 2 planned calls weren't done.");
    const reasoned = { ...form, reasons: { 70: { choice: "Closed", other: "" } } };
    expect(endProblem({ ...reasoned, km: "-1" }, DAY))
      .toBe("Enter the km as a number from 0 to 5000.");
    expect(endProblem(reasoned, DAY)).toBe("");
  });

  it("does not ask for reasons when visits are not expected", () => {
    // Arrange
    const day = { ...DAY, dayType: { ...DAY.dayType, visitsExpected: false } };

    // Act / Assert
    expect(endProblem(initialForm(day), day)).toBe("");
  });
});

describe("labels and access", () => {
  it.each([
    ["IN_PROGRESS", "Sanjay", "End day & send to Sanjay"],
    ["IN_PROGRESS", null, "End day & send"],
    ["AUTO_CLOSED", "Sanjay", "Send"],
    ["SENT_BACK", "Sanjay", "Send again"],
    ["SUBMITTED", "Sanjay", "Save changes"],
  ])("labels a %s day's button for %s", (status, reviewer, label) => {
    // Arrange / Act / Assert
    expect(submitLabel({ status }, reviewer)).toBe(label);
  });

  it("says what was done and whether the day can be changed", () => {
    // Arrange / Act / Assert
    expect(doneMessage({ status: "IN_PROGRESS" }, "DCR")).toBe("DCR sent.");
    expect(doneMessage({ status: "SUBMITTED" }, "DCR")).toBe("Changes saved.");
    expect(editable({ status: "IN_PROGRESS", canSend: true })).toBe(true);
    expect(editable({ status: "AUTO_CLOSED", canSend: false })).toBe(false);
    expect(editable({ status: "SUBMITTED", canEdit: true })).toBe(true);
    expect(editable({ status: "APPROVED", canEdit: true })).toBe(false);
    expect(editable(null)).toBe(false);
  });
});

describe("areaChoices", () => {
  it("puts my areas and the day's first and keeps the rest for adding", () => {
    // Arrange
    const areas = [
      { id: 1, name: "North", people: [{ id: 7 }] },
      { id: 2, name: "South", people: [] },
      {
        id: 4, name: "Closed area", people: [], isActive: false,
      },
    ];
    const day = { areas: [{ id: 3, name: "Kalyan West" }] };

    // Act
    const before = areaChoices(areas, day, 7);
    const after = areaChoices(areas, day, 7, [2]);

    // Assert
    expect(before.chips.map((a) => a.name)).toEqual(["North", "Kalyan West"]);
    expect(before.others.map((a) => a.name)).toEqual(["South"]);
    expect(after.chips.map((a) => a.name)).toEqual(["North", "Kalyan West", "South"]);
    expect(after.others).toEqual([]);
  });
});
