// Rules for each row of an "Import people" file. Pure: the caller passes what the database
// already knows (existing emails, current managers), so the same check runs before and during
// the import.

const MAX_ROWS = 500;
const CHUNK_ROWS = 25;
const ROLE_CODES = Object.freeze({ manager: "MANAGER", employee: "EMPLOYEE" });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The template's example rows use example.com addresses.
const EXAMPLE_EMAIL = /@example\.(com|org|net)$/i;
const LIMITS = Object.freeze({
  firstName: 100, lastName: 100, phone: 30, email: 320,
});

const text = (value) => String(value ?? "").trim();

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
  if (r.role === "EMPLOYEE" && r.managerEmail && !EMAIL.test(r.managerEmail)) {
    return "Manager email is not valid.";
  }
  return tooLong(r);
}

// Problems from the row on its own, a repeated email, or an email already in WorKiya.
function firstPass(rows, existing) {
  const seen = new Map();
  return rows.map((r) => {
    const own = rowProblem(r);
    if (own) return own;
    if (seen.has(r.email)) return `Same email as row ${seen.get(r.email)}.`;
    seen.set(r.email, r.row);
    return existing.has(r.email) ? "Already in WorKiya." : null;
  });
}

// An employee's "Manager email" must be a manager already in the company, or a manager row of
// this file that can be imported.
function managerProblem(r, rows, problems, dbManagers) {
  if (r.role !== "EMPLOYEE" || !r.managerEmail || dbManagers.has(r.managerEmail)) return null;
  const index = rows.findIndex((m) => m.email === r.managerEmail && m.role === "MANAGER");
  if (index < 0) return "Manager email not found.";
  return problems[index] ? `Its manager (row ${rows[index].row}) has a problem.` : null;
}

// rows: normalized rows. existing: Set of emails already used. dbManagers: Map email -> id.
// Returns [{ row, status: "ready" | "problem", problem, role }] in the same order.
function checkRows(rows, { existing, dbManagers }) {
  const problems = firstPass(rows, existing);
  return rows.map((r, i) => {
    const problem = problems[i] || managerProblem(r, rows, problems, dbManagers);
    return {
      row: r.row, status: problem ? "problem" : "ready", problem, role: r.role,
    };
  });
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
  MAX_ROWS, CHUNK_ROWS, normalizeRow, checkRows, summarize,
};
