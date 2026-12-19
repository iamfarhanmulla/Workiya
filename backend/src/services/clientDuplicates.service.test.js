jest.mock("../repositories/clientChangeInfo.repository");

const infoRepository = require("../repositories/clientChangeInfo.repository");
const service = require("./clientDuplicates.service");
const { USERS } = require("../../test/helpers/apiHarness");

const ROW = {
  id: 4,
  name: "Alpha Store",
  phone_number: "98450 12345",
  same_phone: true,
  category_name: "A",
  area_name: "Hill",
  visits_this_month: 2,
  owner_name: "Eve",
};

describe("clientDuplicates.service", () => {
  it.each([["+91 98450-12345", "9845012345"], ["12345", ""], [null, ""]])(
    "compares phone %p as %p",
    (phone, key) => {
      // Act / Assert
      expect(service.phoneKey(phone)).toBe(key);
    },
  );

  it("finds candidates by phone and name and maps them", async () => {
    // Arrange
    infoRepository.candidates.mockResolvedValue([ROW, { ...ROW, id: 5, same_phone: false }]);

    // Act
    const result = await service.checkDuplicates(USERS.employee, {
      name: " Alpha ", phoneNumber: "+91 98450 12345", clientTypeId: 1, excludeAccountId: 9,
    });

    // Assert
    expect(infoRepository.candidates).toHaveBeenCalledWith(2, {
      name: "Alpha",
      phone: "9845012345",
      areaId: null,
      clientTypeId: 1,
      excludeAccountId: 9,
      minScore: service.MIN_NAME_SCORE,
    }, 5);
    expect(result.candidates).toEqual([
      {
        id: 4,
        name: "Alpha Store",
        category: "A",
        area: "Hill",
        phone: "98450 12345",
        reason: "SAME_PHONE",
        visitsThisMonth: 2,
        ownerName: "Eve",
      },
      expect.objectContaining({ id: 5, reason: "SIMILAR_NAME" }),
    ]);
    expect(service.toHint(result.candidates)).toEqual([
      { id: 4, name: "Alpha Store", reason: "SAME_PHONE" },
      { id: 5, name: "Alpha Store", reason: "SIMILAR_NAME" },
    ]);
  });

  it("looks only at the phone without a name, and at nothing without both", async () => {
    // Arrange
    infoRepository.candidates.mockResolvedValue([]);

    // Act
    await service.findCandidates(2, { phoneNumber: "9845012345" });
    const none = await service.findCandidates(2, { name: " " });

    // Assert
    expect(infoRepository.candidates).toHaveBeenCalledTimes(1);
    expect(infoRepository.candidates.mock.calls[0][1].minScore).toBeGreaterThan(1);
    expect(none).toEqual([]);
  });
});
