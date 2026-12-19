const schemas = require("./clientChange.schemas");

const issuesOf = (result) => result.error.issues.map((i) => i.path.join("."));

describe("clientChange.schemas", () => {
  it("accepts a new client and drops location fields", () => {
    // Act
    const result = schemas.createBody.parse({
      type: "NEW", fields: { name: "Delta", phoneNumber: "", latitude: 1 }, visitNow: true,
    });

    // Assert
    expect(result.fields).toEqual({ name: "Delta", phoneNumber: null });
  });

  it.each([
    [{ type: "NEW", fields: {} }, "fields.name"],
    [{ type: "EDIT", accountId: 4, fields: { phoneNumber: "1" } }, "reason"],
    [{ type: "REMOVE", accountId: 4 }, "removalReason"],
    [{ type: "REMOVE", removalReason: "Closed" }, "accountId"],
    [{
      type: "LOCATION", accountId: 4, latitude: 1, longitude: 1, accuracyM: 5,
    }, "activityId"],
    [{
      type: "LOCATION", accountId: 4, activityId: 7, longitude: 1, accuracyM: 5,
    }, "latitude"],
    [{
      type: "LOCATION", accountId: 4, activityId: 7, latitude: 1, longitude: 1,
    }, "accuracyM"],
    [{
      type: "LOCATION", accountId: 4, activityId: 7, latitude: 91, longitude: 1, accuracyM: 5,
    }, "latitude"],
  ])("refuses %p", (body, path) => {
    // Act
    const result = schemas.createBody.safeParse(body);

    // Assert
    expect(issuesOf(result)).toContain(path);
  });

  it("needs a note to reject and a client to merge into", () => {
    // Act
    const reject = schemas.decideBody.safeParse({ decision: "REJECT" });
    const merge = schemas.decideBody.safeParse({ decision: "MERGE" });
    const partial = schemas.decideBody.safeParse({ decision: "APPROVE", fields: ["phoneNumber"] });

    // Assert
    expect(issuesOf(reject)).toEqual(["note"]);
    expect(issuesOf(merge)).toEqual(["mergeIntoAccountId"]);
    expect(partial.success).toBe(true);
  });

  it("defaults the queue to waiting requests, 15 a page", () => {
    // Act
    const query = schemas.queueQuery.parse({ duplicatesOnly: "true", type: "" });

    // Assert
    expect(query).toEqual({
      status: "PENDING", duplicatesOnly: true, page: 1, pageSize: 15,
    });
  });

  it("checks the rules' approver and reasons", () => {
    // Act
    const result = schemas.rulesBody.safeParse({
      rules: {
        enabled: true,
        allowAdd: true,
        allowEdit: true,
        allowRemove: true,
        approver: "ANYONE",
        managerChangesNeedApproval: false,
        duplicateCheck: true,
        removalReasons: [],
      },
    });

    // Assert
    expect(issuesOf(result)).toEqual(["rules.approver", "rules.removalReasons"]);
  });

  it("checks the location rules when given", () => {
    // Act
    const result = schemas.rulesBody.safeParse({
      rules: {
        enabled: true,
        allowAdd: true,
        allowEdit: true,
        allowRemove: true,
        approver: "MANAGER",
        managerChangesNeedApproval: false,
        duplicateCheck: true,
        removalReasons: ["Closed"],
        tagAccuracyM: 2,
        untaggedVisitMode: "SOMETIMES",
        nearClientWarnM: 501,
      },
    });
    const query = schemas.queueQuery.parse({ type: "LOCATION", kind: "MOVE" });

    // Assert
    expect(issuesOf(result)).toEqual([
      "rules.tagAccuracyM", "rules.untaggedVisitMode", "rules.nearClientWarnM",
    ]);
    expect(query).toMatchObject({ type: "LOCATION", kind: "MOVE" });
  });
});
