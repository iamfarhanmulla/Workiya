const { mockDb, rows, affected } = require("../../test/helpers/mockDb");
const { removeDemoData } = require("./remove");

// Runs removeDemoData inside the fake's transaction with these answers, in query order:
// demo users, demo clients, their work days (and links), their visits, deleted reports, then
// the rest.
async function removeWith(answers) {
  const db = mockDb(answers);
  const result = await db.withTransaction((tx) => removeDemoData(tx, 4));
  return { db, result };
}

const BASE = [
  rows({ id: 11 }, { id: 12 }), // demo users
  rows({ id: 21 }), // demo clients
  rows({ id: 51 }, { id: 52 }), // their work days
  affected(1), // reasons for planned visits not done
  affected(2), // work day areas
  affected(0), // work day companions
  affected(1), // visit companions
  affected(0), // reviewer / unlock pointers on real days cleared
  affected(2), // work days deleted
  rows({ id: 61 }), // their monthly plans
  rows({ id: 71 }, { id: 72 }), // the plans' days
  affected(3), // visit links to the days cleared
  affected(0), // change requests
  affected(1), // comments
  affected(4), // events
  affected(2), // day areas
  affected(9), // day clients
  affected(0), // decider / joint pointers on real change requests cleared
  affected(0), // event authors on real plans cleared
  affected(0), // joint working on real plan days cleared
  affected(0), // reviewer pointers on real plans cleared
  affected(2), // plan days deleted
  affected(1), // plans deleted
  affected(1), // plan rules the seeder wrote
  affected(5), // client change requests
  affected(0), // decider pointers on real client change requests cleared
  rows({ id: 31 }, { id: 32 }, { id: 33 }), // their visits
  affected(2), // reports deleted
  affected(0), // reviewer pointers cleared
  affected(3), // visits deleted
  affected(1), // assignments deleted
  rows({ id: 41 }), // demo areas no real client uses
  affected(2), // area assignments deleted
  affected(1), // clients deleted
  affected(0), // "Reports to" pointers cleared
  affected(0), // refresh tokens
  affected(1), // invite codes
  affected(0), // announcement dismissals
  affected(2), // users deleted
];

describe("removeDemoData", () => {
  it("finds demo rows by the DEMO_DATA tag of this company only", async () => {
    // Act
    const { db } = await removeWith(BASE);

    // Assert
    const [users, clients] = db.statements();
    expect(users.text).toMatch(/FROM users\s+WHERE company_id = @companyId AND remarks = @mark/);
    expect(clients.text).toMatch(/FROM accounts\s+WHERE company_id = @companyId AND notes = @mark/);
    expect(users.params).toEqual({ companyId: 4, mark: "DEMO_DATA" });
  });

  it("deletes children before parents and returns what it removed", async () => {
    // Act
    const { db, result } = await removeWith(BASE);

    // Assert
    expect(result).toEqual({
      users: 2, clients: 1, visits: 3, reports: 2, workDays: 2, tourPrograms: 1, clientChanges: 5,
    });
    const order = db.statements().map((call) => call.text.match(/^\s*(DELETE FROM|UPDATE) (\w+)/))
      .filter(Boolean).map((m) => `${m[1].split(" ")[0]} ${m[2]}`);
    expect(order).toEqual([
      "DELETE work_day_missed_visits", "DELETE work_day_areas", "DELETE work_day_companions",
      "DELETE submission_companions", "UPDATE work_days", "DELETE work_days",
      "UPDATE activities", "DELETE tour_program_change_requests", "DELETE tour_program_comments",
      "DELETE tour_program_events", "DELETE tour_program_day_areas",
      "DELETE tour_program_day_clients", "UPDATE tour_program_change_requests",
      "UPDATE tour_program_events", "UPDATE tour_program_days", "UPDATE tour_programs",
      "DELETE tour_program_days", "DELETE tour_programs", "DELETE tour_program_rules",
      "DELETE client_change_requests", "UPDATE client_change_requests",
      "DELETE submissions", "UPDATE submissions", "DELETE activities",
      "DELETE account_assignments", "DELETE area_assignments", "DELETE accounts",
      "UPDATE users", "DELETE refresh_tokens", "DELETE password_reset_codes",
      "DELETE announcement_dismissals", "DELETE users", "DELETE areas", "DELETE branches",
      "DELETE activity_types",
    ]);
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
  });

  it("deletes only the ids it found, never by name or a wider filter", async () => {
    // Act
    const { db } = await removeWith(BASE);

    // Assert
    const byTable = (table) => db.statements()
      .find((call) => new RegExp(`DELETE FROM ${table}\\b`).test(call.text));
    expect(byTable("activities").params).toEqual({ visits: [31, 32, 33] });
    expect(byTable("accounts").params.clients).toEqual([21]);
    expect(byTable("users").params.users).toEqual([11, 12]);
    expect(byTable("areas").params).toEqual({ areas: [41] });
    expect(byTable("branches").text).toMatch(/created_by = ANY\(@users::int\[\]\)/);
    expect(byTable("branches").text).toMatch(/NOT EXISTS \(SELECT 1 FROM users/);
    expect(byTable("activity_types").params.code).toBe("DEMO_VISIT");
    expect(byTable("tour_programs").params).toEqual({ programs: [61] });
    expect(byTable("tour_program_days").params).toEqual({ days: [71, 72] });
    expect(byTable("tour_program_rules").text).toMatch(/updated_by = ANY\(@users::int\[\]\)/);
  });

  it("only picks the seeder's areas that no real client is placed in", async () => {
    // Act
    const { db } = await removeWith(BASE);

    // Assert
    const areas = db.statements().find((call) => /SELECT ar\.id FROM areas/.test(call.text));
    expect(areas.text).toMatch(/created_by = ANY\(@users::int\[\]\)/);
    expect(areas.text).toMatch(/NOT \(a\.id = ANY\(@clients::int\[\]\)\)/);
  });

  it("still runs cleanly when the company has no demo data", async () => {
    // Act
    const { result } = await removeWith([rows(), rows(), rows()]);

    // Assert
    expect(result).toEqual({
      users: 0, clients: 0, visits: 0, reports: 0, workDays: 0, tourPrograms: 0, clientChanges: 0,
    });
  });
});
