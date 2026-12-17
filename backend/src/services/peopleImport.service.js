const crypto = require("node:crypto");
const db = require("../config/db");
const adminUsers = require("../repositories/adminUser.repository");
const inviteRepository = require("../repositories/invite.repository");
const importRepository = require("../repositories/peopleImport.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const uniqueness = require("./userUniqueness");
const passwordService = require("./password.service");
const auditService = require("./audit.service");
const { tempPassword } = require("./tempPassword");
const { resolveCompanyId } = require("./tenantScope");
const { COMPANY_FIRST } = require("./companyContext");
const {
  normalizeRow, checkRows, summarize,
} = require("./importRules");
const AppError = require("../utils/AppError");
const seatLimit = require("./seatLimit.service");
const { ROLES } = require("../constants/roles");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

// "Import people from Excel": check a whole file, then import it in small batches (each
// request must finish within the API time limit). Admins only.

const ACCESS = Object.freeze({ INVITE: "INVITE", PASSWORDS: "PASSWORDS" });
const IMPORTERS = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

function companyFor(actor, requested) {
  if (!IMPORTERS.includes(actor.roleCode)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "Only admins can import people.");
  }
  const company = resolveCompanyId(actor, requested);
  if (!company.allowed) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "You can only import into your company.");
  }
  if (company.companyId === null) {
    throw new AppError(400, ERROR_CODES.COMPANY_REQUIRED, COMPANY_FIRST);
  }
  return company.companyId;
}

// Managers first, each after the manager they report to, so everyone in the batch can point
// at a manager inserted before them. A loop is left in file order (its rows fail the check).
function managersFirst(rows) {
  const managers = rows.filter((r) => r.role === "MANAGER");
  const ordered = [];
  const placed = new Set();
  let pending = managers;
  while (pending.length > 0) {
    const inFile = new Set(pending.map((m) => m.email));
    const ready = pending.filter((m) => !inFile.has(m.managerEmail) || placed.has(m.managerEmail));
    const next = ready.length > 0 ? ready : pending;
    next.forEach((m) => {
      ordered.push(m);
      placed.add(m.email);
    });
    pending = pending.filter((m) => !next.includes(m));
  }
  return [...ordered, ...rows.filter((r) => r.role !== "MANAGER")];
}

async function lookups(companyId, rows) {
  const emails = rows.map((r) => r.email).filter(Boolean);
  const managerEmails = rows.map((r) => r.managerEmail).filter(Boolean);
  const [taken, dbManagers, place] = await Promise.all([
    importRepository.existingIdentities(companyId, emails),
    importRepository.managersByEmail(companyId, managerEmails),
    importRepository.placeLookups(companyId),
  ]);
  return {
    existing: taken.emails, takenUsernames: taken.usernames, dbManagers, ...place,
  };
}

// body: { companyId?, rows: [{ row, firstName, lastName, email, phone, role, managerEmail }] }.
async function check(actor, body) {
  const companyId = companyFor(actor, body.companyId);
  const rows = body.rows.map(normalizeRow);
  const results = checkRows(rows, await lookups(companyId, rows));
  return { rows: results, summary: summarize(results) };
}

async function roleIds() {
  const [manager, employee] = await Promise.all([
    adminUsers.roleIdByCode(ROLES.MANAGER),
    adminUsers.roleIdByCode(ROLES.EMPLOYEE),
  ]);
  return { MANAGER: manager, EMPLOYEE: employee };
}

// One hash per ready row: a temporary password each, or one unusable hash shared by every
// invited row (nobody knows the secret behind it).
async function passwordsFor(access, readyCount) {
  if (access === ACCESS.INVITE) {
    const unusable = await passwordService.hashPassword(crypto.randomBytes(32).toString("hex"));
    return Array.from({ length: readyCount }, () => ({ plain: null, hash: unusable.passwordHash }));
  }
  const plains = Array.from({ length: readyCount }, tempPassword);
  const hashes = await Promise.all(plains.map((p) => passwordService.hashPassword(p)));
  return plains.map((plain, i) => ({ plain, hash: hashes[i].passwordHash }));
}

async function insertRow(r, ctx) {
  const managerId = r.managerEmail ? ctx.dbManagers.get(r.managerEmail) ?? null : null;
  const designation = r.designation ? ctx.designations.get(r.designation.toLowerCase()) : null;
  const user = {
    companyId: ctx.companyId,
    roleId: ctx.roleIds[r.role],
    managerId,
    email: r.email,
    firstName: r.firstName,
    lastName: r.lastName,
    phoneNumber: r.phone,
    designationId: designation ? designation.id : null,
    branchId: r.hq ? ctx.branches.get(r.hq.toLowerCase()) ?? null : null,
    passwordHash: r.secret.hash,
    createdBy: ctx.actor.id,
  };
  const invited = ctx.access === ACCESS.INVITE;
  const id = await inviteRepository.insertPerson(db, user, {
    invited, mustChangePassword: !invited,
  });
  if (r.role === "MANAGER") ctx.dbManagers.set(r.email, id);
  return id;
}

// Rows go in one at a time: a manager must exist before an employee of the same batch.
async function insertAll(ready, ctx) {
  const created = [];
  await ready.reduce(async (previous, r) => {
    await previous;
    try {
      created.push({ row: r.row, id: await insertRow(r, ctx), password: r.secret.plain });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const known = uniqueness.fromUniqueViolation(err);
      created.push({ row: r.row, problem: known ? known.message : uniqueness.EMAIL_TAKEN_MESSAGE });
    }
  }, Promise.resolve());
  return created;
}

function auditImport(ctx, created) {
  return Promise.all(created.filter((c) => c.id).map((c) => auditService.log({
    eventType: AUDIT_EVENTS.USER_IMPORTED,
    entityType: "User",
    entityId: c.id,
    companyId: ctx.companyId,
    performedBy: ctx.actor.id,
    newValue: { access: ctx.access, row: c.row },
    ipAddress: ctx.request.ip,
    userAgent: ctx.request.userAgent,
  })));
}

// Imports one batch. Rows are checked again against the database first. Temporary passwords
// are returned once and never stored in plain text.
async function importBatch(actor, body, request) {
  const companyId = companyFor(actor, body.companyId);
  const rows = managersFirst(body.rows.map(normalizeRow));
  const known = await lookups(companyId, rows);
  const results = checkRows(rows, known);
  const ready = rows.filter((_, i) => results[i].status === "ready");
  await seatLimit.assertSeatsFree(companyId, ready.length);
  const secrets = await passwordsFor(body.access, ready.length);
  const ctx = {
    actor, companyId, access: body.access, request, roleIds: await roleIds(), ...known,
  };
  const created = await insertAll(ready.map((r, i) => ({ ...r, secret: secrets[i] })), ctx);
  await auditImport(ctx, created);
  const problems = results.filter((r) => r.status === "problem")
    .map((r) => ({ row: r.row, problem: r.problem }));
  return { results: [...created, ...problems].sort((a, b) => a.row - b.row) };
}

module.exports = { ACCESS, check, importBatch };
