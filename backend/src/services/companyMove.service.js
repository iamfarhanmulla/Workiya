// Moving a person to another company. Their saved work (clients, activities, submissions,
// areas, team) belongs to the company it was done in, so only a person without any can move.
const repository = require("../repositories/companyMove.repository");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");

const PARTS = [
  ["activities", "activity", "activities"],
  ["submissions", "submission", "submissions"],
  ["clients", "client", "clients"],
  ["areas", "area", "areas"],
  ["team", "person reporting to them", "people reporting to them"],
];

function describe(counts) {
  const parts = PARTS.filter(([key]) => Number(counts[key]) > 0)
    .map(([key, one, many]) => {
      const n = Number(counts[key]);
      return `${n} ${n === 1 ? one : many}`;
    });
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

// Checks a change of company before saving. toCompanyId null or unchanged: no move.
// Returns { moving }. Throws 400 COMPANY_MOVE_BLOCKED when the person has saved work.
async function checkMove(userId, toCompanyId, tx) {
  const current = await repository.currentCompany(userId, tx);
  if (!current || !toCompanyId || Number(toCompanyId) === current.companyId) {
    return { moving: false };
  }
  const work = describe(await repository.workCounts(userId, tx));
  if (work) {
    throw new AppError(
      400,
      ERROR_CODES.COMPANY_MOVE_BLOCKED,
      `${current.name} has ${work} in ${current.companyName}. That work stays with `
        + `${current.companyName}, so they cannot move to another company. `
        + "Add them to the new company as a new user instead.",
    );
  }
  return { moving: true };
}

// The manager to keep after a move: only one who is in the new company.
async function managerAfterMove(managerId, toCompanyId, tx) {
  if (!managerId) return null;
  return (await repository.isInCompany(managerId, toCompanyId, tx)) ? managerId : null;
}

module.exports = { checkMove, managerAfterMove, describe };
