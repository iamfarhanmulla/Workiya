jest.mock("../repositories/companyMove.repository");
const repository = require("../repositories/companyMove.repository");
const { checkMove, managerAfterMove, describe: describeWork } = require("./companyMove.service");

const ROHIT = { companyId: 1, companyName: "Workiya", name: "Rohit Verma" };
const NO_WORK = {
  clients: 0, activities: 0, submissions: 0, areas: 0, team: 0,
};

describe("companyMove.service", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    repository.currentCompany.mockResolvedValue(ROHIT);
    repository.workCounts.mockResolvedValue(NO_WORK);
  });

  it.each([
    ["no company named", null],
    ["the same company", 1],
    ["the same company as text", "1"],
  ])("is not a move with %s", async (_label, toCompanyId) => {
    // Act
    const result = await checkMove(29, toCompanyId);

    // Assert
    expect(result).toEqual({ moving: false });
    expect(repository.workCounts).not.toHaveBeenCalled();
  });

  it("is not a move for an unknown person", async () => {
    // Arrange
    repository.currentCompany.mockResolvedValue(null);

    // Act / Assert
    await expect(checkMove(99, 4)).resolves.toEqual({ moving: false });
  });

  it("lets a person without saved work move", async () => {
    // Act
    const result = await checkMove(29, 4);

    // Assert
    expect(result).toEqual({ moving: true });
  });

  it("refuses a person with saved work, saying what and where", async () => {
    // Arrange
    repository.workCounts.mockResolvedValue({
      ...NO_WORK, activities: 16, submissions: 4, clients: 2,
    });

    // Act
    const error = await checkMove(29, 4).catch((err) => err);

    // Assert
    expect(error).toMatchObject({ status: 400, errorCode: "COMPANY_MOVE_BLOCKED" });
    expect(error.message).toMatch(
      /^Rohit Verma has 16 activities, 4 submissions and 2 clients in Workiya\./,
    );
  });

  it("describes single items and a team", () => {
    // Act
    const one = describeWork({ ...NO_WORK, areas: 1 });
    const two = describeWork({ ...NO_WORK, clients: 1, team: 1 });

    // Assert
    expect(one).toBe("1 area");
    expect(two).toBe("1 client and 1 person reporting to them");
    expect(describeWork(NO_WORK)).toBe("");
  });

  it("keeps a manager only when they are in the new company", async () => {
    // Arrange
    repository.isInCompany.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    // Act
    const kept = await managerAfterMove(10, 4);
    const dropped = await managerAfterMove(11, 4);
    const none = await managerAfterMove(null, 4);

    // Assert
    expect([kept, dropped, none]).toEqual([10, null, null]);
    expect(repository.isInCompany).toHaveBeenCalledTimes(2);
  });
});
