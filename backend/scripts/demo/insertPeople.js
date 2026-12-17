const crypto = require("node:crypto");
const { MARK, lower } = require("./load");

// Writes the demo team, the pending invites and (when the company uses territory) the areas
// the reps cover, inside the caller's transaction. All SQL is parameterised; row sets are
// passed as one JSON document and read with jsonb_to_recordset.

const USER_SQL = `
  INSERT INTO users
    (company_id, role_id, manager_id, username, email, first_name, last_name, display_name,
     phone_number, designation_id, password_hash, password_salt, password_iterations,
     status, is_active, invited_at, last_login_at, remarks, created_at, created_by, updated_by)
  VALUES
    (@companyId, @roleId, @managerId, @username, @email, @firstName, @lastName, @displayName,
     @phone, @designationId, @passwordHash, @passwordSalt, @passwordIterations,
     1, true, now() - @invitedHours::int * interval '1 hour',
     now() - @lastLoginHours::int * interval '1 hour', @mark,
     now() - @createdHours::int * interval '1 hour', @createdBy, @createdBy)
  RETURNING id`;

function inSequence(items, fn) {
  return items.reduce(
    async (previous, item, i) => [...(await previous), await fn(item, i)],
    Promise.resolve([]),
  );
}

function roleId(lookups, code) {
  const id = lookups.roles[code];
  if (!id) throw new Error(`Role ${code} is missing.`);
  return id;
}

function userParams(companyId, person, ctx) {
  const invited = person.invitedHours !== undefined;
  return {
    companyId,
    roleId: roleId(ctx.lookups, person.role),
    managerId: person.managerKey ? ctx.ids.get(person.managerKey) : null,
    username: person.username,
    email: person.email,
    firstName: person.firstName,
    lastName: person.lastName,
    displayName: `${person.firstName} ${person.lastName}`,
    phone: person.phone,
    designationId: person.designation
      ? ctx.lookups.designations.get(lower(person.designation)) ?? null : null,
    ...(invited ? ctx.hashes.locked : ctx.hashes.login),
    invitedHours: invited ? person.invitedHours : null,
    lastLoginHours: person.lastLoginHours ?? null,
    createdHours: invited ? person.invitedHours : person.ageDays * 24,
    createdBy: invited ? ctx.ids.get(person.managerKey) : null,
    mark: MARK,
  };
}

// Inserts managers, reps and invited people in that order (later rows need earlier ids).
// hashes: { login, locked } password hashes; invites always get the locked one.
// Returns Map(plan key -> user id).
async function insertPeople(tx, companyId, plan, { lookups, hashes }) {
  const ids = new Map();
  const ctx = { lookups, hashes, ids };
  await inSequence([...plan.managers, ...plan.reps, ...plan.invites], async (person) => {
    const { rows } = await tx.query(USER_SQL, userParams(companyId, person, ctx));
    ids.set(person.key, rows[0].id);
  });
  return ids;
}

// Invite links like the product's: only the SHA-256 of a random token is stored. The token is
// thrown away, so these links can never be opened; "Resend" makes a working one.
async function insertInviteLinks(tx, companyId, plan, ids) {
  const rows = plan.invites.map((invite) => ({
    user_id: ids.get(invite.key),
    code_hash: crypto.createHash("sha256").update(crypto.randomBytes(32)).digest("hex"),
    link_hours: invite.linkHours,
    invited_hours: invite.invitedHours,
    created_by: ids.get(invite.managerKey),
  }));
  await tx.query(`
    INSERT INTO password_reset_codes
      (user_id, company_id, purpose, code_hash, expires_at, created_at, created_by, updated_by)
    SELECT r.user_id, @companyId, 'INVITE', r.code_hash, now() + r.link_hours * interval '1 hour',
           now() - r.invited_hours * interval '1 hour', r.created_by, r.created_by
    FROM jsonb_to_recordset(@rows::jsonb)
      AS r (user_id int, code_hash text, link_hours int, invited_hours int, created_by int)`, {
    companyId, rows: JSON.stringify(rows),
  });
  return rows.length;
}

module.exports = { insertPeople, insertInviteLinks, inSequence };
