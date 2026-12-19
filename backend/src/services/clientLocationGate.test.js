jest.mock("../repositories/clientLocation.repository");
jest.mock("./clientChangeRules.service");

const locationRepository = require("../repositories/clientLocation.repository");
const rulesService = require("./clientChangeRules.service");
const { assertLocationTagged } = require("./clientLocationGate");
const { DEFAULT_CLIENT_CHANGE_RULES: RULES } = require("../constants/clientChanges");
const { USERS } = require("../../test/helpers/apiHarness");

const MUST = { ...RULES, untaggedVisitMode: "MUST" };
const UNTAGGED = {
  company_id: 2, account_id: 4, account_latitude: null, account_longitude: null,
};

beforeEach(() => {
  rulesService.rulesFor.mockResolvedValue(MUST);
  locationRepository.pendingFor.mockResolvedValue(null);
});

describe("clientLocationGate.assertLocationTagged", () => {
  it("refuses an Employee's report for a client without a saved or waiting location", async () => {
    // Act
    const error = await assertLocationTagged(USERS.employee, UNTAGGED).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 422, errorCode: "LOCATION_TAG_REQUIRED" });
    expect(locationRepository.pendingFor).toHaveBeenCalledWith(2, 4);
  });

  it("lets the report go when a location is waiting", async () => {
    // Arrange
    locationRepository.pendingFor.mockResolvedValue({ id: 9, requested_by: 31 });

    // Act / Assert
    await expect(assertLocationTagged(USERS.employee, UNTAGGED)).resolves.toBeUndefined();
  });

  it.each([
    ["a Manager", USERS.manager, UNTAGGED, MUST],
    ["a client with a saved location", USERS.employee, {
      ...UNTAGGED, account_latitude: "19.1", account_longitude: "72.9",
    }, MUST],
    ["a visit without a client", USERS.employee, { ...UNTAGGED, account_id: null }, MUST],
    ["the ASK mode", USERS.employee, UNTAGGED, RULES],
    ["tagging switched off", USERS.employee, UNTAGGED, { ...MUST, allowTag: false }],
    ["client changes switched off", USERS.employee, UNTAGGED, { ...MUST, enabled: false }],
  ])("asks nothing for %s", async (name, user, activity, rules) => {
    // Arrange
    rulesService.rulesFor.mockResolvedValue(rules);

    // Act / Assert
    await expect(assertLocationTagged(user, activity)).resolves.toBeUndefined();
  });
});
