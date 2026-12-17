// Rules for each row of an "Import people" file. Pure: the caller passes what the database
// already knows (emails and usernames used in the company, current managers), so the same
// check runs before and during the import. An imported person's username is their email.

const MAX_ROWS = 500;
const CHUNK_ROWS = 25;
const ROLE_CODES = Object.freeze({ manager: "MANAGER", employee: "EMPLOYEE" });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The template's example rows use example.com addresses.
const EXAMPLE_EMAIL = /@example\.(com|org|net)$/i;
const LIMITS = Object.freeze({
  firstName: 100, lastName: 100, phone: 30, email: 320,
});

const { ERROR_MESSAGES } = require("../constants/errorCodes");

const text = (value) => String(value ?? "").trim();
// Same wording as the people screens (services/userUniqueness).
const { EMAIL_TAKEN, USERNAME_TAKEN } = ERROR_MESSAGES;

function normalizeRow(raw) {
  const roleText = text(raw.role);
  return {
    row: Number(raw.row),
    firstName: text(raw.firstName),
    lastName: text(raw.lastName),
    email: text(raw.email).toLowerCase(),
    phone: text(raw.phone),
    role: ROLE_CODES[roleText.toLowerCase()] || null,
    roleText,
    managerEmail: text(raw.managerEmail).toLowerCase(),
    designation: text(raw.designation),
    hq: text(raw.hq),
  };
}

function tooLong(r) {
  if (r.firstName.length > LIMITS.firstName) return "First name is too long (100 characters max).";
  if (r.lastName.length > LIMITS.lastName) return "Last name is too long (100 characters max).";
  if (r.phone.length > LIMITS.phone) return "Phone is too long (30 characters max).";
  return null;
}

// The first problem a row has on its own, or null.
function rowProblem(r) {
  if (!r.firstName) return "First name is missing.";
  if (!r.email) return "Email is missing.";
  if (r.email.length > LIMITS.email || !EMAIL.test(r.email)) return "Email is not valid.";
  if (EXAMPLE_EMAIL.test(r.email)) return "Example row from the template: delete it.";
  if (!r.role) return 'Role must be "Manager" or "Employee".';
  if (r.managerEmail && !EMAIL.test(r.managerEmail)) {
    return "Manager email is not valid.";
  }
  if (r.managerEmail && r.managerEmail === r.email) {
    return "Someone cannot be their own manager.";
  }
  return tooLong(r);
}

// Problems from the row on its own, an email repeated in the file, or an email (or the
// username it becomes) already used in the company.
function firstPass(rows, existing, takenUsernames) {
  const seen = new Map();
  return rows.map((r) => {
    const own = rowProblem(r);
    if (own) return own;
    if (seen.has(r.email)) return `Same email as row ${seen.get(r.email)}.`;
    seen.set(r.email, r.row);
    if (existing.has(r.email)) return EMAIL_TAKEN;
    return takenUsernames.has(r.email) ? USERNAME_TAKEN : null;
  });
}

// Designation and HQ, when given, must be the company's; the designation must suit the role.
// designations: Map lower name -> { id, access }. branches: Map lower name -> id.
function placeProblem(r, designations, branches) {
  if (r.designation) {
    const d = designations.get(r.designation.toLowerCase());
    if (!d) return "Designation not found. Add it in Settings first.";
    if (r.role && d.access !== r.role) {
      const kind = d.access === "MANAGER" ? "a manager" : "an employee";
      return `${r.designation} is ${kind} designation.`;
    }
  }
  if (r.hq && !branches.has(r.hq.toLowerCase())) return "HQ not found. Add it in Territory first.";
  return null;
}

// "Manager email" must be a manager already in the company, or a manager row of this file
// that can be imported (managers can report to managers).
function managerProblem(r, rows, problems, dbManagers) {
  if (!r.managerEmail || dbManagers.has(r.managerEmail)) return null;
  const index = rows.findIndex((m) => m.email === r.managerEmail && m.role === "MANAGER");
  if (index < 0) return "Manager email not found.";
  return problems[index] ? `Its manager (row ${rows[index].row}) has a problem.` : null;
}

const LOOP = "Managers in this file report to each other in a loop.";

// Follows "Manager email" from row to row inside the file; true when the chain goes round.
function inLoop(index, rows) {
  const seen = new Set([index]);
  let current = rows[index];
  while (current.managerEmail) {
    const { managerEmail } = current;
    const next = rows.findIndex((m) => m.email === managerEmail && m.role === "MANAGER");
    if (next < 0) return false;
    if (seen.has(next)) return true;
    seen.add(next);
    current = rows[next];
  }
  return false;
}

// rows: normalized rows. existing: Set of emails already used in the company. takenUsernames:
// Set of usernames used there (optional). dbManagers: Map email -> id. designations /
// branches: see placeProblem (optional).
// Returns [{ row, status: "ready" | "problem", problem, role }] in the same order.
function checkRows(rows, {
  existing, takenUsernames = new Set(), dbManagers, designations = new Map(), branches = new Map(),
}) {
  const problems = firstPass(rows, existing, takenUsernames)
    .map((p, i) => p || placeProblem(rows[i], designations, branches))
    .map((p, i) => p || (inLoop(i, rows) ? LOOP : null));
  // A row whose manager row has a problem gets one too, down the whole chain: repeat until
  // a pass finds nothing new (at most one pass per row).
  const newProblem = (r, i) => !problems[i] && managerProblem(r, rows, problems, dbManagers);
  let found = rows.map(newProblem);
  while (found.some(Boolean)) {
    found.forEach((p, i) => {
      if (p) problems[i] = p;
    });
    found = rows.map(newProblem);
  }
  return rows.map((r, i) => ({
    row: r.row,
    status: problems[i] ? "problem" : "ready",
    problem: problems[i] || null,
    role: r.role,
  }));
}

function summarize(results) {
  const ready = results.filter((r) => r.status === "ready");
  return {
    total: results.length,
    ready: ready.length,
    problems: results.length - ready.length,
    managers: ready.filter((r) => r.role === "MANAGER").length,
    employees: ready.filter((r) => r.role === "EMPLOYEE").length,
  };
}

module.exports = {
  EMAIL_TAKEN, USERNAME_TAKEN, MAX_ROWS, CHUNK_ROWS, normalizeRow, checkRows, summarize,
};
