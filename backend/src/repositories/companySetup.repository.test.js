jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const repository = require("./companySetup.repository");
const { rows, affected } = require("../../test/helpers/mockDb");

const SETUP = {
  industry: "PHARMA", feature_territory: true, feature_team_levels: false, feature_categories: true,
};

beforeEach(() => {
  db.reset();
});

describe("companySetup.repository", () => {
  it.each([
    [[rows(SETUP)], SETUP],
    [[rows()], null],
  ])("finds the setup of a live company", async (responses, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const result = await repository.find(2);

    // Assert
    expect(result).toEqual(expected);
    expect(db.calls[0].text).toContain("FROM companies WHERE id = @companyId AND NOT is_deleted");
    expect(db.calls[0].params).toEqual({ companyId: 2 });
  });

  it("saves only the features that are sent, keeping the others", async () => {
    // Arrange
    db.reset([rows(SETUP)]);

    // Act
    const result = await repository.save(2, { features: { territory: true } }, 10);

    // Assert
    expect(result).toEqual(SETUP);
    const { text, params } = db.calls[0];
    expect(text).toContain("feature_territory = COALESCE(@territory, feature_territory)");
    expect(text).toContain("RETURNING industry, feature_territory");
    expect(params).toEqual({
      companyId: 2, userId: 10, industry: null, territory: true, teamLevels: null, categories: null,
    });
  });

  it("saves the industry and every feature on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(rows()) };

    // Act
    const result = await repository.save(2, {
      industry: "FMCG", features: { territory: false, teamLevels: true, categories: false },
    }, 10, tx);

    // Assert
    expect(result).toBeNull();
    expect(tx.query.mock.calls[0][1]).toMatchObject({
      industry: "FMCG", territory: false, teamLevels: true, categories: false,
    });
    expect(db.query).not.toHaveBeenCalled();
  });

  it("gives untyped clients a type and returns how many changed", async () => {
    // Arrange
    db.reset([affected(3)]);

    // Act
    const count = await repository.typeUntypedAccounts(2, 7, 10);

    // Assert
    expect(count).toBe(3);
    expect(db.calls[0].text).toContain("client_type_id IS NULL AND NOT is_deleted");
    expect(db.calls[0].params).toEqual({ companyId: 2, clientTypeId: 7, userId: 10 });
  });
});
