const AppError = require("../utils/AppError");
const { ERROR_CODES, ERROR_MESSAGES } = require("../constants/errorCodes");

// Errors of daily reports, with the shared wording from constants/errorCodes.

const STATUS_OF = Object.freeze({
  DAY_ALREADY_STARTED: 409,
  DAY_PENDING_PREVIOUS: 409,
  DAY_LOCKED: 409,
  LOCATION_REQUIRED: 400,
});

function dayError(code, message = ERROR_MESSAGES[code]) {
  return new AppError(STATUS_OF[code], ERROR_CODES[code], message);
}

function invalid(message) {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);
}

function wrongStatus(message) {
  return new AppError(422, ERROR_CODES.INVALID_STATUS_TRANSITION, message);
}

function forbidden(message) {
  return new AppError(403, ERROR_CODES.FORBIDDEN, message);
}

module.exports = {
  dayError, invalid, wrongStatus, forbidden,
};
