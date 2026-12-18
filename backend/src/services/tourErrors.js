const AppError = require("../utils/AppError");
const { ERROR_CODES, ERROR_MESSAGES } = require("../constants/errorCodes");

// Errors of monthly plans, with the shared wording from constants/errorCodes.

const STATUS_OF = Object.freeze({
  TOUR_PROGRAM_LOCKED: 409,
  TOUR_MONTH_CLOSED: 409,
  TOUR_DAY_PAST: 409,
  TOUR_CHANGE_PENDING: 409,
  TOUR_PROGRAM_EMPTY: 409,
  TOUR_PROGRAMS_ACTIVE: 409,
});

function tourError(code, message = ERROR_MESSAGES[code]) {
  return new AppError(STATUS_OF[code], ERROR_CODES[code], message);
}

function invalid(message) {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);
}

function notOwnClient(message = "Plan only your own clients.") {
  return new AppError(400, ERROR_CODES.CROSS_COMPANY_REFERENCE, message);
}

function forbidden(message) {
  return new AppError(403, ERROR_CODES.FORBIDDEN, message);
}

function notFound(message = "Plan not found.") {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

function wrongStatus(message) {
  return new AppError(422, ERROR_CODES.INVALID_STATUS_TRANSITION, message);
}

module.exports = {
  tourError, invalid, notOwnClient, forbidden, notFound, wrongStatus,
};
