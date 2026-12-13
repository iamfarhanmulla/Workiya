const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { USERS } = require("../helpers/apiHarness");
const viewAs = require("../../src/services/viewAs.service");
const { verifyViewAsToken } = require("../../src/services/token.service");

const CTX = Object.freeze({ ip: "10.0.0.8", userAgent: "view-as-test" });
let db;

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
});

describe("View as admin against PostgreSQL", () => {
  it("views the company's joined admin and logs the start and end", async () => {
    // Arrange
    const { rows } = await db.query("SELECT now() AS now");

    // Act
    const { token, view } = await viewAs.start(USERS.superAdmin, 2, "Import help", CTX);
    const claims = verifyViewAsToken(token);
    await viewAs.end({
      id: Number(claims.sub), companyId: claims.cid, viewAs: { actorId: 1, adminName: claims.un },
    }, "exit", CTX);

    // Assert
    expect(view).toMatchObject({
      adminId: 10, adminName: "Ada Admin", companyName: "Globex", actorName: "Super Admin",
    });
    const audit = await db.query(
      `SELECT event_type, performed_by, entity_id, company_id
      FROM audit_logs WHERE event_type LIKE 'VIEW_AS_%' AND performed_at >= @since ORDER BY id`,
      { since: rows[0].now },
    );
    expect(audit.rows).toEqual([
      {
        event_type: "VIEW_AS_STARTED", performed_by: 1, entity_id: "10", company_id: 2,
      },
      {
        event_type: "VIEW_AS_ENDED", performed_by: 1, entity_id: "10", company_id: 2,
      },
    ]);
  });

  it("refuses a company whose admin has not joined", async () => {
    // Arrange: Globex's admin was invited and never accepted.
    await db.query("UPDATE users SET invited_at = now() WHERE id = 10");

    // Act / Assert
    await expect(viewAs.start(USERS.superAdmin, 2, "Import help", CTX))
      .rejects.toMatchObject({ status: 409 });
  });
});
