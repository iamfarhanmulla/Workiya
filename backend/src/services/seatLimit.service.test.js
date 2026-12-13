jest.mock("../repositories/company.repository");

const companies = require("../repositories/company.repository");
const seatLimit = require("./seatLimit.service");

const usage = (seats, userLimit) => companies.seatUsage.mockResolvedValue({
  companyName: "Medilife", planName: "Startup", userLimit, seats,
});

beforeEach(() => jest.resetAllMocks());

describe("seatLimit.assertSeatsFree", () => {
  it("lets people in while there is room", async () => {
    // Arrange
    usage(49, 50);

    // Act / Assert
    await expect(seatLimit.assertSeatsFree(2)).resolves.toBeUndefined();
  });

  it("refuses at the limit with 409 PLAN_LIMIT_REACHED", async () => {
    // Arrange
    usage(50, 50);

    // Act
    const error = await seatLimit.assertSeatsFree(2).catch((e) => e);

    // Assert
    expect(error).toMatchObject({
      status: 409,
      errorCode: "PLAN_LIMIT_REACHED",
      message: "Medilife is at its Startup plan's limit of 50 users. "
        + "Change the plan to add someone.",
    });
  });

  it("refuses an import bigger than the room left", async () => {
    // Arrange
    usage(47, 50);

    // Act
    const error = await seatLimit.assertSeatsFree(2, 5).catch((e) => e);

    // Assert
    expect(error.message)
      .toBe("Medilife has room for 3 people more on its Startup plan. "
        + "Change the plan to add 5 people.");
  });

  it.each([
    ["no limit", () => usage(900, null), 2, 1],
    ["no company", () => companies.seatUsage.mockResolvedValue(null), 2, 1],
    ["no company id", () => usage(50, 50), null, 1],
    ["nobody added", () => usage(50, 50), 2, 0],
  ])("never refuses with %s", async (_name, arrange, companyId, adding) => {
    // Arrange
    arrange();

    // Act / Assert
    await expect(seatLimit.assertSeatsFree(companyId, adding)).resolves.toBeUndefined();
  });
});

describe("seatLimit.usage and turnsOn", () => {
  it("tells the places left", async () => {
    // Arrange
    usage(48, 50);

    // Act / Assert
    expect(await seatLimit.usage(2)).toEqual({
      seats: 48, limit: 50, left: 2, companyName: "Medilife", planName: "Startup",
    });
  });

  it.each([[true, true], [1, true], ["1", true], ["true", true], [0, false], [false, false],
    [undefined, false]])("reads %p as switching on: %p", (value, expected) => {
    // Act / Assert
    expect(seatLimit.turnsOn(value)).toBe(expected);
  });
});
