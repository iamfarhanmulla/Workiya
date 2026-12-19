const AppError = require("../utils/AppError");
const { ERROR_CODES, ERROR_MESSAGES } = require("../constants/errorCodes");

// Errors of client changes, with the shared wording from constants/errorCodes.

const STATUS_OF = Object.freeze({
  CLIENT_CHANGES_OFF: 403,
  CLIENT_CHANGE_PENDING: 409,
  CHANGE_NEEDS_APPROVAL: 409,
  VISIT_ALREADY_OPEN: 409,
  LOCATION_TAG_REQUIRED: 422,
});

function changeError(code, message = ERROR_MESSAGES[code]) {
  return new AppError(STATUS_OF[code], ERROR_CODES[code], message);
}

function invalid(message) {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);
}

function forbidden(message) {
  return new AppError(403, ERROR_CODES.FORBIDDEN, message);
}

function notFound(message = "Request not found.") {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

function wrongStatus(message = "This request was already decided.") {
  return new AppError(422, ERROR_CODES.INVALID_STATUS_TRANSITION, message);
}

module.exports = {
  changeError, invalid, forbidden, notFound, wrongStatus,
};
