/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("./account.service");
jest.mock("./companySetup.service");
jest.mock("../repositories/clientChangeInfo.repository");

const accountService = require("./account.service");
const companySetup = require("./companySetup.service");
const infoRepository = require("../repositories/clientChangeInfo.repository");
const input = require("./clientChangeInput");

const ACCOUNT = {
  id: 4,
  name: "Alpha",
  phone_number: "123",
  client_type_id: 1,
  category_id: 5,
  area_id: 7,
  extra_fields: { tier: "A" },
};

beforeEach(() => {
  companySetup.getFeatures.mockResolvedValue({ territory: true });
  accountService.checkedClassification.mockImplementation(async (companyId, body, before) => ({
    clientTypeId: body.clientTypeId ?? before?.client_type_id ?? null,
    categoryId: body.categoryId ?? before?.category_id ?? null,
    areaId: body.areaId ?? before?.area_id ?? null,
  }));
  accountService.checkedExtraFields.mockImplementation(async (c, values, existing) => ({
    ...(existing || {}), ...(values || {}),
  }));
  infoRepository.labels.mockResolvedValue({
    types: new Map(), categories: new Map([[5, "A"], [6, "B"]]), areas: new Map(),
  });
});

describe("clientChangeInput.forNew", () => {
  it("returns the checked fields of a new client", async () => {
    // Act
    const fields = await input.forNew(2, {
      name: " Delta ", clientTypeId: 1, areaId: 7, latitude: 1, unknown: true,
    });

    // Assert
    expect(fields).toEqual({
      name: "Delta", clientTypeId: 1, categoryId: null, areaId: 7, extraFields: {},
    });
  });

  it.each([
    [{ clientTypeId: 1, areaId: 7 }, "Name is required."],
    [{ name: "X", areaId: 7 }, "Choose a client type."],
    [{ name: "X", clientTypeId: 1 }, "Choose an area."],
  ])("refuses %p", async (fields, message) => {
    // Act
    const error = await input.forNew(2, fields).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 400, message });
  });
});

describe("clientChangeInput.forEdit", () => {
  it("keeps only real changes, with names for ids", async () => {
    // Act
    const changes = await input.forEdit(2, ACCOUNT, {
      name: "Alpha", phoneNumber: "999", categoryId: 6,
    });

    // Assert
    expect(changes).toEqual({
      phoneNumber: { from: "123", to: "999" },
      categoryId: {
        from: 5, to: 6, fromLabel: "A", toLabel: "B",
      },
    });
  });

  it("compares custom fields by value", async () => {
    // Act
    const error = await input.forEdit(2, ACCOUNT, { extraFields: { tier: "A" } }).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 400, message: "Change at least one detail." });
  });

  it("refuses a blank name", async () => {
    // Act
    const error = await input.forEdit(2, ACCOUNT, { name: " " }).catch((e) => e);

    // Assert
    expect(error.message).toBe("Name is required.");
  });
});

describe("clientChangeInput.approvedValues", () => {
  it("checks the approved fields against the client as it is now", async () => {
    // Act
    const values = await input.approvedValues(2, ACCOUNT, {
      categoryId: { from: 5, to: 6 }, phoneNumber: { from: "123", to: "9" },
    }, ["categoryId"]);

    // Assert
    expect(values).toEqual({ categoryId: 6 });
    expect(accountService.checkedClassification).toHaveBeenCalledWith(2, { categoryId: 6 }, ACCOUNT);
  });

  it("compares objects whatever the key order", () => {
    // Act / Assert
    expect(input.stable({ b: 1, a: { d: 2, c: 3 } })).toBe(input.stable({ a: { c: 3, d: 2 }, b: 1 }));
  });
});
