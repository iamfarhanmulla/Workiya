const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { USERS } = require("../helpers/apiHarness");
const announcements = require("../../src/services/announcement.service");
const systemService = require("../../src/services/system.service");
const missedVisits = require("../../src/services/missedVisits.service");
const systemRepository = require("../../src/repositories/system.repository");
const { hashRefreshToken } = require("../../src/services/token.service");

const CTX = Object.freeze({ userId: 1, ip: "10.0.0.8", userAgent: "system-test" });
let db;

async function audit(eventType, entityId, newValue) {
  await db.query(
    `INSERT INTO audit_logs (event_type, entity_type, entity_id, new_value, ip_address)
    VALUES (@eventType, 'User', @entityId, @newValue::jsonb, '49.36.0.1')`,
    { eventType, entityId: String(entityId), newValue: JSON.stringify(newValue) },
  );
}

async function addSession(userId, token, revoked = false) {
  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at,
      revoked_at, created_by_ip)
    VALUES (@userId, @hash, gen_random_uuid(), now() + interval '1 day',
      CASE WHEN @revoked THEN now() END, '10.0.0.1')`,
    { userId, hash: hashRefreshToken(token), revoked },
  );
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
});

describe("announcements against PostgreSQL", () => {
  it("shows each person only what is meant for them, until they close it", async () => {
    // Arrange
    const all = await announcements.create(CTX, {
      title: "Maintenance", body: "Sunday 2-3 am", level: "WARNING",
    });
    await announcements.create(CTX, {
      title: "For Globex managers",
      body: "New report",
      level: "INFO",
      companyIds: [2],
      roleCodes: ["MANAGER"],
    });
    await announcements.create(CTX, {
      title: "Later", body: "Not yet", level: "INFO", startsAt: new Date(Date.now() + 86400000),
    });

    // Act
    const manager = await announcements.currentFor(USERS.manager);
    const employee = await announcements.currentFor(USERS.employee);
    await announcements.dismiss(USERS.manager, all.id);
    const afterClosing = await announcements.currentFor(USERS.manager);

    // Assert
    expect(manager.map((a) => a.title)).toEqual(["Maintenance", "For Globex managers"]);
    expect(employee.map((a) => a.title)).toEqual(["Maintenance"]);
    expect(afterClosing.map((a) => a.title)).toEqual(["For Globex managers"]);
    expect((await announcements.list()).find((a) => a.id === all.id).dismissals).toBe(1);
  });

  it("stops showing a paused or deleted announcement", async () => {
    // Arrange
    const one = await announcements.create(CTX, { title: "Hi", body: "Hello", level: "INFO" });

    // Act
    await announcements.update(CTX, one.id, {
      title: "Hi", body: "Hello", level: "INFO", isActive: false,
    });
    const paused = await announcements.currentFor(USERS.admin);
    await announcements.remove(CTX, one.id);

    // Assert
    expect(paused).toEqual([]);
    expect(await announcements.list()).toEqual([]);
  });
});

describe("system health and security against PostgreSQL", () => {
  it("lists emails that failed for people still to join, and password codes", async () => {
    // Arrange
    await db.query("UPDATE users SET invited_at = now() WHERE id IN (20, 30)");
    await audit("USER_INVITED", 30, { emailSent: false });
    await audit("USER_INVITED", 20, { emailSent: false });
    await audit("USER_INVITE_RESENT", 20, { emailSent: true });
    await audit("AUTH_PASSWORD_RESET_REQUESTED", 10, { sent: false });
    await audit("AUTH_PASSWORD_RESET_REQUESTED", 10, { sent: false, reason: "COOLDOWN" });

    // Act
    const failed = await systemService.failedEmails();
    const health = await systemService.health();

    // Assert
    // audit_logs keeps other tests' entries, so only these rows are checked.
    const kinds = failed.map((f) => `${f.kind}:${f.userId}`);
    expect(kinds).toEqual(expect.arrayContaining(["PASSWORD_RESET:10", "INVITE:30"]));
    expect(kinds).not.toContain("INVITE:20");
    expect(health.emails.state).toBe("WARN");
    expect(health.emails.failed24h).toBeGreaterThanOrEqual(3);
    expect(health.database.state).toMatch(/OK|WARN/);
  });

  it("lists failed sign-ins and locked accounts, and unlocks one", async () => {
    // Arrange
    await audit("AUTH_LOGIN_FAILED", 30, { reason: "WRONG_PASSWORD" });
    await audit("AUTH_LOGIN_FAILED", 30, { reason: "WRONG_PASSWORD" });
    await db.query(`UPDATE users SET failed_login_count = 5,
      lockout_end_at = now() + interval '10 minutes' WHERE id = 30`);

    // Act
    const before = await systemService.security();
    await systemService.unlock(CTX, 30);
    const after = await systemService.security();

    // Assert
    const eve = before.failedSignIns.find((row) => row.userId === 30);
    expect(eve.attempts).toBeGreaterThanOrEqual(2);
    expect(eve.lastIp).toBe("49.36.0.1");
    expect(before.lockedAccounts.map((a) => a.userId)).toEqual([30]);
    expect(after.lockedAccounts).toEqual([]);
    await expect(systemService.unlock(CTX, 30)).rejects.toMatchObject({ status: 404 });
  });

  it("lists a person's sessions and ends all but this browser", async () => {
    // Arrange
    await addSession(1, "this-browser");
    await addSession(1, "phone");
    await addSession(1, "old", true);

    // Act
    const list = await systemRepository.sessions(1, hashRefreshToken("this-browser"));
    const ended = await systemRepository.revokeOtherSessions(1, hashRefreshToken("this-browser"));
    const left = await systemRepository.sessions(1, hashRefreshToken("this-browser"));

    // Assert
    expect(list).toHaveLength(2);
    expect(list.filter((s) => s.current)).toHaveLength(1);
    expect(ended).toBe(1);
    expect(left.map((s) => s.current)).toEqual([true]);
  });

  it("shows the nightly job as running after a quiet night with nothing overdue", async () => {
    // Arrange
    const before = Date.now() - 1000;

    // Act
    const result = await missedVisits.markMissed({ nightly: true });
    const { nightly } = await systemService.health();

    // Assert
    expect(result).toEqual({ marked: 0, companies: 0 });
    expect(nightly.state).toBe("OK");
    expect(new Date(nightly.lastRun).getTime()).toBeGreaterThanOrEqual(before);
  });
});
