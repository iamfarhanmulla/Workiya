// A company cannot have more active people than its plan's user limit (the Super Admin is not
// counted; plans without a limit have none). Checked before anyone is added, invited, imported,
// moved in or switched back on. Everyone is held to it, the Super Admin too: change the plan
// first.
const companies = require("../repositories/company.repository");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");

const people = (n) => (n === 1 ? "1 person" : `${n} people`);

// { seats, limit, left (null: no limit), companyName, planName } or null for no company.
async function usage(companyId, tx) {
  const row = await companies.seatUsage(companyId, tx);
  if (!row) return null;
  const limit = row.userLimit ?? null;
  return {
    seats: row.seats,
    limit,
    left: limit === null ? null : Math.max(0, limit - row.seats),
    companyName: row.companyName,
    planName: row.planName,
  };
}

// Refuses with 409 PLAN_LIMIT_REACHED when adding `adding` people would pass the limit.
async function assertSeatsFree(companyId, adding = 1, tx = undefined) {
  if (!companyId || adding <= 0) return;
  const current = await usage(companyId, tx);
  if (!current || current.left === null || adding <= current.left) return;
  const who = adding === 1 ? "someone" : people(adding);
  const room = current.left === 0
    ? `is at its ${current.planName} plan's limit of ${current.limit} users`
    : `has room for ${people(current.left)} more on its ${current.planName} plan`;
  throw new AppError(
    409,
    ERROR_CODES.PLAN_LIMIT_REACHED,
    `${current.companyName} ${room}. Change the plan to add ${who}.`,
  );
}

// Whether a saved isActive value switches someone on ("1", 1, true).
const turnsOn = (value) => value === true || value === 1 || value === "1" || value === "true";

module.exports = { usage, assertSeatsFree, turnsOn };
